"""Wapas API. One router, served locally by `python3 backend/app.py` and by Lambda.

The assessment function is the same engine used in the browser. Case data is
stored in DynamoDB when CASES_TABLE is set, otherwise in this process (local demo).
Only the SHA-256 of each 128-bit case token is stored.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
from decimal import Decimal
import json
import os
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

import engine
from public_assets import BASE_HEADERS, static_response

PUBLIC_DIR = Path(__file__).resolve().parent / "public"
MAX_EVIDENCE_BYTES = 2 * 1024 * 1024
HELPER_INVITE_TTL_SECONDS = 15 * 60
HELPER_SESSION_TTL_SECONDS = 30 * 60
# Base64 in JSON is ~4/3 of the binary size, plus field overhead.
MAX_BODY = 3 * 1024 * 1024
# JSON responses: never cached, never framed, never rendered as a page.
API_HEADERS = {
    "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
    "referrer-policy": BASE_HEADERS["referrer-policy"], "x-content-type-options": "nosniff",
    "x-frame-options": "DENY", "strict-transport-security": BASE_HEADERS["strict-transport-security"],
    "cross-origin-resource-policy": "same-origin",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
}
# Content types an HTML form on another site can send without a CORS preflight.
FORM_TYPES = ("application/x-www-form-urlencoded", "multipart/form-data", "text/plain")
# Optimistic concurrency: every save is a compare-and-set on this counter.
# Records written before versioning have no field and are treated as version 0.
CASE_VERSION = "version"
PATCH_RETRIES = 8
# Between conflicting PATCH retries: random wait, doubling from 15 ms up to 200 ms (full jitter),
# so simultaneous writers spread out instead of colliding again. Worst case about 0.9 s in total.
PATCH_BACKOFF_BASE_S = 0.015
PATCH_BACKOFF_CAP_S = 0.2


def _conflict_backoff(attempt: int) -> None:
    time.sleep(secrets.SystemRandom().uniform(0, min(PATCH_BACKOFF_CAP_S, PATCH_BACKOFF_BASE_S * (2 ** attempt))))
UPLOAD_TYPES = {
    "image/png": "screenshot", "image/jpeg": "screenshot", "image/webp": "screenshot",
    "audio/mp4": "voice", "audio/webm": "voice",
}
EVIDENCE_KINDS = {"screenshot", "sms", "bank_reply", "voice"}
_CASES: dict[str, dict] = {}
_LOCAL_EVIDENCE: dict[str, dict] = {}
_TABLE = os.environ.get("CASES_TABLE")
_cases_guard = threading.Lock()


class ApiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def _dynamo():
    if not _TABLE:
        return None
    import boto3  # available in Lambda

    return boto3.resource("dynamodb").Table(_TABLE)


def _plain(value: Any) -> Any:
    """DynamoDB returns Decimals; restore JSON-native numbers before use."""
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, list):
        return [_plain(v) for v in value]
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    return value


def _load_case(case_id: str) -> dict:
    table = _dynamo()
    if table is not None:
        item = table.get_item(Key={"case_id": case_id}).get("Item")
        if not item:
            raise ApiError(404, "case not found")
        return _plain(item)
    if case_id not in _CASES:
        raise ApiError(404, "case not found")
    return _plain(_CASES[case_id])


class CaseConflict(ApiError):
    def __init__(self):
        super().__init__(409, "case changed concurrently; reload and retry")


def _save_case(case: dict, *, create: bool = False) -> None:
    """Compare-and-set write: succeeds only if the stored version is the one loaded.

    DynamoDB enforces this atomically with a ConditionExpression, so it holds
    across Lambda execution environments; locally a process lock does the same.
    A write that loses the race raises CaseConflict (HTTP 409) instead of
    silently overwriting the other writer.
    """
    expected = int(case.get(CASE_VERSION, 0))
    case[CASE_VERSION] = 1 if create else expected + 1
    table = _dynamo()
    if table is not None:
        names: dict[str, str] = {}
        values: dict[str, Any] = {}
        if create:
            cond = "attribute_not_exists(#id)"
            names["#id"] = "case_id"
        elif expected == 0:
            cond = "attribute_exists(#id) AND attribute_not_exists(#v)"
            names["#id"] = "case_id"
            names["#v"] = CASE_VERSION
        else:
            cond = "#v = :expected"
            names["#v"] = CASE_VERSION
            values[":expected"] = expected
        kwargs: dict[str, Any] = {"Item": case, "ConditionExpression": cond,
                                  "ExpressionAttributeNames": names}
        if values:
            kwargs["ExpressionAttributeValues"] = values
        try:
            table.put_item(**kwargs)
        except Exception as exc:  # botocore ClientError in Lambda
            code = (getattr(exc, "response", {}) or {}).get("Error", {}).get("Code")
            if code == "ConditionalCheckFailedException":
                case[CASE_VERSION] = expected
                raise CaseConflict() from exc
            raise
        return
    with _cases_guard:
        current = _CASES.get(case["case_id"])
        if create:
            ok = current is None
        else:
            ok = current is not None and int(current.get(CASE_VERSION, 0)) == expected
        if not ok:
            case[CASE_VERSION] = expected
            raise CaseConflict()
        _CASES[case["case_id"]] = _plain(case)


def _check_case_expiry(case: dict) -> None:
    expires_at = case.get("expires_at")
    if isinstance(expires_at, (int, float)) and time.time() > float(expires_at):
        raise ApiError(410, "case expired")


def _authorize(case_id: str, headers: dict[str, str], write: bool = False,
               query: dict[str, Any] | None = None) -> dict:
    """Owner and helper credentials are bearer headers only; query strings are never trusted."""
    case = _load_case(case_id)
    auth = headers.get("authorization", "")
    if not isinstance(auth, str) or not auth.lower().startswith("bearer "):
        raise ApiError(401, "bearer token required")
    token = auth[7:]
    if not isinstance(token, str) or not token:
        raise ApiError(401, "invalid token")
    digest = hashlib.sha256(token.encode()).hexdigest()
    owner = secrets.compare_digest(digest, str(case.get("token_hash") or ""))  # counters have none
    helper = False
    if not owner:
        session_hash = case.get("helper_session_hash")
        session_scope = case.get("helper_session_scope")
        session_expiry = case.get("helper_session_expires_at")
        if (session_hash and session_scope == "read"
                and isinstance(session_expiry, (int, float)) and time.time() <= float(session_expiry)
                and secrets.compare_digest(digest, session_hash)):
            helper = True
        else:
            raise ApiError(401, "invalid token")
    _check_case_expiry(case)
    if helper and write:
        raise ApiError(403, "read-only helper token")
    return case


def _sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _query_value(query: dict[str, Any], key: str) -> str:
    value = query.get(key, "")
    if isinstance(value, list):
        return str(value[0]) if value else ""
    return str(value or "")


def _evidence_key(case_id: str, evidence_id: str) -> bool:
    """Evidence ids are S3 keys; never let a case extract another case's object."""
    return evidence_id.startswith(f"cases/{case_id}/")


def _upload(case_id: str, kind: str, content_type: str, raw: str | None) -> tuple[int, dict]:
    if not isinstance(kind, str) or kind not in EVIDENCE_KINDS:
        raise ApiError(400, "unsupported evidence kind")
    if not isinstance(content_type, str) or content_type not in UPLOAD_TYPES:
        raise ApiError(415, "unsupported content type")
    expected_family = UPLOAD_TYPES[content_type]
    if expected_family == "voice" and kind != "voice":
        raise ApiError(415, "voice content must be kind=voice")
    if kind == "voice" and expected_family != "voice":
        raise ApiError(415, "voice evidence must be audio")
    if kind in ("screenshot", "sms") and expected_family != "screenshot":
        raise ApiError(415, "screenshot/sms evidence must be an image")

    bucket = os.environ.get("EVIDENCE_BUCKET")
    evidence_id = None
    for _ in range(5):
        candidate = f"cases/{case_id}/{secrets.token_hex(12)}"
        if candidate not in _LOCAL_EVIDENCE:
            evidence_id = candidate
            break
    if evidence_id is None:
        raise ApiError(500, "could not allocate evidence id")
    if raw is None:
        if not bucket:
            raise ApiError(400, "local demo requires base64 bytes in the request")
        import boto3

        # A presigned POST can enforce a maximum object size; an unbounded
        # presigned PUT lets a caller store a huge object that later OOMs the
        # extraction Lambda when it reads the body.
        upload = boto3.client("s3", region_name=os.environ.get("AWS_REGION", "ap-south-1")).generate_presigned_post(
            Bucket=bucket, Key=evidence_id,
            Fields={"Content-Type": content_type,
                    "x-amz-server-side-encryption": "AES256",
                    "x-amz-meta-case-id": case_id, "x-amz-meta-kind": kind},
            Conditions=[{"Content-Type": content_type},
                        ["content-length-range", 0, MAX_EVIDENCE_BYTES],
                        {"x-amz-server-side-encryption": "AES256"},
                        {"x-amz-meta-case-id": case_id}, {"x-amz-meta-kind": kind}],
            ExpiresIn=300)
        return 200, {"evidence_id": evidence_id, "upload": upload, "uploaded": False}

    if not isinstance(raw, (str, bytes)):
        raise ApiError(400, "bytes must be valid base64")
    try:
        data = base64.b64decode(raw, validate=True)
    except (ValueError, binascii.Error, TypeError):
        raise ApiError(400, "bytes must be valid base64")
    if not data:
        raise ApiError(400, "empty upload")
    if len(data) > MAX_EVIDENCE_BYTES:
        raise ApiError(413, "evidence exceeds 2 MB")
    digest = hashlib.sha256(data).hexdigest()
    if bucket:
        import boto3

        boto3.client("s3", region_name=os.environ.get("AWS_REGION", "ap-south-1")).put_object(
            Bucket=bucket, Key=evidence_id, Body=data, ContentType=content_type,
            ServerSideEncryption="AES256", Metadata={"case-id": case_id, "kind": kind, "sha256": digest})
    else:
        _LOCAL_EVIDENCE[evidence_id] = {"data": data, "case_id": case_id, "content_type": content_type}
    return 200, {"evidence_id": evidence_id, "upload_url": None, "uploaded": True,
                 "sha256": digest, "size": len(data)}


def _ai_budget(case: dict, *, record: bool = False) -> None:
    """Enforce AI caps; production counters are atomic DynamoDB updates."""
    day = datetime.now(timezone.utc).date().isoformat()
    daily_cap = int(os.environ.get("AI_DAILY_CAP", "300"))
    case_cap = int(os.environ.get("AI_PER_CASE_CAP", "20"))
    table = _dynamo()
    if table is not None:
        if not record:
            counter = table.get_item(Key={"case_id": "__ai_counter__"}).get("Item") or {}
            stored = table.get_item(Key={"case_id": case["case_id"]}).get("Item") or case
            if int(counter.get("counts", {}).get(day, 0)) >= daily_cap:
                raise ApiError(429, "daily AI limit reached; enter fields manually")
            if int(stored.get("ai_calls", {}).get(day, 0)) >= case_cap:
                raise ApiError(429, "case AI limit reached; enter fields manually")
            return
        try:
            table.update_item(
                Key={"case_id": "__ai_counter__"},
                UpdateExpression="ADD #field.#day :one",
                ConditionExpression="attribute_not_exists(#field.#day) OR #field.#day < :cap",
                ExpressionAttributeNames={"#field": "counts", "#day": day},
                ExpressionAttributeValues={":one": 1, ":cap": daily_cap},
            )
            updated = table.update_item(
                Key={"case_id": case["case_id"]},
                UpdateExpression="ADD #field.#day :one",
                ConditionExpression="attribute_not_exists(#field.#day) OR #field.#day < :cap",
                ExpressionAttributeNames={"#field": "ai_calls", "#day": day},
                ExpressionAttributeValues={":one": 1, ":cap": case_cap},
                ReturnValues="UPDATED_NEW",
            )
        except Exception as exc:  # botocore ClientError in Lambda
            code = (getattr(exc, "response", {}) or {}).get("Error", {}).get("Code")
            if code == "ConditionalCheckFailedException":
                raise ApiError(429, "AI limit reached; enter fields manually")
            raise
        case.setdefault("ai_calls", {})[day] = int(updated["Attributes"]["ai_calls"][day])
        return

    counter = _CASES.setdefault("__ai_counter__", {"case_id": "__ai_counter__", "counts": {}})
    counts = counter.setdefault("counts", {})
    global_used = int(counts.get(day, 0))
    case_used = int(case.setdefault("ai_calls", {}).get(day, 0))
    if not record:
        if global_used >= daily_cap:
            raise ApiError(429, "daily AI limit reached; enter fields manually")
        if case_used >= case_cap:
            raise ApiError(429, "case AI limit reached; enter fields manually")
        return
    counts[day] = global_used + 1
    case["ai_calls"][day] = case_used + 1


def _strip_client_port(raw: str) -> str:
    """Drop a trailing port from IPv4:port or [IPv6]:port. Never guess at bare IPv6."""
    raw = raw.strip()
    if raw.startswith("[") and "]" in raw:
        return raw[1:raw.index("]")]
    if raw.count(".") == 3 and raw.count(":") == 1 and raw.rsplit(":", 1)[-1].isdigit():
        return raw.rsplit(":", 1)[0]
    return raw


def _client_budget_key(headers: dict[str, str] | None) -> str:
    """Hash an anonymous feature-quota key; addresses are never retained.

    Order matters: API Gateway's requestContext source IP cannot be set by the
    client, while ``cloudfront-viewer-address`` is only added by CloudFront and
    is therefore spoofable when the API is reachable directly. Prefer the
    unspoofable value, then the last X-Forwarded-For hop (API Gateway appends
    the real source), and only then the CloudFront header.
    """
    headers = headers or {}
    xff = [part.strip() for part in headers.get("x-forwarded-for", "").split(",") if part.strip()]
    raw = (headers.get("_wapas_source_ip") or (xff[-1] if xff else "")
           or headers.get("cloudfront-viewer-address") or "anonymous")
    return hashlib.sha256(_strip_client_port(raw).encode()).hexdigest()[:20]


def _optional_feature_budget(name: str, cap: int, client_cap: int,
                             headers: dict[str, str]) -> bool:
    """Apply an anonymous-client cap before consuming the shared AWS quota."""
    if not _daily_budget(f"{name}_client_{_client_budget_key(headers)}", client_cap):
        return False
    return _daily_budget(name, cap)


def _understand_budget(headers: dict[str, str] | None = None) -> bool:
    return _optional_feature_budget(
        "understand", int(os.environ.get("UNDERSTAND_DAILY_CAP", "300")),
        int(os.environ.get("UNDERSTAND_PER_CLIENT_DAILY_CAP", "6")), headers,
    )


def _daily_budget(name: str, cap: int) -> bool:
    """One atomic daily counter per optional AWS feature; False once the cap is reached."""
    day = datetime.now(timezone.utc).date().isoformat()
    key = f"__{name}_counter__"
    table = _dynamo()
    if table is not None:
        try:
            table.update_item(
                Key={"case_id": key},
                UpdateExpression="ADD #field.#day :one",
                ConditionExpression="attribute_not_exists(#field.#day) OR #field.#day < :cap",
                ExpressionAttributeNames={"#field": "counts", "#day": day},
                ExpressionAttributeValues={":one": 1, ":cap": cap},
            )
            return True
        except Exception as exc:  # botocore ClientError in Lambda
            code = (getattr(exc, "response", {}) or {}).get("Error", {}).get("Code")
            if code == "ConditionalCheckFailedException":
                return False
            raise
    with _cases_guard:
        counts = _CASES.setdefault(key, {"case_id": key, "counts": {}})["counts"]
        if int(counts.get(day, 0)) >= cap:
            return False
        counts[day] = int(counts.get(day, 0)) + 1
        return True


def _is_owner(case: dict, headers: dict[str, str]) -> bool:
    auth = headers.get("authorization", "")
    if not isinstance(auth, str) or not auth.lower().startswith("bearer "):
        return False
    return secrets.compare_digest(hashlib.sha256(auth[7:].encode()).hexdigest(), case["token_hash"])


def _ics(assessment: dict) -> str:
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Wapas//Reminders//EN"]
    for i, d in enumerate(x for x in assessment["deadlines"] if x["dueDate"]):
        lines += ["BEGIN:VEVENT", f"UID:wapas-{i}@wapas.local",
                  f"DTSTAMP:{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}",
                  f"DTSTART;VALUE=DATE:{d['dueDate'].replace('-', '')}",
                  f"SUMMARY:{d['label'].replace(',', '\\,')}", "END:VEVENT"]
    lines.append("END:VCALENDAR")
    return "\r\n".join(lines)


def _is_valid_case_id(case_id: str) -> bool:
    return isinstance(case_id, str) and bool(re.fullmatch(r"[A-Za-z0-9_-]{1,64}", case_id))


def _safe_evidence_id(case_id: str, evidence_id: str) -> bool:
    if not isinstance(evidence_id, str) or not evidence_id:
        return False
    if not _evidence_key(case_id, evidence_id):
        return False
    # Reject traversal and odd characters even if prefix matches.
    if ".." in evidence_id or "\\" in evidence_id or "//" in evidence_id:
        return False
    return bool(re.fullmatch(rf"cases/{re.escape(case_id)}/[A-Za-z0-9_-]+", evidence_id))


def _valid_email(email: str) -> bool:
    if not isinstance(email, str) or not email or len(email) > 254:
        return False
    if any(c in email for c in "\r\n<>\"'"):
        return False
    return bool(re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+", email))


def route(method: str, path: str, body: dict, headers: dict[str, str],
          query: dict[str, Any] | None = None, base_path: str = "") -> tuple[int, dict]:
    if not isinstance(body, dict):
        raise ApiError(400, "body must be a JSON object")
    path = path.rstrip("/") or "/"
    if path == "/v1" or path.startswith("/v1/"):
        import network

        return network.handle(method, path, body, headers, query)
    if path == "/health" and method == "GET":
        import speak
        import understand

        return 200, {"ok": True, "engine": engine.ENGINE_VERSION, "packs": engine.PACKS["version"],
                     "understand": understand.enabled(), "speak": speak.enabled()}
    if path == "/rules/packs" and method == "GET":
        return 200, engine.PACKS
    if path == "/intake" and method == "POST":
        # Deterministic Hindi/English typed-text intake. No AWS service, no
        # model: it only proposes fields for the user to confirm.
        import voice

        text = body.get("text", "")
        if not isinstance(text, str):
            text = ""
        return 200, voice.fields_from_text(text[:5000])
    if path == "/understand" and method == "POST":
        # Optional Amazon Bedrock reader. It only proposes values the browser validates
        # again and the person confirms; it never decides rights. Capped per day.
        import understand

        text = body.get("text", "")
        as_of = body.get("asOf")
        if not isinstance(text, str) or not text.strip():
            raise ApiError(400, "text required")
        if not isinstance(as_of, str):
            as_of = None
        if not understand.enabled():
            return 200, {"source": "rules", "fields": {}}
        if not _understand_budget(headers):
            return 200, {"source": "rules", "fields": {}, "note": "ai_daily_limit"}
        return 200, understand.understand(text[:understand.MAX_TEXT], as_of)
    if path == "/speak" and method == "POST":
        # Optional Amazon Polly voice for "Do this now". Short text, daily cap, browser fallback.
        import speak

        text = body.get("text", "")
        lang = body.get("lang", "en")
        if not isinstance(text, str) or not text.strip():
            raise ApiError(400, "text required")
        if not speak.enabled() or not _optional_feature_budget(
                "speak", int(os.environ.get("SPEAK_DAILY_CAP", "300")),
                int(os.environ.get("SPEAK_PER_CLIENT_DAILY_CAP", "8")), headers):
            return 200, {"source": "browser"}
        return 200, speak.speak(text, lang if lang in ("hi", "en") else "en")
    if path in ("/assess", "/simulate") and method == "POST":
        if path == "/assess":
            facts = body.get("facts")
            as_of = body.get("asOf")
            if not isinstance(facts, dict) or not isinstance(as_of, str):
                raise ApiError(400, "facts and asOf required")
            return 200, engine.assess(facts, as_of)
        base = body.get("base")
        patch = body.get("patch")
        as_of = body.get("asOf")
        if not isinstance(base, dict) or not isinstance(patch, dict) or not isinstance(as_of, str):
            raise ApiError(400, "base, patch, and asOf required")
        return 200, engine.simulate(base, patch, as_of)

    if path == "/cases" and method == "POST":
        facts = body.get("facts") or {}
        if not isinstance(facts, dict):
            raise ApiError(400, "facts must be an object")
        lang = body.get("lang", "hi")
        if not isinstance(lang, str):
            lang = "hi"
        case_id, token = secrets.token_hex(8), secrets.token_urlsafe(24)
        case = {"case_id": case_id, "token_hash": _sha256_text(token),
                "facts": facts, "lang": lang,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "expires_at": int(time.time()) + 30 * 24 * 60 * 60}
        _save_case(case, create=True)
        return 201, {"case_id": case_id, "case_token": token}
    match = re.fullmatch(
        r"/cases/([A-Za-z0-9_-]+)"
        r"(?:/(assess|simulate|reminders|packet|helpers|helper-exchange|uploads|extract|transcribe|bank-reply|transcripts))?"
        r"(?:/([A-Za-z0-9_-]+))?", path)
    if not match:
        raise ApiError(404, "not found")
    case_id, action, sub_id = match.groups()
    if sub_id and action != "transcripts":
        raise ApiError(404, "not found")
    if action == "helper-exchange" and method == "POST":
        # The invitation lives in a URL fragment, never a request query string.
        # It is exchanged here for a short-lived scoped bearer token.
        case = _load_case(case_id)
        _check_case_expiry(case)
        invite = body.get("invite")
        invite_hash = case.get("helper_hash")
        invite_expiry = case.get("helper_expires_at")
        if (not isinstance(invite, str) or not invite or not invite_hash
                or not isinstance(invite_expiry, (int, float)) or time.time() > float(invite_expiry)
                or not secrets.compare_digest(_sha256_text(invite), invite_hash)):
            raise ApiError(401, "invalid or expired invitation")
        scope = case.get("helper_scope", "read")
        token = secrets.token_urlsafe(18)
        case["helper_session_hash"] = _sha256_text(token)
        case["helper_session_scope"] = scope
        case["helper_session_expires_at"] = int(time.time()) + HELPER_SESSION_TTL_SECONDS
        case.pop("helper_hash", None)
        case.pop("helper_expires_at", None)
        _save_case(case)
        return 200, {"token": token, "scope": scope, "expires_in": HELPER_SESSION_TTL_SECONDS}
    if action is None and method == "PATCH":
        # PATCH is a field merge, so on a version conflict it is safe to reload
        # the latest case and re-apply the same fields. Other writers get a 409.
        for attempt in range(PATCH_RETRIES):
            case = _authorize(case_id, headers, write=True, query=query)
            case["facts"].update(body)
            case["updated_at"] = datetime.now(timezone.utc).isoformat()
            try:
                _save_case(case)
            except CaseConflict:
                if attempt + 1 < PATCH_RETRIES:
                    _conflict_backoff(attempt)
                continue
            return 200, case["facts"]
        raise CaseConflict()
    case = _authorize(case_id, headers, write=method in ("PATCH", "POST", "DELETE"), query=query)
    if action is None and method == "GET":
        return 200, {k: case[k] for k in ("case_id", "facts", "created_at") if k in case}
    if action is None and method == "DELETE":
        if os.environ.get("SCHEDULER_ROLE_ARN"):
            try:
                import remind

                remind.delete_schedules(case_id)
            except Exception:
                pass
        bucket = os.environ.get("EVIDENCE_BUCKET")
        for item in case.get("evidence", []):
            ev_id = item.get("id")
            if not isinstance(ev_id, str):
                continue
            try:
                if bucket:
                    if not _safe_evidence_id(case_id, ev_id):
                        continue
                    import boto3

                    boto3.client("s3", region_name=os.environ.get("AWS_REGION", "ap-south-1")).delete_object(
                        Bucket=bucket, Key=ev_id)
                else:
                    _LOCAL_EVIDENCE.pop(ev_id, None)
            except Exception:
                pass
        table = _dynamo()
        if table is not None:
            table.delete_item(Key={"case_id": case_id})
        else:
            _CASES.pop(case_id, None)
        return 204, {}
    if action in ("assess", "simulate") and method == "POST":
        facts = dict(case["facts"])
        facts.update(body.get("overrides") or {})
        if action == "assess":
            return 200, engine.assess(facts, body.get("asOf", facts.get("asOf", datetime.now(timezone.utc).isoformat())))
        return 200, engine.simulate(facts, body["patch"], body["asOf"])
    if action == "reminders" and method == "POST":
        as_of = body.get("asOf")
        if not isinstance(as_of, str) or not as_of:
            raise ApiError(400, "asOf required")
        email = body.get("email")
        if email is not None and email != "":
            if not _valid_email(email):
                raise ApiError(400, "invalid email")
        result = engine.assess(case["facts"], as_of)
        due = [d for d in result["deadlines"] if d["dueDate"]]
        scheduled: list[str] = []
        ics_only = True
        if email and os.environ.get("SCHEDULER_ROLE_ARN"):
            import remind

            scheduled = remind.schedule(case_id, due, email)
            ics_only = False
        return 200, {"scheduled": [{"id": name, "due": next(d["dueDate"] for d in due if name.endswith(d["id"].replace(".", "-")))}
                                   for name in scheduled], "ics": _ics(result), "ics_only": ics_only}
    if action == "packet" and method == "POST":
        result = engine.assess(case["facts"], body["asOf"])
        text = json.dumps(result, ensure_ascii=False, sort_keys=True)
        return 200, {"assessment": result, "evidence_index": [{"id": "case", "sha256": _sha256_text(text)}]}
    if action == "uploads" and method == "POST":
        status, payload = _upload(case_id, body.get("kind", "screenshot"),
                                  body.get("content_type") or body.get("contentType") or "", body.get("bytes"))
        case.setdefault("evidence", []).append({
            "id": payload["evidence_id"], "kind": body.get("kind", "screenshot"),
            "content_type": body.get("content_type") or body.get("contentType"),
            "sha256": payload.get("sha256"), "bytes": payload.get("size"),
            "deleted_original": False, "user_confirmed": False,
        })
        _save_case(case)
        return status, payload
    if action == "extract" and method == "POST":
        import extract

        evidence_id = body.get("evidence_id")
        if not _safe_evidence_id(case_id, evidence_id):
            raise ApiError(404, "evidence not found for this case")
        bucket = os.environ.get("EVIDENCE_BUCKET")
        local = None
        if bucket:
            pass
        else:
            local = _LOCAL_EVIDENCE.get(evidence_id)
            if not local or local.get("case_id") != case_id:
                raise ApiError(404, "evidence not found for this case")
        _ai_budget(case)
        status = 200
        try:
            if bucket:
                result = extract.extract(evidence_id, bucket)
            else:
                result = extract.manual()
        except ValueError as exc:
            raise ApiError(422, "unreadable evidence")
        except Exception:
            # AI failure must never become a dead end: fall back to confirmed manual entry.
            result = extract.manual()
            if bucket:
                status = 503
        if local is not None and status == 200:
            _LOCAL_EVIDENCE.pop(evidence_id, None)
        if status == 200 and bucket:
            _ai_budget(case, record=True)
        if status != 200 or not bucket:
            result["fallback"] = "manual"
        record = next((e for e in case.get("evidence", []) if e.get("id") == evidence_id), None)
        if record is None:
            record = {"id": evidence_id}
            case.setdefault("evidence", []).append(record)
        record.update({"deleted_original": status == 200 and bool(bucket),
                       "extracted_fields": result.get("fields"), "user_confirmed": False})
        _save_case(case)
        return status, result
    if action == "helpers" and method == "POST":
        if not _is_owner(case, headers):
            raise ApiError(403, "owner token required")
        invite = secrets.token_urlsafe(18)
        case["helper_hash"] = _sha256_text(invite)
        # Helpers are deliberately view-only. Ignore a legacy write request
        # rather than widening access for an older browser.
        case["helper_scope"] = "read"
        case["helper_expires_at"] = int(time.time()) + HELPER_INVITE_TTL_SECONDS
        case.pop("helper_session_hash", None)
        case.pop("helper_session_scope", None)
        case.pop("helper_session_expires_at", None)
        _save_case(case)
        # Fragment is never sent to the server or written to access logs.
        # base_path preserves the API Gateway stage prefix so the link opens
        # the app at /<stage>/ and its relative API calls stay same-origin.
        return 200, {"helper_url": f"{base_path}/#helper={invite}&case={case_id}",
                     "scope": case["helper_scope"], "expires_in": HELPER_INVITE_TTL_SECONDS}
    if action == "helpers" and method == "DELETE":
        if not _is_owner(case, headers):
            raise ApiError(403, "owner token required")
        for key in ("helper_hash", "helper_scope", "helper_expires_at",
                    "helper_session_hash", "helper_session_scope", "helper_session_expires_at"):
            case.pop(key, None)
        _save_case(case)
        return 200, {"revoked": True}
    if action == "bank-reply" and method == "POST":
        import bank_reply

        raw_text = body.get("text", "")
        if raw_text is None:
            text = ""
        elif isinstance(raw_text, str):
            text = raw_text
        elif isinstance(raw_text, (int, float, bool)):
            text = str(raw_text)
        else:
            text = ""
        if len(text) > 10000:
            text = text[:10000]
        as_of = body.get("asOf", datetime.now(timezone.utc).isoformat())
        if not isinstance(as_of, str) or not as_of:
            as_of = datetime.now(timezone.utc).isoformat()
        try:
            result = bank_reply.classify(text, case["facts"], as_of)
        except Exception:
            result = {"class": "UNCLASSIFIED_RULE_ONLY",
                      "deadline": None,
                      "next_steps": ["Do not send this reply to a language model for a decision; treat it as evidence.",
                                     "Enter the bank's date and reasons manually, then re-run the timeline."],
                      "cite": "", "bank_decides": True}
        if not isinstance(result, dict):
            result = {"class": "UNCLASSIFIED_RULE_ONLY", "deadline": None, "next_steps": [], "cite": "", "bank_decides": True}
        result["bank_decides"] = True
        return 200, result
    if action == "transcribe" and method == "POST":
        import voice

        evidence_id = body.get("evidence_id")
        if not _safe_evidence_id(case_id, evidence_id):
            raise ApiError(404, "voice evidence not found for this case")
        bucket = os.environ.get("EVIDENCE_BUCKET")
        if not bucket:
            return 503, {"fallback": "manual", "error": "voice needs AWS Transcribe"}
        record = next((e for e in case.get("evidence", []) if e.get("id") == evidence_id), None)
        if not record or record.get("kind") != "voice":
            raise ApiError(404, "voice evidence not found for this case")
        try:
            job = voice.start(case_id, evidence_id, bucket, record.get("content_type", "audio/mp4"))
        except Exception:
            # Optional AWS integration must never break the deterministic core.
            return 503, {"fallback": "manual", "error": "transcription unavailable"}
        record["transcribe_job"] = job["job_name"]
        _save_case(case)
        return 200, {**job, "poll_url": f"/cases/{case_id}/transcripts/{job['job_name']}"}
    if action == "transcripts" and method == "GET":
        import voice

        bucket = os.environ.get("EVIDENCE_BUCKET")
        if not bucket or not sub_id:
            return 503, {"fallback": "manual", "error": "voice needs AWS Transcribe"}
        record = next((e for e in case.get("evidence", []) if e.get("transcribe_job") == sub_id), None)
        if record is None:
            raise ApiError(404, "transcription job not found for this case")
        try:
            result = voice.result(sub_id, bucket)
        except Exception:
            return 503, {"fallback": "manual", "error": "transcription unavailable"}
        if result.get("status") == "COMPLETED":
            voice.delete_media(record["id"], bucket)
            record["deleted_original"] = True
            record["transcript_fields"] = result.get("fields", {})
            _save_case(case)
        return 200, result
    raise ApiError(405, "method not allowed")


def request_guard(method: str, headers: dict[str, str], raw: str, path: str = "") -> None:
    """Refuse requests another website could forge from a visitor's browser.

    Browsers label every request with Sec-Fetch-Site; the app itself only ever calls
    its own origin, so a cross-site call can only be a forged one (it would otherwise
    burn the daily AI caps or poke at a case). Requests without the header (curl,
    older browsers, AWS tests) are still subject to every token and cap check.
    A JSON body is also required, so a plain HTML form cannot reach a handler.
    """
    # /v1 authenticates with bearer device tokens only (never cookies), so a forged
    # cross-site request carries no credential; the browser extension calls it cross-site.
    if headers.get("sec-fetch-site", "").strip().lower() == "cross-site" and not path.startswith("/v1/"):
        raise ApiError(403, "cross-site request blocked")
    if method in ("POST", "PATCH", "PUT", "DELETE") and raw:
        media = headers.get("content-type", "").split(";")[0].strip().lower()
        if media in FORM_TYPES:
            raise ApiError(415, "send the request body as application/json")


def handle_event(event: dict) -> dict:
    """API Gateway proxy handler for both the public app and the JSON API."""
    headers = {k.lower(): str(v) for k, v in (event.get("headers") or {}).items()}
    source_ip = ((event.get("requestContext") or {}).get("identity") or {}).get("sourceIp")
    if isinstance(source_ip, str) and source_ip:
        # This internal key is overwritten from API Gateway, never trusted from
        # a client-provided header.
        headers["_wapas_source_ip"] = source_ip
    method = event.get("httpMethod", "GET")
    path = urlparse(event.get("path", "/")).path
    # requestContext.path includes the stage; event.path does not. The prefix
    # keeps helper links, browser imports and API calls at the same stage.
    rc_path = str((event.get("requestContext") or {}).get("path") or "")
    base_path = ""
    if rc_path and rc_path != path:
        if rc_path.endswith(path):
            base_path = rc_path[:-len(path)].rstrip("/")
        elif path == "/" and not rc_path.endswith("/"):
            # API Gateway reports /dev (no slash) for the stage root.
            base_path = rc_path.rstrip("/")
    static = static_response(method, path, PUBLIC_DIR)
    if static is not None:
        # A stage URL without a trailing slash would otherwise resolve relative
        # imports against the parent path. Pin the document base explicitly.
        if base_path and path in ("/", "/index.html", "/network", "/network.html") and not static["isBase64Encoded"]:
            static["body"] = static["body"].replace(
                "<head>", f'<head>\n    <base href="{base_path}/">', 1)
        return static
    raw = event.get("body") or ""
    try:
        # Match the local HTTP server's cap before decoding or parsing the body.
        if len(raw) > MAX_BODY:
            raise ApiError(413, "body too large")
        request_guard(method, headers, raw, path)
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw).decode()
        body = json.loads(raw) if raw else {}
        if not isinstance(body, dict):
            raise ApiError(400, "body must be a JSON object")
        status, payload = route(method, path, body, headers,
                                event.get("queryStringParameters") or {}, base_path)
    except ApiError as exc:
        status, payload = exc.status, {"error": exc.message}
    except (KeyError, TypeError, ValueError, AttributeError, json.JSONDecodeError):
        status, payload = 400, {"error": "invalid request"}
    if status == 204:
        return {"statusCode": 204, "headers": {k: v for k, v in API_HEADERS.items() if k != "content-type"},
                "body": ""}
    return {"statusCode": status, "headers": dict(API_HEADERS),
            "body": json.dumps(payload, ensure_ascii=False)}


def lambda_handler(event: dict, _context: Any) -> dict:
    if event.get("task") == "remind":
        import remind

        detail = event.get("detail") or event
        try:
            remind.send_email(detail["email"], f"Wapas deadline: {detail['label']}",
                              f"Your {detail['label']} is due {detail['due_date']}. {detail.get('cite', '')}")
            return {"sent": True}
        except remind.SandboxOnly:
            return {"sent": False, "reason": "ses_sandbox"}
    return handle_event(event)


class Handler(BaseHTTPRequestHandler):
    def _reply(self, status: int, payload: dict | None) -> None:
        raw = b"" if status == 204 else json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        for name, value in API_HEADERS.items():
            self.send_header(name, value)
        self.send_header("content-length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _dispatch(self) -> None:
        length = int(self.headers.get("content-length", "0") or 0)
        if length > MAX_BODY:
            self._reply(413, {"error": "body too large"})
            return
        raw = self.rfile.read(length).decode() if length else ""
        try:
            parsed = urlparse(self.path)
            request_guard(self.command, {k.lower(): v for k, v in self.headers.items()}, raw, parsed.path)
            body = json.loads(raw) if raw else {}
            if not isinstance(body, dict):
                raise ApiError(400, "body must be a JSON object")
            query = {k: v for k, v in parse_qs(parsed.query).items()}
            status, payload = route(self.command, parsed.path, body,
                                    {k.lower(): v for k, v in self.headers.items()}, query)
        except ApiError as exc:
            status, payload = exc.status, {"error": exc.message}
        except (KeyError, TypeError, ValueError, AttributeError, json.JSONDecodeError):
            status, payload = 400, {"error": "invalid request"}
        self._reply(status, payload)

    do_GET = do_POST = do_PATCH = do_PUT = do_DELETE = _dispatch

    def log_message(self, fmt: str, *args: Any) -> None:
        pass


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    print(f"Wapas API on http://127.0.0.1:{port} (engine {engine.ENGINE_VERSION})")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
