"""W.A.P.A.S. Network API (/v1). Contract: packages/contracts/NETWORK_API.md.

Storage is in-memory by default (local preview, tests) and DynamoDB + S3 when
NETWORK_TABLE (and NETWORK_EVIDENCE_BUCKET) are set. One item model works for
both: every record is (pk, sk) + attributes.

Rate limits are kept in process memory. On Lambda that means per execution
environment, not global; API Gateway stage throttling is the global backstop.
"""
from __future__ import annotations

import base64
import binascii
import copy
import hashlib
import json
import os
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any, Callable

import network_rules as rules

API_VERSION = "v1"
MAX_BODY = 64 * 1024
MAX_EVIDENCE_BYTES = 2 * 1024 * 1024
MAX_EVIDENCE_TEXT = 20_000
PAIR_TTL = 10 * 60
REPORT_WINDOW = 90 * 24 * 3600
DUPLICATE_WINDOW = 24 * 3600
PAIR_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
PLATFORMS = {"web", "android", "extension"}
INDICATOR_TYPES = {"phone", "url", "domain", "upi", "message_pattern", "organization"}
STATUS_ORDER = ["unknown", "no_known_reports", "unverified_report", "suspicious", "high_risk", "verified_malicious"]
DISTRIBUTED = {"suspicious", "high_risk", "verified_malicious"}
CATEGORIES = {"phishing", "payment_fraud", "impersonation", "fake_kyc", "digital_arrest", "job_investment",
              "otp_request", "other", "not_scam"}
INCIDENT_STATUSES = {"open", "reported_to_bank", "reported_to_1930", "recovery_in_progress", "closed"}
EVIDENCE_KINDS = {"message_text", "url", "note", "screenshot", "transaction_ref", "page_metadata"}
EVIDENCE_ORIGINS = {"original", "generated"}
ALERT_KINDS = {"warning_shown", "report_submitted", "incident_created", "network_match"}
RISK_LEVELS = {"none_found", "low", "medium", "high"}
RETENTION_DAYS = {30, 90, 365}
DEFAULT_PRIVACY = {"share_reports": True, "log_encounters": True, "evidence_retention_days": 90}
IMAGE_MAGIC = {"image/png": b"\x89PNG\r\n\x1a\n", "image/jpeg": b"\xff\xd8\xff", "image/webp": b"RIFF"}
CAPSULE_STATEMENT = (
    "Each SHA-256 hash shows that the item has not changed since W.A.P.A.S. received it. "
    "A hash does not prove that the incident happened, who sent a message, or that the content is genuine. "
    "Items marked 'generated' were produced by W.A.P.A.S. (for example a rule-based risk explanation); "
    "items marked 'original' were supplied by the user.")
CAPSULE_STATEMENT_HI = (
    "हर SHA-256 हैश दिखाता है कि W.A.P.A.S. को मिलने के बाद वह सामग्री बदली नहीं है। "
    "हैश यह साबित नहीं करता कि घटना हुई, संदेश किसने भेजा या सामग्री असली है।")
VERIFIED_FILE = Path(__file__).resolve().parent / "rules" / "verified_indicators.json"

LIMITS = {  # name: (max events, window seconds)
    "create_account": (20, 3600),
    "pair_attempt": (20, 600),
    "analyze": (120, 60),
    "report": (20, 3600),
    "write": (300, 3600),
}

now: Callable[[], float] = time.time


class NetError(Exception):
    CODES = {400: "bad_request", 401: "unauthorized", 403: "forbidden", 404: "not_found", 405: "method_not_allowed",
             409: "conflict", 410: "gone", 413: "payload_too_large", 415: "unsupported_media_type",
             429: "rate_limited", 500: "internal"}

    def __init__(self, status: int, message: str, code: str | None = None):
        super().__init__(message)
        self.status, self.message = status, message
        self.code = code or self.CODES.get(status, "error")


def iso(ts: float | int | None) -> str | None:
    if ts is None:
        return None
    return datetime.fromtimestamp(float(ts), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_iso(value: Any) -> float | None:
    if not isinstance(value, str) or not value or len(value) > 40:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.timestamp()


def _new_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(8)}"


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


# ── storage ───────────────────────────────────────────────────────────────────

def _plain(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, list):
        return [_plain(v) for v in value]
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    return value


class MemoryStore:
    def __init__(self) -> None:
        self.items: dict[tuple[str, str], dict] = {}
        self.blobs: dict[str, bytes] = {}
        self.lock = threading.RLock()

    def get(self, pk: str, sk: str) -> dict | None:
        with self.lock:
            item = self.items.get((pk, sk))
            return copy.deepcopy(item) if item else None

    def put(self, item: dict, if_absent: bool = False) -> bool:
        with self.lock:
            key = (item["pk"], item["sk"])
            if if_absent and key in self.items:
                return False
            self.items[key] = copy.deepcopy(item)
            return True

    def delete(self, pk: str, sk: str) -> None:
        with self.lock:
            self.items.pop((pk, sk), None)

    def take(self, pk: str, sk: str) -> dict | None:
        with self.lock:
            return self.items.pop((pk, sk), None)

    def query(self, pk: str, prefix: str = "") -> list[dict]:
        with self.lock:
            return [copy.deepcopy(v) for (p, s), v in sorted(self.items.items())
                    if p == pk and s.startswith(prefix)]

    def put_blob(self, key: str, data: bytes) -> None:
        with self.lock:
            self.blobs[key] = data

    def get_blob(self, key: str) -> bytes | None:
        with self.lock:
            return self.blobs.get(key)

    def delete_blob(self, key: str) -> None:
        with self.lock:
            self.blobs.pop(key, None)


class DynamoStore:
    """Single-table DynamoDB (pk, sk). Evidence bytes go to S3 when a bucket is set."""

    def __init__(self, table: str, bucket: str | None) -> None:
        import boto3

        self.table = boto3.resource("dynamodb").Table(table)
        self.bucket = bucket
        self.s3 = boto3.client("s3") if bucket else None

    def get(self, pk: str, sk: str) -> dict | None:
        item = self.table.get_item(Key={"pk": pk, "sk": sk}, ConsistentRead=True).get("Item")
        return _plain(item) if item else None

    def put(self, item: dict, if_absent: bool = False) -> bool:
        kwargs: dict[str, Any] = {"Item": json.loads(json.dumps(item), parse_float=Decimal)}
        if if_absent:
            kwargs["ConditionExpression"] = "attribute_not_exists(pk)"
        try:
            self.table.put_item(**kwargs)
        except Exception as exc:  # botocore ClientError
            code = (getattr(exc, "response", {}) or {}).get("Error", {}).get("Code")
            if code == "ConditionalCheckFailedException":
                return False
            raise
        return True

    def delete(self, pk: str, sk: str) -> None:
        self.table.delete_item(Key={"pk": pk, "sk": sk})

    def take(self, pk: str, sk: str) -> dict | None:
        response = self.table.delete_item(Key={"pk": pk, "sk": sk}, ReturnValues="ALL_OLD")
        item = response.get("Attributes")
        return _plain(item) if item is not None else None

    def query(self, pk: str, prefix: str = "") -> list[dict]:
        from boto3.dynamodb.conditions import Key

        cond = Key("pk").eq(pk) & Key("sk").begins_with(prefix) if prefix else Key("pk").eq(pk)
        out: list[dict] = []
        kwargs: dict[str, Any] = {"KeyConditionExpression": cond, "ConsistentRead": True}
        while True:
            page = self.table.query(**kwargs)
            out.extend(_plain(i) for i in page.get("Items", []))
            if "LastEvaluatedKey" not in page:
                return out
            kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    def put_blob(self, key: str, data: bytes) -> None:
        if self.s3 is None:
            if len(data) > 300_000:
                raise NetError(413, "evidence storage for large files is not configured")
            self.put({"pk": "BLOB#" + key, "sk": "BLOB", "data": base64.b64encode(data).decode()})
            return
        self.s3.put_object(Bucket=self.bucket, Key=key, Body=data, ServerSideEncryption="AES256")

    def get_blob(self, key: str) -> bytes | None:
        if self.s3 is None:
            item = self.get("BLOB#" + key, "BLOB")
            return base64.b64decode(item["data"]) if item else None
        try:
            return self.s3.get_object(Bucket=self.bucket, Key=key)["Body"].read()
        except Exception:
            return None

    def delete_blob(self, key: str) -> None:
        if self.s3 is None:
            self.delete("BLOB#" + key, "BLOB")
            return
        self.s3.delete_object(Bucket=self.bucket, Key=key)


_store: MemoryStore | DynamoStore | None = None
_store_guard = threading.Lock()


def store() -> MemoryStore | DynamoStore:
    global _store
    with _store_guard:
        if _store is None:
            table = os.environ.get("NETWORK_TABLE")
            _store = DynamoStore(table, os.environ.get("NETWORK_EVIDENCE_BUCKET")) if table else MemoryStore()
        return _store


def reset(new_store: MemoryStore | DynamoStore | None = None) -> None:
    """Tests: start from an empty store."""
    global _store
    with _store_guard:
        _store = new_store
    _rate.clear()


# ── rate limiting (per process) ───────────────────────────────────────────────
_rate: dict[str, list[float]] = {}
_rate_lock = threading.Lock()


def _limit(name: str, key: str) -> None:
    cap, window = LIMITS[name]
    t = now()
    with _rate_lock:
        bucket = [x for x in _rate.get(f"{name}:{key}", []) if x > t - window]
        if len(bucket) >= cap:
            _rate[f"{name}:{key}"] = bucket
            raise NetError(429, f"too many requests; try again later ({name})")
        bucket.append(t)
        _rate[f"{name}:{key}"] = bucket


# ── request helpers ───────────────────────────────────────────────────────────

def _q(query: dict | None, name: str) -> str | None:
    if not query:
        return None
    v = query.get(name)
    if isinstance(v, list):
        v = v[0] if v else None
    return v if isinstance(v, str) else None


def _limit_param(query: dict | None) -> int:
    raw = _q(query, "limit")
    if raw is None:
        return 50
    if not raw.isdigit():
        raise NetError(400, "limit must be a number")
    return max(1, min(200, int(raw)))


def _page(items: list[dict], query: dict | None) -> tuple[list[dict], str | None]:
    limit = _limit_param(query)
    cursor = _q(query, "cursor")
    start = 0
    if cursor:
        if not cursor.isdigit():
            raise NetError(400, "invalid cursor")
        start = int(cursor)
    chunk = items[start:start + limit]
    nxt = str(start + limit) if start + limit < len(items) else None
    return chunk, nxt


def _str(body: dict, name: str, max_len: int, required: bool = False) -> str | None:
    v = body.get(name)
    if v is None:
        if required:
            raise NetError(400, f"{name} is required")
        return None
    if not isinstance(v, str):
        raise NetError(400, f"{name} must be a string")
    v = v.strip()
    if required and not v:
        raise NetError(400, f"{name} is required")
    if len(v) > max_len:
        raise NetError(400, f"{name} must be at most {max_len} characters")
    return v


def _platform(value: Any, field: str = "platform") -> str:
    if value not in PLATFORMS:
        raise NetError(400, f"{field} must be one of web, android, extension")
    return value


def _indicator(obj: Any) -> tuple[str, str]:
    if not isinstance(obj, dict):
        raise NetError(400, "indicator must be an object with type and value")
    kind = obj.get("type")
    if kind not in INDICATOR_TYPES:
        raise NetError(400, "indicator.type is not supported")
    value = rules.normalize(kind, obj.get("value"))
    if not value:
        raise NetError(400, f"indicator.value is not a valid {kind}")
    return kind, value


# ── identity ──────────────────────────────────────────────────────────────────

def _issue_device(account_id: str, platform: str, label: str) -> dict:
    s = store()
    device_id = _new_id("dev")
    token = secrets.token_urlsafe(32)
    t = now()
    s.put({"pk": f"ACC#{account_id}", "sk": f"DEV#{device_id}", "type": "device", "device_id": device_id,
           "platform": platform, "label": label, "created_at": t, "last_seen_at": t, "token_hash": _sha(token)})
    s.put({"pk": f"TOK#{_sha(token)}", "sk": "TOK", "account_id": account_id, "device_id": device_id})
    return {"account_id": account_id, "device_id": device_id, "device_token": token}


def _device_body(body: dict) -> tuple[str, str]:
    dev = body.get("device")
    if not isinstance(dev, dict):
        raise NetError(400, "device {platform, label} is required")
    platform = _platform(dev.get("platform"), "device.platform")
    label = _str(dev, "label", 80) or platform
    return platform, label


class Principal:
    def __init__(self, account_id: str, device_id: str, account: dict, device: dict):
        self.account_id, self.device_id, self.account, self.device = account_id, device_id, account, device


def _authenticate(headers: dict, required: bool = True) -> Principal | None:
    auth = headers.get("authorization", "")
    if not isinstance(auth, str) or not auth.lower().startswith("bearer ") or not auth[7:].strip():
        if required:
            raise NetError(401, "sign in required: send Authorization: Bearer <device_token>")
        return None
    s = store()
    tok = s.get(f"TOK#{_sha(auth[7:].strip())}", "TOK")
    if not tok:
        raise NetError(401, "invalid or revoked token")
    account = s.get(f"ACC#{tok['account_id']}", "META")
    device = s.get(f"ACC#{tok['account_id']}", f"DEV#{tok['device_id']}")
    if not account or not device:
        raise NetError(401, "invalid or revoked token")
    t = now()
    if t - float(device.get("last_seen_at", 0)) > 60:
        device["last_seen_at"] = t
        s.put(device)
    return Principal(tok["account_id"], tok["device_id"], account, device)


def _privacy(account: dict) -> dict:
    return {**DEFAULT_PRIVACY, **(account.get("privacy") or {})}


def create_account(body: dict, ip: str) -> tuple[int, dict]:
    _limit("create_account", ip)
    platform, label = _device_body(body)
    account_id = _new_id("acc")
    store().put({"pk": f"ACC#{account_id}", "sk": "META", "type": "account", "account_id": account_id,
                 "created_at": now(), "privacy": dict(DEFAULT_PRIVACY)}, if_absent=True)
    return 201, _issue_device(account_id, platform, label)


def me(p: Principal) -> tuple[int, dict]:
    return 200, {"account_id": p.account_id, "device_id": p.device_id, "platform": p.device["platform"],
                 "label": p.device.get("label"), "created_at": iso(p.account["created_at"]),
                 "privacy": _privacy(p.account)}


def create_pair_code(p: Principal) -> tuple[int, dict]:
    _limit("write", p.account_id)
    s = store()
    for _ in range(5):
        code = "".join(secrets.choice(PAIR_ALPHABET) for _ in range(8))
        expires = now() + PAIR_TTL
        if s.put({"pk": f"PAIR#{code}", "sk": "PAIR", "account_id": p.account_id, "expires_at": expires,
                  "ttl": int(expires) + 3600}, if_absent=True):
            return 201, {"code": code, "expires_at": iso(expires)}
    raise NetError(500, "could not create a pairing code")


def pair(body: dict, ip: str) -> tuple[int, dict]:
    _limit("pair_attempt", ip)
    code = body.get("code")
    if not isinstance(code, str) or not re.fullmatch(r"[A-Za-z0-9]{8}", code.strip()):
        raise NetError(400, "code must be the 8-character pairing code")
    platform, label = _device_body(body)
    s = store()
    # Only the request that removes the code can receive its stored value.
    item = s.take(f"PAIR#{code.strip().upper()}", "PAIR")
    if not item or float(item["expires_at"]) < now():
        raise NetError(404, "pairing code not found or expired")
    if not s.get(f"ACC#{item['account_id']}", "META"):
        raise NetError(404, "pairing code not found or expired")
    return 201, _issue_device(item["account_id"], platform, label)


def _devices(account_id: str) -> list[dict]:
    return [d for d in store().query(f"ACC#{account_id}", "DEV#")]


def list_devices(p: Principal) -> tuple[int, dict]:
    out = [{"device_id": d["device_id"], "platform": d["platform"], "label": d.get("label"),
            "created_at": iso(d["created_at"]), "last_seen_at": iso(d.get("last_seen_at")),
            "current": d["device_id"] == p.device_id} for d in _devices(p.account_id)]
    out.sort(key=lambda d: d["created_at"] or "")
    return 200, {"devices": out}


def revoke_device(p: Principal, device_id: str) -> tuple[int, None]:
    s = store()
    dev = s.get(f"ACC#{p.account_id}", f"DEV#{device_id}")
    if not dev:
        raise NetError(404, "device not found")
    s.delete(f"TOK#{dev['token_hash']}", "TOK")
    s.delete(f"ACC#{p.account_id}", f"DEV#{device_id}")
    return 204, None


# ── reputation ────────────────────────────────────────────────────────────────
_verified_cache: tuple[float, set[tuple[str, str]]] | None = None


def verified_set() -> set[tuple[str, str]]:
    global _verified_cache
    try:
        mtime = VERIFIED_FILE.stat().st_mtime
    except OSError:
        return set()
    if _verified_cache and _verified_cache[0] == mtime:
        return _verified_cache[1]
    data = json.loads(VERIFIED_FILE.read_text())
    out: set[tuple[str, str]] = set()
    for entry in data.get("indicators", []):
        kind = entry.get("type")
        value = rules.normalize(kind, entry.get("value")) if kind in INDICATOR_TYPES else None
        if value:
            out.add((kind, value))
    _verified_cache = (mtime, out)
    return out


def _ikey(kind: str, value: str) -> str:
    return f"IND#{kind}#{value}"


def _deterministic_high(kind: str, value: str) -> bool:
    if kind == "url":
        r = rules.analyze_url(value)
    elif kind == "domain":
        r = rules.analyze_url("https://" + value)
    else:
        return False
    if not r:
        return False
    weights, _signals, critical, _ = r
    return critical or sum(weights.values()) >= 60


def indicator_status(kind: str, value: str | None) -> dict:
    if not value:
        return {"indicator": {"type": kind, "value": None}, "valid": False, "status": "unknown",
                "report_count": 0, "independent_reporters": 0, "platforms": [], "categories": [],
                "first_reported_at": None, "last_reported_at": None,
                "explanation": "Not a valid indicator, so the network has no information."}
    t = now()
    stubs = [r for r in store().query(_ikey(kind, value), "RPT#")
             if not r.get("withdrawn") and float(r["created_at"]) > t - REPORT_WINDOW]
    latest: dict[str, dict] = {}
    for r in sorted(stubs, key=lambda r: r["created_at"]):
        latest[r["account_id"]] = r
    reporters = {a for a, r in latest.items() if r["category"] != "not_scam"}
    disputers = {a for a, r in latest.items() if r["category"] == "not_scam"}
    corroboration = len(reporters) - len(disputers)
    counted = [r for r in stubs if r["category"] != "not_scam"]
    platforms = sorted({r["platform"] for r in counted})
    categories = sorted({r["category"] for r in counted})
    if (kind, value) in verified_set():
        status = "verified_malicious"
        why = "On the operator-verified list of malicious indicators."
    elif corroboration >= 3:
        status = "high_risk"
        why = f"Reported by {len(reporters)} separate accounts in the last 90 days."
    elif corroboration == 2 and _deterministic_high(kind, value):
        status = "high_risk"
        why = "Reported by 2 separate accounts and the rule-based check also rates it high."
    elif corroboration == 2:
        status = "suspicious"
        why = "Reported by 2 separate accounts in the last 90 days."
    elif corroboration == 1:
        status = "unverified_report"
        why = "Reported by one account. A single report is not verified."
    else:
        status = "no_known_reports"
        why = "No current reports. This does not mean it is safe."
    if disputers and status not in ("verified_malicious",):
        why += f" {len(disputers)} account(s) disputed it."
    if status not in ("no_known_reports", "verified_malicious"):
        why += " Reports are claims, not proof."
    times = [float(r["created_at"]) for r in counted]
    return {"indicator": {"type": kind, "value": value}, "valid": True, "status": status,
            "report_count": len(counted), "independent_reporters": len(reporters), "platforms": platforms,
            "categories": categories, "first_reported_at": iso(min(times)) if times else None,
            "last_reported_at": iso(max(times)) if times else None, "explanation": why}


def _rank(status: str) -> int:
    return STATUS_ORDER.index(status)


def _refresh(kind: str, value: str) -> dict:
    """Recompute, update the feed entry, and raise network_match alerts on escalation."""
    s = store()
    st = indicator_status(kind, value)
    prev = s.get(_ikey(kind, value), "STATE")
    prev_status = prev["status"] if prev else "no_known_reports"
    t = now()
    s.put({"pk": _ikey(kind, value), "sk": "STATE", "status": st["status"], "updated_at": t})
    was_distributed = bool(s.get("FEED", f"{kind}#{value}"))
    if st["status"] in DISTRIBUTED or was_distributed:
        s.put({"pk": "FEED", "sk": f"{kind}#{value}", "type": kind, "value": value, "status": st["status"],
               "report_count": st["report_count"], "updated_at": t})
    if _rank(st["status"]) >= _rank("suspicious") and _rank(st["status"]) > _rank(prev_status):
        watchers = {r["account_id"] for r in s.query(_ikey(kind, value), "RPT#") if not r.get("withdrawn")}
        watchers |= {e["account_id"] for e in s.query(_ikey(kind, value), "ENC#")}
        for account_id in watchers:
            if not s.get(f"ACC#{account_id}", "META"):
                continue  # deleted account: never write new rows under it
            _add_alert(account_id, {"kind": "network_match", "platform": None, "device_id": None,
                                    "indicator": {"type": kind, "value": value}, "risk_level": None,
                                    "title": f"Now {st['status'].replace('_', ' ')} on the network: {value}"})
    return st


def _sync_feed_for_verified() -> None:
    s = store()
    for kind, value in verified_set():
        if not s.get("FEED", f"{kind}#{value}"):
            s.put({"pk": "FEED", "sk": f"{kind}#{value}", "type": kind, "value": value,
                   "status": "verified_malicious", "report_count": 0, "updated_at": now()})


def _derived(kind: str, value: str) -> list[tuple[str, str]]:
    """A URL report also counts against its domain, unless the domain is a shared/official host."""
    out = [(kind, value)]
    if kind == "url":
        dom = rules.domain_of(value)
        if dom and not rules.official_host(dom) and dom not in rules.SHORTENERS:
            out.append(("domain", dom))
    return out


# ── idempotency ───────────────────────────────────────────────────────────────

def _idem_begin(p: Principal, headers: dict, kind: str) -> tuple[str | None, dict | None]:
    key = headers.get("idempotency-key")
    if key is None:
        return None, None
    if not isinstance(key, str) or not re.fullmatch(r"[A-Za-z0-9_\-:.]{8,128}", key):
        raise NetError(400, "Idempotency-Key must be 8-128 characters of letters, digits, - _ : .")
    s = store()
    sk = f"IDEM#{kind}#{key}"
    if s.put({"pk": f"ACC#{p.account_id}", "sk": sk, "state": "pending", "created_at": now(),
              "ttl": int(now()) + 2 * 86400}, if_absent=True):
        return sk, None
    existing = s.get(f"ACC#{p.account_id}", sk)
    if not existing or existing.get("state") != "done":
        raise NetError(409, "a request with this Idempotency-Key is still in progress")
    return sk, existing


def _idem_finish(p: Principal, sk: str | None, ref: str) -> None:
    if sk:
        store().put({"pk": f"ACC#{p.account_id}", "sk": sk, "state": "done", "ref": ref, "created_at": now(),
                     "ttl": int(now()) + 2 * 86400})


def _idem_abort(p: Principal, sk: str | None) -> None:
    if sk:
        store().delete(f"ACC#{p.account_id}", sk)


# ── reports ───────────────────────────────────────────────────────────────────

def _report_view(r: dict) -> dict:
    return {"report_id": r["report_id"], "indicator": r["indicator"], "category": r["category"],
            "source_platform": r["source_platform"], "note": r.get("note"), "incident_id": r.get("incident_id"),
            "related": r.get("related", []), "shared": r.get("shared", True), "created_at": iso(r["created_at"])}


def _link(a: tuple[str, str], b: tuple[str, str], relation: str, ref: str) -> None:
    if a == b:
        return
    s = store()
    for x, y in ((a, b), (b, a)):
        sk = f"LINK#{relation}#{y[0]}#{y[1]}"
        item = s.get(_ikey(*x), sk) or {"pk": _ikey(*x), "sk": sk, "type": y[0], "value": y[1],
                                         "relation": relation, "refs": []}
        if ref not in item["refs"]:
            item["refs"] = (item["refs"] + [ref])[-200:]
        s.put(item)


def _unlink_ref(kind: str, value: str, ref: str) -> None:
    s = store()
    for item in s.query(_ikey(kind, value), "LINK#"):
        if ref in item["refs"]:
            item["refs"] = [r for r in item["refs"] if r != ref]
            if item["refs"]:
                s.put(item)
            else:
                s.delete(item["pk"], item["sk"])
            other = s.get(_ikey(item["type"], item["value"]), f"LINK#{item['relation']}#{kind}#{value}")
            if other and ref in other["refs"]:
                other["refs"] = [r for r in other["refs"] if r != ref]
                if other["refs"]:
                    s.put(other)
                else:
                    s.delete(other["pk"], other["sk"])


def create_report(p: Principal, body: dict, headers: dict) -> tuple[int, dict]:
    kind, value = _indicator(body.get("indicator"))
    category = body.get("category")
    if category not in CATEGORIES:
        raise NetError(400, "category is not supported")
    platform = _platform(body.get("source_platform"), "source_platform")
    note = _str(body, "note", 500)
    incident_id = _str(body, "incident_id", 40)
    if incident_id and not store().get(f"ACC#{p.account_id}", f"INC#{incident_id}"):
        raise NetError(404, "incident not found")
    related_raw = body.get("related") or []
    if not isinstance(related_raw, list) or len(related_raw) > 10:
        raise NetError(400, "related must be a list of at most 10 indicators")
    related = []
    for r in related_raw:
        rk, rv = _indicator(r)
        if (rk, rv) != (kind, value) and {"type": rk, "value": rv} not in related:
            related.append({"type": rk, "value": rv})
    s = store()
    sk, done = _idem_begin(p, headers, "report")
    if done:
        rep = s.get(f"ACC#{p.account_id}", f"RPT#{done['ref']}")
        if rep:
            return 200, {**_report_view(rep), "report_id": rep["report_id"],
                         "indicator_status": indicator_status(kind, value), "duplicate": True}
    try:
        t = now()
        dup_key = f"DUP#{kind}#{value}"
        dup = s.get(f"ACC#{p.account_id}", dup_key)
        if dup and float(dup["created_at"]) > t - DUPLICATE_WINDOW and \
                s.get(f"ACC#{p.account_id}", f"RPT#{dup['report_id']}"):
            rep = s.get(f"ACC#{p.account_id}", f"RPT#{dup['report_id']}")
            _idem_finish(p, sk, rep["report_id"])
            return 200, {**_report_view(rep), "indicator_status": indicator_status(kind, value), "duplicate": True}
        _limit("report", p.account_id)
        report_id = _new_id("rep")
        shared = bool(_privacy(p.account)["share_reports"])
        rep = {"pk": f"ACC#{p.account_id}", "sk": f"RPT#{report_id}", "type": "report", "report_id": report_id,
               "indicator": {"type": kind, "value": value}, "category": category, "source_platform": platform,
               "device_id": p.device_id, "note": note, "incident_id": incident_id, "related": related,
               "shared": shared, "created_at": t}
        s.put(rep)
        s.put({"pk": f"ACC#{p.account_id}", "sk": dup_key, "report_id": report_id, "created_at": t,
               "ttl": int(t + DUPLICATE_WINDOW) + 3600})
        targets = _derived(kind, value)
        if shared:
            for k, v in targets:
                s.put({"pk": _ikey(k, v), "sk": f"RPT#{report_id}", "report_id": report_id,
                       "account_id": p.account_id, "category": category, "platform": platform, "created_at": t})
            for r in related:
                _link((kind, value), (r["type"], r["value"]), "same_report", report_id)
        for k, v in targets:
            _refresh(k, v)
        _add_alert(p.account_id, {"kind": "report_submitted", "platform": platform, "device_id": p.device_id,
                                  "indicator": {"type": kind, "value": value}, "risk_level": None,
                                  "title": f"Reported {value} as {category.replace('_', ' ')}"})
        _idem_finish(p, sk, report_id)
    except Exception:
        _idem_abort(p, sk)
        raise
    return 201, {**_report_view(rep), "indicator_status": indicator_status(kind, value), "duplicate": False}


def list_reports(p: Principal, query: dict) -> tuple[int, dict]:
    reps = sorted(store().query(f"ACC#{p.account_id}", "RPT#"), key=lambda r: -float(r["created_at"]))
    chunk, nxt = _page([_report_view(r) for r in reps], query)
    return 200, {"reports": chunk, "next_cursor": nxt}


def _withdraw(account_id: str, rep: dict) -> None:
    s = store()
    kind, value = rep["indicator"]["type"], rep["indicator"]["value"]
    for k, v in _derived(kind, value):
        s.delete(_ikey(k, v), f"RPT#{rep['report_id']}")
    if rep.get("related"):
        _unlink_ref(kind, value, rep["report_id"])
    s.delete(f"ACC#{account_id}", f"RPT#{rep['report_id']}")
    dup = s.get(f"ACC#{account_id}", f"DUP#{kind}#{value}")
    if dup and dup.get("report_id") == rep["report_id"]:
        s.delete(f"ACC#{account_id}", f"DUP#{kind}#{value}")
    for k, v in _derived(kind, value):
        _refresh(k, v)


def delete_report(p: Principal, report_id: str) -> tuple[int, None]:
    rep = store().get(f"ACC#{p.account_id}", f"RPT#{report_id}")
    if not rep:
        raise NetError(404, "report not found")
    _withdraw(p.account_id, rep)
    return 204, None


def lookup(query: dict) -> tuple[int, dict]:
    kind = _q(query, "type")
    if kind not in INDICATOR_TYPES:
        raise NetError(400, "type must be one of " + ", ".join(sorted(INDICATOR_TYPES)))
    value = _q(query, "value")
    return 200, indicator_status(kind, rules.normalize(kind, value))


def feed(p: Principal, query: dict) -> tuple[int, dict]:
    _sync_feed_for_verified()
    since_raw = _q(query, "since")
    since = None
    if since_raw:
        since = parse_iso(since_raw)
        if since is None:
            raise NetError(400, "since must be a cursor returned by a previous feed call")
    t = now()
    entries = []
    for e in store().query("FEED"):
        if since is None and e["status"] not in DISTRIBUTED:
            continue  # a first sync only needs what is currently distributed
        if since is not None and float(e["updated_at"]) <= since:
            continue
        entries.append({"type": e["type"], "value": e["value"], "status": e["status"],
                        "report_count": e.get("report_count", 0), "updated_at": iso(e["updated_at"]),
                        "remove": e["status"] not in DISTRIBUTED})
    # Millisecond cursor at generation time; the next call returns entries updated after it.
    cursor = datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{int(t * 1000) % 1000:03d}Z"
    return 200, {"generated_at": iso(t), "cursor": cursor, "indicators": entries}


def _owns_ref(p: "Principal", ref: str) -> bool:
    s = store()
    return bool(s.get(f"ACC#{p.account_id}", f"RPT#{ref}") or s.get(f"ACC#{p.account_id}", f"INC#{ref}"))


def chains(p: "Principal", query: dict) -> tuple[int, dict]:
    kind = _q(query, "type")
    if kind not in INDICATOR_TYPES:
        raise NetError(400, "type is not supported")
    value = rules.normalize(kind, _q(query, "value"))
    if not value:
        raise NetError(400, f"value is not a valid {kind}")
    links = []
    for item in store().query(_ikey(kind, value), "LINK#"):
        st = indicator_status(item["type"], item["value"])
        # Privacy: a link drawn from someone else's private incident or report is only shown when
        # the linked indicator is itself distributable (suspicious or above). Own links always show.
        if _rank(st["status"]) < _rank("suspicious") and not any(_owns_ref(p, r) for r in item["refs"]):
            continue
        links.append({"type": item["type"], "value": item["value"], "status": st["status"],
                      "relation": item["relation"], "evidence_count": len(item["refs"])})
    links.sort(key=lambda x: (-_rank(x["status"]), x["type"], x["value"]))
    return 200, {"indicator": indicator_status(kind, value), "links": links,
                 "note": "Only exact matches are linked: indicators reported together or kept in the same incident."}


# ── alerts ────────────────────────────────────────────────────────────────────

def _add_alert(account_id: str, data: dict) -> dict:
    t = now()
    alert_id = _new_id("alr")
    item = {"pk": f"ACC#{account_id}", "sk": f"ALR#{int(t * 1000):015d}#{alert_id}", "alert_id": alert_id,
            "created_at": t, **data}
    store().put(item)
    return item


def _alert_view(a: dict) -> dict:
    return {"alert_id": a["alert_id"], "kind": a["kind"], "platform": a.get("platform"),
            "device_id": a.get("device_id"), "indicator": a.get("indicator"), "risk_level": a.get("risk_level"),
            "title": a.get("title"), "created_at": iso(a["created_at"])}


def post_alert(p: Principal, body: dict) -> tuple[int, dict]:
    _limit("write", p.account_id)
    kind = body.get("kind")
    if kind not in ALERT_KINDS - {"network_match"}:
        raise NetError(400, "kind must be warning_shown, report_submitted or incident_created")
    platform = _platform(body.get("platform"))
    title = _str(body, "title", 200, required=True)
    risk = body.get("risk_level")
    if risk is not None and risk not in RISK_LEVELS:
        raise NetError(400, "risk_level is not supported")
    indicator = None
    if body.get("indicator") is not None:
        k, v = _indicator(body["indicator"])
        indicator = {"type": k, "value": v}
    if not _privacy(p.account)["log_encounters"]:
        raise NetError(403, "encounter logging is turned off in privacy settings", "logging_disabled")
    item = _add_alert(p.account_id, {"kind": kind, "platform": platform, "device_id": p.device_id,
                                     "indicator": indicator, "risk_level": risk, "title": title})
    if indicator:
        for k, v in _derived(indicator["type"], indicator["value"]):
            ttl = int(now() + REPORT_WINDOW)
            store().put({"pk": _ikey(k, v), "sk": f"ENC#{p.account_id}", "account_id": p.account_id,
                         "created_at": now(), "ttl": ttl})
            # Account-side pointer so that deleting the account also deletes this encounter.
            store().put({"pk": f"ACC#{p.account_id}", "sk": f"ENCREF#{k}#{v}", "type": k, "value": v, "ttl": ttl})
    return 201, _alert_view(item)


def list_alerts(p: Principal, query: dict) -> tuple[int, dict]:
    since_raw = _q(query, "since")
    since = parse_iso(since_raw) if since_raw else None
    if since_raw and since is None:
        raise NetError(400, "since must be an ISO 8601 timestamp")
    items = [a for a in store().query(f"ACC#{p.account_id}", "ALR#")
             if since is None or float(a["created_at"]) > since]
    items.sort(key=lambda a: a["sk"], reverse=True)
    chunk, nxt = _page([_alert_view(a) for a in items], query)
    return 200, {"alerts": chunk, "next_cursor": nxt}


# ── incidents and evidence ────────────────────────────────────────────────────

def _incident(p: Principal, incident_id: str) -> dict:
    if not re.fullmatch(r"inc_[0-9a-f]{16}", incident_id or ""):
        raise NetError(404, "incident not found")
    item = store().get(f"ACC#{p.account_id}", f"INC#{incident_id}")
    if not item:
        raise NetError(404, "incident not found")
    return item


def _retention_cutoff(account: dict) -> float:
    return now() - _privacy(account)["evidence_retention_days"] * 86400


def _evidence_items(p: Principal, incident_id: str) -> list[dict]:
    s = store()
    out = []
    cutoff = _retention_cutoff(p.account)
    for e in s.query(f"ACC#{p.account_id}", f"EVD#{incident_id}#"):
        if float(e["received_at"]) < cutoff:  # retention expired: delete lazily
            _delete_evidence_item(e)
            continue
        out.append(e)
    out.sort(key=lambda e: e["received_at"])
    return out


def _evidence_view(e: dict) -> dict:
    return {"evidence_id": e["evidence_id"], "incident_id": e["incident_id"], "kind": e["kind"],
            "origin": e["origin"], "sha256": e["sha256"], "size_bytes": e["size_bytes"],
            "mime_type": e.get("mime_type"), "captured_at": iso(e.get("captured_at")),
            "received_at": iso(e["received_at"]), "source_platform": e["source_platform"],
            "device_id": e.get("device_id")}


def _incident_view(p: Principal, inc: dict, with_evidence: bool = False) -> dict:
    ev = _evidence_items(p, inc["incident_id"])
    out = {"incident_id": inc["incident_id"], "title": inc["title"], "description": inc.get("description"),
           "status": inc["status"], "source_platform": inc["source_platform"],
           "created_at": iso(inc["created_at"]), "updated_at": iso(inc["updated_at"]),
           "occurred_at": iso(inc.get("occurred_at")),
           "indicators": [indicator_status(i["type"], i["value"]) for i in inc.get("indicators", [])],
           "recovery_case_id": inc.get("recovery_case_id"), "evidence_count": len(ev),
           "history": [{"at": iso(h["at"]), "event": h["event"], "detail": h.get("detail"),
                        "platform": h.get("platform")} for h in inc.get("history", [])]}
    if with_evidence:
        out["evidence"] = [_evidence_view(e) for e in ev]
    return out


def _indicator_list(raw: Any) -> list[dict]:
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > 20:
        raise NetError(400, "indicators must be a list of at most 20 indicators")
    out: list[dict] = []
    for r in raw:
        k, v = _indicator(r)
        if {"type": k, "value": v} not in out:
            out.append({"type": k, "value": v})
    return out


def _link_incident(incident_id: str, indicators: list[dict]) -> None:
    for i, a in enumerate(indicators):
        for b in indicators[i + 1:]:
            _link((a["type"], a["value"]), (b["type"], b["value"]), "same_incident", incident_id)


def _unlink_incident(incident_id: str, indicators: list[dict]) -> None:
    for a in indicators:
        _unlink_ref(a["type"], a["value"], incident_id)


def create_incident(p: Principal, body: dict, headers: dict) -> tuple[int, dict]:
    _limit("write", p.account_id)
    title = _str(body, "title", 200, required=True)
    description = _str(body, "description", 5000)
    platform = _platform(body.get("source_platform"), "source_platform")
    occurred = body.get("occurred_at")
    occurred_ts = None
    if occurred is not None:
        occurred_ts = parse_iso(occurred)
        if occurred_ts is None:
            raise NetError(400, "occurred_at must be an ISO 8601 timestamp")
    indicators = _indicator_list(body.get("indicators"))
    s = store()
    sk, done = _idem_begin(p, headers, "incident")
    if done:
        inc = s.get(f"ACC#{p.account_id}", f"INC#{done['ref']}")
        if inc:
            return 200, _incident_view(p, inc)
    try:
        t = now()
        incident_id = _new_id("inc")
        inc = {"pk": f"ACC#{p.account_id}", "sk": f"INC#{incident_id}", "type": "incident",
               "incident_id": incident_id, "title": title, "description": description, "status": "open",
               "source_platform": platform, "created_at": t, "updated_at": t, "occurred_at": occurred_ts,
               "indicators": indicators, "recovery_case_id": None,
               "history": [{"at": t, "event": "created", "platform": platform, "detail": None}]}
        s.put(inc)
        if _privacy(p.account)["share_reports"]:
            _link_incident(incident_id, indicators)
        _add_alert(p.account_id, {"kind": "incident_created", "platform": platform, "device_id": p.device_id,
                                  "indicator": indicators[0] if indicators else None, "risk_level": None,
                                  "title": f"Incident opened: {title}"})
        _idem_finish(p, sk, incident_id)
    except Exception:
        _idem_abort(p, sk)
        raise
    return 201, _incident_view(p, inc)


def list_incidents(p: Principal, query: dict) -> tuple[int, dict]:
    items = sorted(store().query(f"ACC#{p.account_id}", "INC#"), key=lambda i: -float(i["updated_at"]))
    chunk, nxt = _page(items, query)
    return 200, {"incidents": [_incident_view(p, i) for i in chunk], "next_cursor": nxt}


def patch_incident(p: Principal, incident_id: str, body: dict) -> tuple[int, dict]:
    _limit("write", p.account_id)
    inc = _incident(p, incident_id)
    t = now()
    changed = False
    platform = body.get("platform") if body.get("platform") in PLATFORMS else None
    if "status" in body:
        if body["status"] not in INCIDENT_STATUSES:
            raise NetError(400, "status is not supported")
        if body["status"] != inc["status"]:
            inc["history"].append({"at": t, "event": "status", "detail": f"{inc['status']} → {body['status']}",
                                   "platform": platform})
            inc["status"] = body["status"]
            changed = True
    for field, n in (("title", 200), ("description", 5000)):
        if field in body:
            v = _str(body, field, n, required=field == "title")
            inc[field] = v
            changed = True
    if "recovery_case_id" in body:
        v = body["recovery_case_id"]
        if v is not None and (not isinstance(v, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", v)):
            raise NetError(400, "recovery_case_id is not a valid case id")
        inc["recovery_case_id"] = v
        inc["history"].append({"at": t, "event": "recovery_linked" if v else "recovery_unlinked",
                               "detail": v, "platform": platform})
        changed = True
    if "indicators" in body:
        new = _indicator_list(body["indicators"])
        _unlink_incident(incident_id, inc.get("indicators", []))
        inc["indicators"] = new
        if _privacy(p.account)["share_reports"]:
            _link_incident(incident_id, new)
        changed = True
    if changed:
        inc["updated_at"] = t
        store().put(inc)
    return 200, _incident_view(p, inc)


def _delete_evidence_item(e: dict) -> None:
    s = store()
    if e.get("blob_key"):
        s.delete_blob(e["blob_key"])
    s.delete(e["pk"], e["sk"])


def delete_incident(p: Principal, incident_id: str) -> tuple[int, None]:
    inc = _incident(p, incident_id)
    for e in store().query(f"ACC#{p.account_id}", f"EVD#{incident_id}#"):
        _delete_evidence_item(e)
    _unlink_incident(incident_id, inc.get("indicators", []))
    store().delete(f"ACC#{p.account_id}", f"INC#{incident_id}")
    return 204, None


def add_evidence(p: Principal, incident_id: str, body: dict, headers: dict) -> tuple[int, dict]:
    _limit("write", p.account_id)
    inc = _incident(p, incident_id)
    kind = body.get("kind")
    if kind not in EVIDENCE_KINDS:
        raise NetError(400, "kind is not supported")
    origin = body.get("origin", "original")
    if origin not in EVIDENCE_ORIGINS:
        raise NetError(400, "origin must be original or generated")
    platform = _platform(body.get("source_platform"), "source_platform")
    captured = body.get("captured_at")
    captured_ts = None
    if captured is not None:
        captured_ts = parse_iso(captured)
        if captured_ts is None:
            raise NetError(400, "captured_at must be an ISO 8601 timestamp")
    content, b64 = body.get("content"), body.get("content_base64")
    if (content is None) == (b64 is None):
        raise NetError(400, "send exactly one of content or content_base64")
    mime = None
    if content is not None:
        if not isinstance(content, str) or not content.strip():
            raise NetError(400, "content must be non-empty text")
        if len(content) > MAX_EVIDENCE_TEXT:
            raise NetError(413, f"text evidence is limited to {MAX_EVIDENCE_TEXT} characters")
        if kind == "screenshot":
            raise NetError(400, "screenshots must be sent as content_base64")
        data = content.encode()
        mime = "text/plain; charset=utf-8"
    else:
        if kind != "screenshot":
            raise NetError(400, "only screenshot evidence can be a file")
        if not isinstance(b64, str) or len(b64) > (MAX_EVIDENCE_BYTES * 4) // 3 + 8:
            raise NetError(413, "files are limited to 2 MiB")
        try:
            data = base64.b64decode(b64, validate=True)
        except (binascii.Error, ValueError):
            raise NetError(400, "content_base64 is not valid base64") from None
        if len(data) > MAX_EVIDENCE_BYTES:
            raise NetError(413, "files are limited to 2 MiB")
        mime = body.get("mime_type")
        magic = IMAGE_MAGIC.get(mime or "")
        if not magic:
            raise NetError(415, "mime_type must be image/png, image/jpeg or image/webp")
        if not data.startswith(magic) or (mime == "image/webp" and data[8:12] != b"WEBP"):
            raise NetError(415, "file content does not match its declared image type")
    s = store()
    sk, done = _idem_begin(p, headers, f"evidence#{incident_id}")
    if done:
        e = s.get(f"ACC#{p.account_id}", f"EVD#{incident_id}#{done['ref']}")
        if e:
            return 200, _evidence_view(e)
    try:
        evidence_id = _new_id("evd")
        t = now()
        item = {"pk": f"ACC#{p.account_id}", "sk": f"EVD#{incident_id}#{evidence_id}", "type": "evidence",
                "evidence_id": evidence_id, "incident_id": incident_id, "kind": kind, "origin": origin,
                "sha256": hashlib.sha256(data).hexdigest(), "size_bytes": len(data), "mime_type": mime,
                "captured_at": captured_ts, "received_at": t, "source_platform": platform,
                "device_id": p.device_id,
                "ttl": int(t + _privacy(p.account)["evidence_retention_days"] * 86400)}
        if content is not None:
            item["content"] = content
        else:
            item["blob_key"] = f"network/{p.account_id}/{incident_id}/{evidence_id}"
            s.put_blob(item["blob_key"], data)
        s.put(item)
        inc["history"].append({"at": t, "event": "evidence_added", "detail": f"{kind} ({origin})",
                               "platform": platform})
        inc["updated_at"] = t
        s.put(inc)
        _idem_finish(p, sk, evidence_id)
    except Exception:
        _idem_abort(p, sk)
        raise
    return 201, _evidence_view(item)


def _evidence_with_content(e: dict) -> dict:
    out = _evidence_view(e)
    if "content" in e:
        out["content"] = e["content"]
    else:
        data = store().get_blob(e["blob_key"])
        out["content_base64"] = base64.b64encode(data).decode() if data is not None else None
    return out


def get_evidence(p: Principal, incident_id: str, evidence_id: str) -> tuple[int, dict]:
    _incident(p, incident_id)
    for e in _evidence_items(p, incident_id):
        if e["evidence_id"] == evidence_id:
            return 200, _evidence_with_content(e)
    raise NetError(404, "evidence not found")


def delete_evidence(p: Principal, incident_id: str, evidence_id: str) -> tuple[int, None]:
    inc = _incident(p, incident_id)
    item = store().get(f"ACC#{p.account_id}", f"EVD#{incident_id}#{evidence_id}")
    if not item:
        raise NetError(404, "evidence not found")
    _delete_evidence_item(item)
    t = now()
    inc["history"].append({"at": t, "event": "evidence_deleted", "detail": item["kind"], "platform": None})
    inc["updated_at"] = t
    store().put(inc)
    return 204, None


def capsule(p: Principal, incident_id: str) -> tuple[int, dict]:
    inc = _incident(p, incident_id)
    view = _incident_view(p, inc)
    evidence = [_evidence_with_content(e) for e in _evidence_items(p, incident_id)]
    timeline = []
    if inc.get("occurred_at"):
        timeline.append({"at": iso(inc["occurred_at"]), "event": "incident_occurred (as stated by user)"})
    for e in evidence:
        if e["captured_at"]:
            timeline.append({"at": e["captured_at"], "event": f"{e['kind']} captured", "evidence_id": e["evidence_id"]})
    timeline += [{"at": h["at"], "event": h["event"], "detail": h.get("detail")} for h in view["history"]]
    timeline.sort(key=lambda x: x["at"] or "")
    return 200, {"capsule_version": 1, "exported_at": iso(now()), "incident": view, "evidence": evidence,
                 "timeline": timeline, "statement": CAPSULE_STATEMENT, "statement_hi": CAPSULE_STATEMENT_HI,
                 "hash_algorithm": "SHA-256 over the exact bytes received (UTF-8 for text)"}


# ── privacy and data rights ───────────────────────────────────────────────────

def put_privacy(p: Principal, body: dict) -> tuple[int, dict]:
    current = _privacy(p.account)
    for key in ("share_reports", "log_encounters"):
        if key in body:
            if not isinstance(body[key], bool):
                raise NetError(400, f"{key} must be true or false")
            current[key] = body[key]
    if "evidence_retention_days" in body:
        if body["evidence_retention_days"] not in RETENTION_DAYS:
            raise NetError(400, "evidence_retention_days must be 30, 90 or 365")
        current["evidence_retention_days"] = body["evidence_retention_days"]
    unknown = set(body) - {"share_reports", "log_encounters", "evidence_retention_days"}
    if unknown:
        raise NetError(400, "unknown privacy setting: " + ", ".join(sorted(unknown)))
    p.account["privacy"] = current
    store().put(p.account)
    return 200, current


def export(p: Principal) -> tuple[int, dict]:
    _, devices = list_devices(p)
    reps = sorted(store().query(f"ACC#{p.account_id}", "RPT#"), key=lambda r: r["created_at"])
    alerts = sorted(store().query(f"ACC#{p.account_id}", "ALR#"), key=lambda a: a["sk"])
    incidents = []
    for inc in sorted(store().query(f"ACC#{p.account_id}", "INC#"), key=lambda i: i["created_at"]):
        view = _incident_view(p, inc)
        view["evidence"] = [_evidence_with_content(e) for e in _evidence_items(p, inc["incident_id"])]
        incidents.append(view)
    return 200, {"exported_at": iso(now()), "account": {"account_id": p.account_id,
                 "created_at": iso(p.account["created_at"]), "privacy": _privacy(p.account)},
                 "devices": devices["devices"], "reports": [_report_view(r) for r in reps],
                 "alerts": [_alert_view(a) for a in alerts], "incidents": incidents}


def delete_account(p: Principal) -> tuple[int, None]:
    s = store()
    for rep in s.query(f"ACC#{p.account_id}", "RPT#"):
        _withdraw(p.account_id, rep)
    for inc in s.query(f"ACC#{p.account_id}", "INC#"):
        delete_incident(p, inc["incident_id"])
    for item in s.query(f"ACC#{p.account_id}"):
        if item["sk"].startswith("DEV#"):
            s.delete(f"TOK#{item['token_hash']}", "TOK")
        if item["sk"].startswith("ENCREF#"):
            s.delete(_ikey(item["type"], item["value"]), f"ENC#{p.account_id}")
        s.delete(item["pk"], item["sk"])
    return 204, None


# ── analysis endpoints ────────────────────────────────────────────────────────

def _with_status(indicators: list[dict]) -> list[dict]:
    out = []
    for i in indicators:
        st = indicator_status(i["type"], i["value"])
        out.append({"type": i["type"], "value": i["value"], "status": st["status"],
                    "report_count": st["report_count"]})
    return out


def analyze_url(body: dict, ip: str) -> tuple[int, dict]:
    _limit("analyze", ip)
    url = _str(body, "url", 2048, required=True)
    r = rules.analyze_url(url)
    if r is None:
        raise NetError(400, "url must be an http or https address")
    weights, signals, critical, indicators = r
    return 200, rules.assemble(weights, signals, critical, _with_status(indicators))


def analyze_message(body: dict, ip: str) -> tuple[int, dict]:
    _limit("analyze", ip)
    text = _str(body, "text", rules.MAX_TEXT, required=True)
    weights, signals, critical, indicators = rules.analyze_message(text)
    return 200, rules.assemble(weights, signals, critical, _with_status(indicators))


# ── router ────────────────────────────────────────────────────────────────────

def _client_ip(headers: dict) -> str:
    return str(headers.get("_wapas_source_ip") or "local")


def _route(method: str, path: str, body: dict, headers: dict, query: dict) -> tuple[int, Any]:
    parts = [x for x in path.split("/") if x][1:]  # drop "v1"
    ip = _client_ip(headers)
    if not parts:
        raise NetError(404, "not found")
    head = parts[0]
    if head == "accounts" and parts == ["accounts"] and method == "POST":
        return create_account(body, ip)
    if head == "devices" and parts == ["devices", "pair"] and method == "POST":
        return pair(body, ip)
    if head == "analyze" and len(parts) == 2 and method == "POST":
        if parts[1] == "url":
            return analyze_url(body, ip)
        if parts[1] == "message":
            return analyze_message(body, ip)
    if parts == ["indicators", "lookup"] and method == "GET":
        _authenticate(headers, required=False)
        return lookup(query)
    p = _authenticate(headers)
    assert p is not None
    if parts == ["me"] and method == "GET":
        return me(p)
    if head == "devices":
        if parts == ["devices"] and method == "GET":
            return list_devices(p)
        if parts == ["devices", "pair-codes"] and method == "POST":
            return create_pair_code(p)
        if len(parts) == 2 and method == "DELETE":
            return revoke_device(p, parts[1])
    if head == "reports":
        if parts == ["reports"] and method == "POST":
            return create_report(p, body, headers)
        if parts == ["reports"] and method == "GET":
            return list_reports(p, query)
        if len(parts) == 2 and method == "DELETE":
            return delete_report(p, parts[1])
    if head == "intel":
        if parts == ["intel", "feed"] and method == "GET":
            return feed(p, query)
        if parts == ["intel", "chains"] and method == "GET":
            return chains(p, query)
    if head == "alerts" and parts == ["alerts"]:
        if method == "POST":
            return post_alert(p, body)
        if method == "GET":
            return list_alerts(p, query)
    if head == "incidents":
        if parts == ["incidents"]:
            if method == "POST":
                return create_incident(p, body, headers)
            if method == "GET":
                return list_incidents(p, query)
        if len(parts) == 2:
            if method == "GET":
                return 200, _incident_view(p, _incident(p, parts[1]), with_evidence=True)
            if method == "PATCH":
                return patch_incident(p, parts[1], body)
            if method == "DELETE":
                return delete_incident(p, parts[1])
        if len(parts) == 3 and parts[2] == "evidence" and method == "POST":
            return add_evidence(p, parts[1], body, headers)
        if len(parts) == 3 and parts[2] == "capsule" and method == "GET":
            return capsule(p, parts[1])
        if len(parts) == 4 and parts[2] == "evidence":
            if method == "GET":
                return get_evidence(p, parts[1], parts[3])
            if method == "DELETE":
                return delete_evidence(p, parts[1], parts[3])
    if parts == ["privacy"]:
        if method == "GET":
            return 200, _privacy(p.account)
        if method == "PUT":
            return put_privacy(p, body)
    if parts == ["export"] and method == "GET":
        return export(p)
    if parts == ["account"] and method == "DELETE":
        return delete_account(p)
    raise NetError(404, "not found")


def handle(method: str, path: str, body: Any, headers: dict, query: dict | None) -> tuple[int, Any]:
    """Entry point from app.route(). Never raises: errors become {"error": {code, message}}."""
    try:
        if not isinstance(body, dict):
            raise NetError(400, "body must be a JSON object")
        is_evidence = path.rstrip("/").endswith("/evidence") and method == "POST"
        if not is_evidence and len(json.dumps(body, ensure_ascii=False).encode()) > MAX_BODY:
            raise NetError(413, "request body is too large")
        return _route(method, path.rstrip("/"), body, {k.lower(): v for k, v in headers.items()}, query or {})
    except NetError as exc:
        return exc.status, {"error": {"code": exc.code, "message": exc.message}}
    except Exception as exc:  # never leak internals
        print(json.dumps({"level": "error", "where": "network", "type": type(exc).__name__}))
        return 500, {"error": {"code": "internal", "message": "internal error"}}
