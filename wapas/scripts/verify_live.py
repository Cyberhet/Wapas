"""Live Wapas verification against the deployed AWS stack.

Never retries Bedrock or Transcribe: both were denied by this account and are
recorded in artifacts/aws_integration_attempts.json. No credentials or bearer
tokens are written to the report.

Usage:
  python3 scripts/verify_live.py --base https://<api-id>.execute-api.ap-south-1.amazonaws.com/dev
"""
from __future__ import annotations

import argparse
import base64
import json
import sys
import time
from contextlib import ExitStack
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import requests
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from public_assets import PUBLIC_FILES  # noqa: E402  every allowlisted asset is smoke-tested

ROOT = Path(__file__).resolve().parent.parent
FACTS = {
    "transactions": [{"id": "T1", "occurredAt": "2027-01-10T10:00:00+05:30", "amountPaise": 1850000}],
    "bankCategory": "commercial", "accountType": "savings", "holderType": "individual",
    "fault": "customer", "reportedToBankAt": "2027-01-12T10:00:00+05:30",
    "reportedToNcrpAt": "2027-01-12T10:00:00+05:30", "ncrpAckNumber": "12345678901234",
    "compensationUsedBefore": False,
}
AS_OF = "2027-01-20T09:00:00+05:30"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True, help="Public HTTPS API Gateway stage URL")
    parser.add_argument("--report", default=str(ROOT / "artifacts" / "live_aws_report.json"))
    parser.add_argument("--png", default=str(ROOT / "artifacts" / "synthetic-upload.png"))
    args = parser.parse_args(argv)
    try:
        png = Path(args.png).read_bytes()
    except OSError as err:
        parser.error(f"cannot read the synthetic upload fixture: {err}")
    with ExitStack() as cleanups:
        return verify(args, png, cleanups)


def verify(args: argparse.Namespace, png: bytes, cleanups: ExitStack) -> int:
    api = args.base.rstrip("/")
    pending_cases: set[str] = set()

    report: dict = {"api": api, "region": "ap-south-1", "checks": [], "calls": [],
                    "not_executed": {
                        "bedrock_extraction": "NOT EXECUTED — invoke denied by AWS; manual fallback retained",
                        "amazon_transcribe": "NOT EXECUTED — subscription required; typed Hindi intake replaces it",
                        "ses_email": "NOT EXECUTED — no verified sender; ICS reminder fallback",
                    }}

    def check(name: str, ok: bool, detail: object = "") -> None:
        report["checks"].append({"name": name, "ok": bool(ok), "detail": str(detail)[:300]})

    def call(method: str, path: str, *, body: dict | None = None, headers: dict | None = None,
             params: dict | None = None, session: requests.Session | None = None):
        s = session or requests
        started = time.perf_counter()
        res = s.request(method, api + path, json=body, headers=headers, params=params, timeout=30)
        elapsed = round((time.perf_counter() - started) * 1000, 1)
        report["calls"].append({"method": method, "path": path, "status": res.status_code, "ms": elapsed})
        try:
            payload = res.json()
        except Exception:
            payload = {"raw": res.text[:500]}
        return res.status_code, payload, res

    def auth(token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def cleanup_case(case_id: str, token: str) -> None:
        if case_id not in pending_cases:
            return
        try:
            result = requests.delete(f"{api}/cases/{case_id}", headers=auth(token), timeout=10)
            if result.status_code in (204, 404):
                return
        except requests.RequestException:
            pass
        print("A synthetic recovery case could not be removed by the cleanup retry.", file=sys.stderr)

    # Public API and response hygiene.
    status, health, res = call("GET", "/health")
    check("health", status == 200 and health.get("ok") is True, f"status={status}")
    check("engine_version", health.get("engine") == "1.0.0", health.get("engine"))
    status, packs, _ = call("GET", "/rules/packs")
    check("rule_packs", status == 200 and "R2027" in packs.get("regimes", {}), packs.get("version"))
    h = {k.lower(): v for k, v in res.headers.items()}
    check("no_store_cache_headers", h.get("cache-control") == "no-store", h.get("cache-control"))
    check("referrer_policy", h.get("referrer-policy") == "no-referrer", h.get("referrer-policy"))

    # Public frontend through the same API Gateway stage.
    assets = {path: mime.split(";")[0] for path, (_, mime) in PUBLIC_FILES.items()}
    for path, mime in assets.items():
        status, _, r = call("GET", path)
        check(f"static{path}", status == 200 and mime in r.headers.get("content-type", ""),
              f"status={status}, type={r.headers.get('content-type')}")
    for stage_path in ("/dev", "/dev/"):
        status, _, r = call("GET", stage_path.replace("/dev", "", 1) or "/")
        check(f"stage_base{stage_path}", status == 200, f"status={status}")
    root_html = requests.get(api, timeout=30).text
    stage_prefix = urlparse(api).path.rstrip("/")
    check("stage_base_href", f'<base href="{stage_prefix}/">' in root_html,
          "base href present in stage-root HTML")
    app_js = requests.get(api + "/app.js", timeout=30).text
    check("ocr_and_typed_controls", "browserOcr" in app_js and "parseHindiText" in app_js)
    guide_js = requests.get(api + "/engine/guide.js", timeout=30).text
    check("guided_recovery_deployed", "startGuide" in guide_js and "toGuide" in root_html, "guide engine and entry present")
    check("no_backend_source_leak", "import boto3" not in app_js and "lambda_handler" not in app_js)
    status, _, _ = call("GET", "/backend/app.py")
    check("backend_source_404", status == 404, f"status={status}")

    # Typed Hindi intake is deterministic and proposes only.
    status, parsed, _ = call("POST", "/intake", body={"text":
        "UPI Ref UPIREF123456789, Rs 18,500.00, 10 Jan 2027 10:00, test@upi, HDFC Bank, GPay"})
    check("typed_intake", status == 200 and parsed["fields"]["utr"] == "UPIREF123456789"
          and parsed["fields"]["amount_paise"] == 1850000 and parsed["warnings"],
          f"status={status}")

    # Two cases: fresh-session persistence, owner auth and cross-case isolation.
    status, a, _ = call("POST", "/cases", body={"facts": FACTS, "lang": "hi"})
    check("create_case_a", status == 201, f"status={status}")
    aid, atok = a["case_id"], a["case_token"]
    pending_cases.add(aid)
    cleanups.callback(cleanup_case, aid, atok)
    status, b, _ = call("POST", "/cases", body={"facts": FACTS, "lang": "hi"})
    check("create_case_b", status == 201, f"status={status}")
    bid, btok = b["case_id"], b["case_token"]
    pending_cases.add(bid)
    cleanups.callback(cleanup_case, bid, btok)
    fresh = requests.Session()
    status, loaded, _ = call("GET", f"/cases/{aid}", headers=auth(atok), session=fresh)
    check("persistence_fresh_session", status == 200 and loaded.get("facts") == FACTS, f"status={status}")
    status, _, _ = call("GET", f"/cases/{aid}")
    check("missing_token_refused", status == 401, f"status={status}")
    status, _, _ = call("GET", f"/cases/{aid}", headers=auth(btok))
    check("cross_case_owner_refused", status == 401, f"status={status}")

    # Concurrent PATCHes against the real stack: each Lambda environment writes with a
    # DynamoDB conditional put; a loser reloads and re-applies, so no acknowledged update is lost.
    def patch_one(i: int):
        return call("PATCH", f"/cases/{aid}", body={f"concurrency_k{i}": i}, headers=auth(atok), session=requests.Session())[0]
    with ThreadPoolExecutor(8) as pool:
        statuses = list(pool.map(patch_one, range(16)))
    status, after, _ = call("GET", f"/cases/{aid}", headers=auth(atok), session=requests.Session())
    kept = all(after.get("facts", {}).get(f"concurrency_k{i}") == i for i, st in enumerate(statuses) if st == 200)
    check("concurrent_patches_no_lost_update", kept and statuses.count(200) >= 14 and all(st in (200, 409) for st in statuses),
          f"statuses={ {st: statuses.count(st) for st in set(statuses)} } kept={kept}")

    # Deterministic core endpoints.
    status, patched, _ = call("PATCH", f"/cases/{aid}", body={"fault": "third_party"}, headers=auth(atok))
    check("patch_case", status == 200 and patched.get("fault") == "third_party", f"status={status}")
    status, assessment, _ = call("POST", f"/cases/{aid}/assess", body={"asOf": AS_OF}, headers=auth(atok))
    check("assess", status == 200 and bool(assessment.get("pathways")), len(assessment.get("pathways", [])))
    status, sim, _ = call("POST", f"/cases/{aid}/simulate", body={
        "asOf": AS_OF, "patch": {"reportedToBankAt": "2027-01-16T10:00:00+05:30"}}, headers=auth(atok))
    check("simulate", status == 200 and isinstance(sim, dict), f"status={status}")
    status, packet, _ = call("POST", f"/cases/{aid}/packet", body={"asOf": AS_OF}, headers=auth(atok))
    check("packet", status == 200 and bool(packet.get("evidence_index")), f"status={status}")
    status, reminder, _ = call("POST", f"/cases/{aid}/reminders", body={"asOf": AS_OF}, headers=auth(atok))
    check("reminders_ics_fallback", status == 200 and reminder.get("ics_only") is True
          and "BEGIN:VCALENDAR" in reminder.get("ics", ""), f"status={status}")
    status, bank, _ = call("POST", f"/cases/{aid}/bank-reply",
                           body={"text": "Bank says compensation not payable.", "asOf": AS_OF},
                           headers=auth(atok))
    check("bank_reply", status == 200 and bank.get("bank_decides") is True, bank.get("class"))

    # Helper invitations: stage-prefixed fragment, single use, scoped bearer.
    status, invite, _ = call("POST", f"/cases/{aid}/helpers", body={"scope": "read"}, headers=auth(atok))
    check("helper_invite_fragment", status == 200 and "#helper=" in invite.get("helper_url", "")
          and "?" not in invite.get("helper_url", ""), f"status={status}")
    check("helper_url_stage_prefix", invite.get("helper_url", "").startswith(f"{stage_prefix}/#helper="),
          invite.get("helper_url", "").split("#")[0])
    invitation = parse_qs(urlparse(invite["helper_url"]).fragment)["helper"][0]
    status, _, _ = call("GET", f"/cases/{aid}", headers=auth(invitation))
    check("invitation_not_direct_credential", status == 401, f"status={status}")
    status, _, _ = call("GET", f"/cases/{aid}", params={"helper": invitation})
    check("query_helper_refused", status == 401, f"status={status}")
    status, session, _ = call("POST", f"/cases/{aid}/helper-exchange", body={"invite": invitation})
    check("helper_exchange", status == 200 and session.get("scope") == "read", f"status={status}")
    htok = session["token"]
    status, _, _ = call("GET", f"/cases/{aid}", headers=auth(htok))
    check("helper_read", status == 200, f"status={status}")
    status, _, _ = call("GET", f"/cases/{bid}", headers=auth(htok))
    check("helper_cross_case_refused", status == 401, f"status={status}")
    status, _, _ = call("PATCH", f"/cases/{aid}", body={"facts": FACTS}, headers=auth(htok))
    check("read_only_helper_no_write", status == 403, f"status={status}")
    status, _, _ = call("POST", f"/cases/{aid}/helper-exchange", body={"invite": invitation})
    check("invitation_no_replay", status == 401, f"status={status}")
    status, _, _ = call("DELETE", f"/cases/{aid}/helpers", headers=auth(atok))
    check("helper_revoke", status == 200, f"status={status}")
    status, _, _ = call("GET", f"/cases/{aid}", headers=auth(htok))
    check("revoked_helper_refused", status == 401, f"status={status}")

    # Real S3 upload; deletion must remove the object.
    status, up, _ = call("POST", f"/cases/{aid}/uploads", body={
        "kind": "screenshot", "content_type": "image/png", "bytes": base64.b64encode(png).decode()},
        headers=auth(atok))
    check("screenshot_upload", status == 200 and up.get("uploaded") is True, f"status={status}")

    status, _, _ = call("DELETE", f"/cases/{aid}", headers=auth(atok))
    if status == 204:
        pending_cases.discard(aid)
    check("delete_case", status == 204, f"status={status}")
    status, _, _ = call("GET", f"/cases/{aid}", headers=auth(atok))
    check("deleted_case_unavailable", status == 404, f"status={status}")
    status, _, _ = call("DELETE", f"/cases/{bid}", headers=auth(btok))
    if status == 204:
        pending_cases.discard(bid)
    check("delete_case_b", status == 204, f"status={status}")

    samples = [call("GET", "/health") for _ in range(20)]
    ok = sum(1 for s, _, _ in samples if s == 200)
    times = sorted(c["ms"] for c in report["calls"][-20:])
    report["latency"] = {"samples": 20, "ok": ok,
                         "p50_ms": times[len(times) // 2], "p95_ms": times[int(len(times) * 0.95) - 1],
                         "max_ms": times[-1]}
    check("health_reliability", ok == 20, f"{ok}/20")

    report["summary"] = {"total": len(report["checks"]),
                         "passed": sum(1 for c in report["checks"] if c["ok"])}
    out = Path(args.report).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"live API: {report['summary']['passed']}/{report['summary']['total']} checks; report={out}")
    for c in report["checks"]:
        if not c["ok"]:
            print("FAIL", c["name"], c["detail"])
    return 0 if report["summary"]["passed"] == report["summary"]["total"] else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
