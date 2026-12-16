"""Cross-product demo flow through the real W.A.P.A.S. backend over HTTP.

Each step uses the device token of the product that performs it (android, extension, web),
so it exercises the same /v1 calls the three clients make. It does not drive their UIs:
those are covered by apps/android (JVM API tests), apps/extension (Playwright e2e) and
wapas/tests/network_journey.py. Data is CONTROLLED DEMONSTRATION data from
packages/contracts/network.json and lives only in this test server's memory.

Usage: python3 tests/integration/demo_flow.py   (starts its own server on a free port)
       python3 tests/integration/demo_flow.py --base https://<stage-url>   (a deployed stack)
Against a deployed stack every account the run creates is deleted again at the end, also after a
failure; deletion withdraws their reports, so the demo domain leaves the shared feed.
"""
from __future__ import annotations

import argparse
import json
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "wapas"
DEMO = json.loads((ROOT / "packages/contracts/network.json").read_text())["demo"]
checks: list[tuple[str, bool]] = []
created_tokens: list[str] = []  # one per account this run created, for clean-up
created_cases: list[tuple[str, str]] = []  # (case_id, case_token) recovery cases, for clean-up


def check(name: str, ok: bool) -> None:
    checks.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name)


def call(base: str, method: str, path: str, body=None, token: str | None = None, idem: bool = False):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method)
    req.add_header("content-type", "application/json")
    if token:
        req.add_header("authorization", f"Bearer {token}")
    if idem:
        req.add_header("idempotency-key", str(uuid.uuid4()))
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            raw = r.read()
            out = json.loads(raw) if raw else None
            if method == "POST" and path == "/v1/accounts" and r.status == 201:
                created_tokens.append(out["device_token"])
            return r.status, out
    except urllib.error.HTTPError as e:
        raw = e.read()
        return e.code, (json.loads(raw) if raw else None)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", help="run against this deployed stack instead of a local server")
    args = ap.parse_args()
    srv = None
    if args.base:
        base = args.base.rstrip("/")
    else:
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        base = f"http://127.0.0.1:{port}"
        srv = subprocess.Popen([sys.executable, "scripts/dev_server.py", str(port)], cwd=APP,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(base + "/health", timeout=1)
                break
            except Exception:
                time.sleep(0.2)
        # Victim's account: web creates it, Android and extension pair with codes.
        st, web = call(base, "POST", "/v1/accounts", {"device": {"platform": "web", "label": "Laptop"}})
        check("web account created", st == 201)
        tok_web = web["device_token"]
        devices = {}
        for plat in ("android", "extension"):
            _, code = call(base, "POST", "/v1/devices/pair-codes", token=tok_web)
            st, dev = call(base, "POST", "/v1/devices/pair", {"code": code["code"], "device": {"platform": plat, "label": plat}})
            check(f"{plat} paired to same account", st == 201 and dev["account_id"] == web["account_id"])
            devices[plat] = dev["device_token"]
        # 1-2. Android analyses the controlled SMS.
        st, a = call(base, "POST", "/v1/analyze/message", {"text": DEMO["sms"]})
        check("android analysis returns high risk with signals", st == 200 and a["risk"]["level"] == "high" and len(a["signals"]) >= 2)
        check("analysis labelled deterministic", a["engine"] == "deterministic-rules")
        check("OTP-like digits not echoed", "9123" not in json.dumps(a["signals"]))
        urls = [i["value"] for i in a["indicators"] if i["type"] == "url"]
        check("phishing URL extracted without query string", DEMO["phish_url"] in urls)
        # 3-4. Android reports; one report = unverified only, not distributed.
        st, r = call(base, "POST", "/v1/reports", {"indicator": {"type": "url", "value": DEMO["phish_url"]},
                     "category": "phishing", "source_platform": "android"}, token=devices["android"], idem=True)
        check("android report stored as unverified_report", st == 201 and r["indicator_status"]["status"] == "unverified_report")
        _, f = call(base, "GET", "/v1/intel/feed", token=devices["extension"])
        check("single report not distributed in feed", all(i["value"] != DEMO["phish_domain"] for i in f["indicators"]))
        # Two independent accounts corroborate (other users of the network).
        for i in range(2):
            _, other = call(base, "POST", "/v1/accounts", {"device": {"platform": "android", "label": f"other{i}"}})
            call(base, "POST", "/v1/reports", {"indicator": {"type": "url", "value": DEMO["phish_url"]},
                 "category": "phishing", "source_platform": "android"}, token=other["device_token"], idem=True)
        _, look = call(base, "GET", f"/v1/indicators/lookup?type=domain&value={DEMO['phish_domain']}")
        check("3 independent accounts -> high_risk", look["status"] == "high_risk" and look["independent_reporters"] == 3)
        # 5-6. Extension syncs feed and sees the indicator.
        _, f = call(base, "GET", "/v1/intel/feed", token=devices["extension"])
        hit = [i for i in f["indicators"] if i["value"] == DEMO["phish_domain"]]
        check("extension feed contains domain as high_risk", bool(hit) and hit[0]["status"] == "high_risk")
        st, _ = call(base, "POST", "/v1/alerts", {"kind": "warning_shown", "platform": "extension", "title": "Blocked " + DEMO["phish_domain"],
                     "indicator": {"type": "domain", "value": DEMO["phish_domain"]}, "risk_level": "high"}, token=devices["extension"])
        check("extension warning alert posted", st == 201)
        _, legit = call(base, "POST", "/v1/analyze/url", {"url": DEMO["legit_url"]})
        _, legit_look = call(base, "GET", "/v1/indicators/lookup?type=domain&value=example.com")
        check("legit URL not high and status is no_known_reports (not 'safe')",
              legit["risk"]["level"] != "high" and legit_look["status"] == "no_known_reports")
        # Incident from Android with evidence.
        st, inc = call(base, "POST", "/v1/incidents", {"title": "KYC SMS scam (demo)", "source_platform": "android",
                       "indicators": [{"type": "url", "value": DEMO["phish_url"]}, {"type": "upi", "value": DEMO["upi"]}]},
                       token=devices["android"], idem=True)
        check("android incident created", st == 201)
        iid = inc["incident_id"]
        st, ev = call(base, "POST", f"/v1/incidents/{iid}/evidence", {"kind": "message_text", "origin": "original",
                      "content": DEMO["sms"], "source_platform": "android"}, token=devices["android"], idem=True)
        check("evidence stored with sha256", st == 201 and len(ev["sha256"]) == 64)
        # 7-8. Web sees alerts from other devices and the synchronized incident.
        _, al = call(base, "GET", "/v1/alerts", token=tok_web)
        plats = {x["platform"] for x in al["alerts"]}
        kinds = {x["kind"] for x in al["alerts"]}
        check("web sees android + extension alerts", {"android", "extension"} <= plats)
        check("web sees network_match alert", "network_match" in kinds)
        _, incs = call(base, "GET", "/v1/incidents", token=tok_web)
        check("web lists android incident", any(x["incident_id"] == iid for x in incs["incidents"]))
        from urllib.parse import quote
        chain_path = f"/v1/intel/chains?type=url&value={quote(DEMO['phish_url'], safe='')}"
        _, ch = call(base, "GET", chain_path, token=tok_web)
        check("scam chain links URL and UPI via same_incident", any(l["value"] == DEMO["upi"] and l["relation"] == "same_incident" for l in ch["links"]))
        # Cross-user isolation.
        _, stranger = call(base, "POST", "/v1/accounts", {"device": {"platform": "web", "label": "x"}})
        _, ch2 = call(base, "GET", chain_path, token=stranger["device_token"])
        check("victim's private UPI link hidden from other accounts", all(l["value"] != DEMO["upi"] for l in ch2["links"]))
        st, _ = call(base, "GET", f"/v1/incidents/{iid}", token=stranger["device_token"])
        check("other account cannot read incident", st in (403, 404))
        # 9-10. Recovery: existing deterministic RBI engine + link case to incident.
        st, rules = call(base, "GET", "/rules/packs")
        check("regulatory rule packs available", st == 200)
        st, case = call(base, "POST", "/cases", {"facts": {}, "lang": "en"})
        check("recovery case created", st == 201)
        created_cases.append((case["case_id"], case["case_token"]))
        st, upd = call(base, "PATCH", f"/v1/incidents/{iid}", {"recovery_case_id": case["case_id"], "status": "recovery_in_progress"}, token=tok_web)
        check("incident linked to recovery case", st == 200 and upd["recovery_case_id"] == case["case_id"])
        # 11. Evidence capsule export.
        st, cap = call(base, "GET", f"/v1/incidents/{iid}/capsule", token=tok_web)
        import hashlib
        ok = st == 200 and all(hashlib.sha256(e["content"].encode()).hexdigest() == e["sha256"] for e in cap["evidence"] if "content" in e)
        check("capsule export hashes verify", ok and "not prove" in cap["statement"])
        # Revocation.
        _, devs = call(base, "GET", "/v1/devices", token=tok_web)
        ext_id = next(d["device_id"] for d in devs["devices"] if d["platform"] == "extension")
        call(base, "DELETE", f"/v1/devices/{ext_id}", token=tok_web)
        st, _ = call(base, "GET", "/v1/intel/feed", token=devices["extension"])
        check("revoked extension token rejected", st == 401)
    except Exception as err:  # noqa: BLE001 - report, then still clean up
        check(f"run completed without error ({type(err).__name__}: {err})", False)
    finally:
        removed = sum(call(base, "DELETE", "/v1/account", token=t)[0] in (204, 401) for t in created_tokens)
        print(f"clean-up: {removed}/{len(created_tokens)} accounts created by this run are gone")
        gone = sum(call(base, "DELETE", f"/cases/{cid}", token=ctok)[0] in (200, 204, 404) for cid, ctok in created_cases)
        print(f"clean-up: {gone}/{len(created_cases)} recovery cases created by this run are gone")
        if srv:
            srv.terminate()
            srv.wait(5)
    failed = [n for n, ok in checks if not ok]
    print(f"{len(checks) - len(failed)}/{len(checks)} checks passed")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
