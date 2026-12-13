"""Offline sanity checks for infra/template.yaml.

`sam validate` is unavailable in this workspace and `aws cloudformation
validate-template` would contact AWS, so this checks the parts we can verify
locally: YAML syntax, required resources, CloudFormation dependency cycles,
CloudFront route coverage, and packaged Lambda files. No credentials and no
network calls are used. This is not a substitute for official validation.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "infra" / "template.yaml"


class Intrinsic:
    """A CloudFormation intrinsic, preserved so dependency edges are visible."""

    __slots__ = ("tag", "value")

    def __init__(self, tag: str, value: Any):
        self.tag = tag
        self.value = value

    def __str__(self) -> str:
        return str(self.value)


class CloudFormationLoader(yaml.SafeLoader):
    pass


def _intrinsic(loader: yaml.SafeLoader, suffix: str, node: yaml.Node) -> Intrinsic:
    if isinstance(node, yaml.SequenceNode):
        value = loader.construct_sequence(node, deep=True)
    elif isinstance(node, yaml.MappingNode):
        value = loader.construct_mapping(node, deep=True)
    else:
        value = loader.construct_scalar(node)
    return Intrinsic(suffix, value)


CloudFormationLoader.add_multi_constructor("!", _intrinsic)


def _deps(value: Any, resources: dict) -> set[str]:
    """Resource names referenced by a template fragment."""
    found: set[str] = set()
    if isinstance(value, Intrinsic):
        tag, inner = value.tag.upper(), value.value
        if tag == "REF" and isinstance(inner, str) and inner in resources:
            found.add(inner)
        elif tag in ("GETATT", "GETATTONUPDATE"):
            name = inner.split(".", 1)[0] if isinstance(inner, str) else (
                str(inner[0]) if isinstance(inner, list) and inner else "")
            if name in resources:
                found.add(name)
        elif tag == "SUB":
            texts = [inner] if isinstance(inner, str) else (
                [str(x) for x in inner] if isinstance(inner, list) else [])
            for text in texts:
                for token in re.findall(r"\$\{([^}]+)\}", text):
                    name = token.split(".", 1)[0].split("!", 1)[0]
                    if name in resources:
                        found.add(name)
            # The second element of !Sub [template, variables] can hold intrinsics.
            if isinstance(inner, list) and len(inner) > 1 and isinstance(inner[1], dict):
                found |= _deps(inner[1], resources)
        if isinstance(inner, (dict, list)):
            found |= _deps(inner, resources)
    elif isinstance(value, dict):
        for item in value.values():
            found |= _deps(item, resources)
    elif isinstance(value, list):
        for item in value:
            found |= _deps(item, resources)
    return found


def _assert_acyclic(deps: dict[str, set[str]]) -> None:
    WHITE, GREY, BLACK = 0, 1, 2
    color = {name: WHITE for name in deps}
    path: list[str] = []

    def visit(name: str) -> None:
        color[name] = GREY
        path.append(name)
        for child in sorted(deps[name]):
            if color[child] == GREY:
                cycle = path[path.index(child):] + [child]
                raise SystemExit(f"CloudFormation dependency cycle: {' -> '.join(cycle)}")
            if color[child] == WHITE:
                visit(child)
        path.pop()
        color[name] = BLACK

    for name in sorted(deps):
        if color[name] == WHITE:
            visit(name)


def main() -> int:
    with TEMPLATE.open(encoding="utf-8") as handle:
        template = yaml.load(handle, Loader=CloudFormationLoader)
    if not isinstance(template, dict):
        raise SystemExit("template is not a mapping")
    if template.get("AWSTemplateFormatVersion") != "2010-09-09":
        raise SystemExit("unexpected AWSTemplateFormatVersion")
    if template.get("Transform") != "AWS::Serverless-2016-10-31":
        raise SystemExit("missing SAM transform")

    resources = template.get("Resources") or {}
    required = {"WapasApi", "WapasFunction", "CasesTable", "EvidenceBucket",
                "WebBucket", "WebOac", "ApiCachePolicy", "WebDistribution",
                "WebBucketPolicy", "SchedulerRole"}
    missing = required - resources.keys()
    if missing:
        raise SystemExit(f"missing resources: {', '.join(sorted(missing))}")

    deps = {name: _deps(body, resources) for name, body in resources.items()}
    _assert_acyclic(deps)

    function = resources["WapasFunction"]["Properties"]
    if not function.get("FunctionName"):
        raise SystemExit("WapasFunction needs an explicit FunctionName for the derived reminder ARN")
    code_uri = (ROOT / "infra" / str(function["CodeUri"])).resolve()
    handler = str(function["Handler"]).split(".", 1)[0]
    if not (code_uri / f"{handler}.py").is_file():
        raise SystemExit(f"Lambda handler missing: {code_uri / (handler + '.py')}")
    packs = code_uri / "rules" / "packs.json"
    if not packs.is_file():
        raise SystemExit(f"packaged rules missing: {packs} (run npm run build:engine)")
    json.loads(packs.read_text(encoding="utf-8"))

    api = resources["WapasApi"]["Properties"]
    if "Cors" in api:
        # CloudFront serves the app and API from one origin, so CORS is not
        # needed. Referencing WebDistribution.DomainName here also creates a
        # circular dependency that CloudFormation rejects before deployment.
        raise SystemExit("API CORS must stay removed: same-origin via CloudFront; a distribution-domain AllowOrigin creates a CF cycle")
    if str((template.get("Parameters") or {}).get("IncludeCloudFront", {}).get("Default")) != "false":
        raise SystemExit("IncludeCloudFront must default to false until Authorization forwarding is verified through a test distribution")
    if api.get("MinimumCompressionSize") != 1024:
        raise SystemExit("WapasApi must compress responses of 1 KB or more (MinimumCompressionSize: 1024)")
    if api.get("AlwaysDeploy") is not True:
        raise SystemExit("WapasApi needs AlwaysDeploy: true, or compression is configured but never reaches the stage")
    cache = resources["ApiCachePolicy"]["Properties"]["CachePolicyConfig"]
    if any(cache.get(key) != 0 for key in ("DefaultTTL", "MaxTTL", "MinTTL")):
        raise SystemExit("API cache policy must keep TTL at zero for case data")
    cache_params = cache["ParametersInCacheKeyAndForwardedToOrigin"]
    if str(cache_params["HeadersConfig"]["HeaderBehavior"]) != "none":
        raise SystemExit("API cache policy must not put headers in the cache key when TTL is zero")
    if str(cache_params["QueryStringsConfig"]["QueryStringBehavior"]) != "none":
        raise SystemExit("API cache policy must not forward query strings (helper tokens use fragments)")
    origin_policy = resources["ApiOriginRequestPolicy"]["Properties"]["OriginRequestPolicyConfig"]
    headers = origin_policy["HeadersConfig"]["Headers"]
    if not {"authorization", "content-type", "origin", "cloudfront-viewer-address"} <= {str(h) for h in headers}:
        raise SystemExit("API origin request policy must forward auth, origin, and client quota headers")
    if str(origin_policy["QueryStringsConfig"]["QueryStringBehavior"]) != "none":
        raise SystemExit("API origin request policy must not forward query strings")
    app_source = (ROOT / "backend" / "app.py").read_text(encoding="utf-8")
    if "cache-control" not in app_source or "no-store" not in app_source:
        raise SystemExit("API responses must send cache-control: no-store")

    distribution = resources["WebDistribution"]["Properties"]["DistributionConfig"]
    behaviours = {str(b["PathPattern"]) for b in distribution.get("CacheBehaviors", [])}
    needed = {"/health", "/cases", "/cases/*", "/assess", "/simulate", "/intake", "/understand", "/speak", "/rules/*"}
    if not needed <= behaviours:
        raise SystemExit(f"CloudFront is missing API paths: {sorted(needed - behaviours)}")
    if "ResponseHeadersPolicyId" not in distribution["DefaultCacheBehavior"]:
        raise SystemExit("static CloudFront responses need a security headers policy")

    # Optional AI permissions exist only behind their deploy flags, and both flags default to off.
    for flag in ("UnderstandEnabled", "SpeakEnabled"):
        if str(template["Parameters"][flag]["Default"]) != "0":
            raise SystemExit(f"{flag} must default to 0")
    for policy in function["Policies"]:
        for statement in policy.get("Statement", []):
            if not isinstance(statement, Intrinsic) and any(
                    str(a).split(":")[0] in ("bedrock", "polly", "transcribe") for a in statement["Action"]):
                raise SystemExit(f"AI permission must be conditional on its flag: {statement['Action']}")

    env = function["Environment"]["Variables"]
    for name in ("CASES_TABLE", "EVIDENCE_BUCKET", "BEDROCK_MODEL_ID", "SES_SENDER",
                 "SCHEDULER_ROLE_ARN", "REMINDER_LAMBDA_ARN"):
        if name not in env:
            raise SystemExit(f"missing Lambda env var: {name}")

    print(f"infra local checks OK: {len(resources)} resources, no dependency cycles, Lambda files packaged")
    return 0


if __name__ == "__main__":
    sys.exit(main())
