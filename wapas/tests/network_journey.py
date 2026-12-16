"""W.A.P.A.S. Network command centre: end-to-end browser journey against the real /v1 backend.

Usage (inside wapas/, after `npm run build:engine && npm run stage:public`):
    python3 tests/network_journey.py                 # fresh in-process dev server on a free port
    python3 tests/network_journey.py --base http://127.0.0.1:8765   # an already running dev server

Needs Playwright (python) with Chromium. Uses only the controlled demonstration fixtures in
packages/contracts/network.json. Every account it creates is deleted at the end.
"""
from __future__ import annotations

import argparse
import re
import json
import struct
import sys
import threading
import time
import urllib.error
import urllib.request
import zlib
from pathlib import Path

from playwright.sync_api import Page, expect, sync_playwright


def wait_js(page: Page, expression: str, timeout: float = 30000) -> None:
    """Poll a page expression with page.evaluate. Playwright's wait_for_function evaluates its string with
    eval, which the site's Content-Security-Policy (no 'unsafe-eval') blocks on API Gateway."""
    end = time.monotonic() + timeout / 1000
    while not page.evaluate(expression):
        if time.monotonic() > end:
            raise TimeoutError(f"timed out after {timeout:.0f} ms waiting for: {expression}")
        page.wait_for_timeout(100)

ROOT = Path(__file__).resolve().parent.parent
CONTRACT = json.loads((ROOT.parent / "packages" / "contracts" / "network.json").read_text(encoding="utf-8"))
DEMO = CONTRACT["demo"]


def tiny_png() -> bytes:
    """A real 2x2 PNG (magic bytes checked by the server)."""
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + b"\xff\x00\x00" * 2 for _ in range(2))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 2, 2, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def call(base: str, method: str, path: str, body: dict | None = None, token: str | None = None) -> tuple[int, dict]:
    headers = {"content-type": "application/json"}
    if token:
        headers["authorization"] = f"Bearer {token}"
    req = urllib.request.Request(f"{base}/{path}", method=method, headers=headers,
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            raw = res.read()
            return res.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        return exc.code, {}


def start_server() -> tuple[object, str]:
    sys.path.insert(0, str(ROOT / "scripts"))
    from dev_server import serve  # noqa: PLC0415
    server = serve(0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}"


def reachable(base: str) -> bool:
    try:
        with urllib.request.urlopen(f"{base}/health", timeout=3) as res:
            return res.status == 200
    except (urllib.error.URLError, OSError):
        return False


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", help="running server, e.g. http://127.0.0.1:8765 (default: start a fresh one)")
    parser.add_argument("--headed", action="store_true")
    args = parser.parse_args(argv)
    server = None
    base = (args.base or "").rstrip("/")
    if base and not reachable(base):
        print(f"{base} is not reachable", file=sys.stderr)
        return 2
    if not base:
        server, base = start_server()
    print(f"network journey against {base}")

    checks: list[str] = []
    problems: list[str] = []

    def ok(name: str) -> None:
        checks.append(name)
        print(f"  ok  {name}")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not args.headed)
        ctx = browser.new_context(accept_downloads=True, viewport={"width": 1280, "height": 900})
        page: Page = ctx.new_page()
        page.on("pageerror", lambda e: problems.append(f"page error: {e}"))
        page.on("console", lambda m: problems.append(f"console {m.type}: {m.text}") if m.type == "error" else None)
        try:
            # 1. Sign in: create a network account for this browser.
            page.goto(f"{base}/network")
            page.locator("#quickCheckSample").click()
            page.locator("#quickCheckForm button[type=submit]").click()
            expect(page.locator("#checkResult [data-signal]").first).to_be_visible()
            assert page.url.endswith("/network#check")
            page.goto(f"{base}/network")
            expect(page.locator("#panel-signin")).to_be_visible()
            page.fill("#deviceLabel", "Journey browser")
            page.click("#createAccount")
            expect(page.locator("#panel-dashboard")).to_be_visible()
            session = page.evaluate("JSON.parse(localStorage.getItem('wapas-net-device'))")
            token = session["token"]
            assert token and session["device_id"].startswith("dev_")
            expect(page.locator('#protectionList li[data-platform="web"] .net-badge-ok')).to_be_visible()
            expect(page.locator('#protectionList li[data-platform="android"]')).to_contain_text("Not connected")
            expect(page.locator("#alertList")).to_contain_text("No alerts yet")
            ok("account created; device token stored; empty states shown")

            # 2. Connect a device: pair code shown, and it really pairs an Android device.
            page.click("#makePairCode")
            expect(page.locator("#pairCodeValue")).to_have_text(re.compile(r"^[A-Z2-9]{8}$"))
            code = page.locator("#pairCodeValue").inner_text().strip()
            assert len(code) == 8 and code.isalnum(), code
            status, paired = call(base, "POST", "v1/devices/pair", {"code": code, "device": {"platform": "android", "label": "Journey phone"}})
            assert status == 201, status
            page.reload()
            expect(page.locator('#protectionList li[data-platform="android"] .net-badge-ok')).to_be_visible()
            expect(page.locator("#deviceList li")).to_have_count(2)
            ok(f"pair code {code} shown and used by an Android device")

            # Revoke that device with in-page confirmation (no browser dialog).
            revoke = page.locator(f'[data-revoke="{paired["device_id"]}"]')
            revoke.click()
            expect(revoke).to_contain_text("Remove Journey phone?")
            revoke.click()
            expect(page.locator("#deviceList li")).to_have_count(1)
            assert call(base, "GET", "v1/me", token=paired["device_token"])[0] == 401
            ok("device revoked; its token no longer works")

            # 3. Check tool with the demo SMS.
            page.click('a[data-tab="check"]')
            page.fill("#checkInput", DEMO["sms"])
            page.click('#checkForm button[type="submit"]')
            result = page.locator("#checkResult")
            expect(result.locator(".net-label-rule")).to_have_text("Rule-based check")
            expect(result.locator('[data-level="high"]')).to_be_visible()
            expect(result.locator('[data-signal]').first).to_be_visible()
            expect(result.locator(f'[data-indicator="domain:{DEMO["phish_domain"]}"] [data-status]')).to_be_visible()
            # On a fresh server the phone number has no reports; that must never read as "safe".
            for badge in result.locator('[data-status="no_known_reports"]').all():
                expect(badge).to_contain_text("does not mean it is safe")
            assert server is None or result.locator('[data-status="no_known_reports"]').count() >= 1
            assert "AI" not in result.inner_text().split()
            ok("demo SMS analysed: high level, signals, no_known_reports worded honestly")

            # 4. Report to the network.
            options = page.locator("#reportIndicator option").all_inner_texts()
            idx = next(i for i, o in enumerate(options) if o.endswith(DEMO["phish_domain"]) and "domain" in o.lower())
            page.select_option("#reportIndicator", str(idx))
            page.click('#reportForm button[type="submit"]')
            reported = "#reportResult [data-status]:not([data-status='unknown']):not([data-status='no_known_reports'])"
            expect(page.locator(reported)).to_be_visible()
            if server is not None:
                expect(page.locator("#reportResult [data-status='unverified_report']")).to_be_visible()
            page.click('#reportForm button[type="submit"]')  # same Idempotency-Key: must not double count
            expect(page.locator(reported)).to_be_visible()
            reports = call(base, "GET", "v1/reports", token=token)[1]["reports"]
            assert len(reports) == 1, reports
            ok("reported; status unverified_report; repeat press not counted twice")

            # 5. Alert appears on the dashboard (poll ~10 s).
            page.click('a[data-tab="dashboard"]')
            expect(page.locator("#alertList")).to_contain_text("Report sent", timeout=15000)
            expect(page.locator("#reportList")).to_contain_text(DEMO["phish_domain"])
            ok("report_submitted alert and own report shown on dashboard")

            # 6. Fraud intelligence lookup + chain + feed.
            page.click('a[data-tab="intel"]')
            page.select_option("#lookupType", "domain")
            page.fill("#lookupValue", DEMO["phish_domain"])
            page.click('#lookupForm button[type="submit"]')
            expect(page.locator("#lookupResult [data-lookup-status]")).to_be_visible()
            assert page.locator("#lookupResult [data-lookup-status]").get_attribute("data-lookup-status") not in ("unknown", "no_known_reports")
            page.click("#lookupResult [data-chain-type]")
            expect(page.locator("#lookupResult .net-chain")).to_contain_text("Linked indicators")
            expect(page.locator("#feedGenerated")).to_contain_text("Generated")
            ok("lookup, scam chain and feed rendered from the API")

            # 7. Incident + Evidence Capsule.
            page.click('a[data-tab="incidents"]')
            page.fill("#incTitleInput", "Fake SBI KYC SMS (controlled demo)")
            page.fill("#incDesc", DEMO["sms"])
            page.click('#incidentForm button[type="submit"]')
            expect(page.locator("[data-incident-title]")).to_have_text("Fake SBI KYC SMS (controlled demo)")
            incident_id = page.locator("#incidentDetail").get_attribute("data-incident")
            page.select_option("#evKind", "message_text")
            page.fill("#evContent", DEMO["sms"])
            page.click('#evidenceForm button[type="submit"]')
            expect(page.locator("#evidenceList [data-evidence]")).to_have_count(1)
            page.select_option("#evKind", "screenshot")
            page.set_input_files("#evFile", files=[{"name": "shot.png", "mimeType": "image/png", "buffer": tiny_png()}])
            page.click('#evidenceForm button[type="submit"]')
            expect(page.locator("#evidenceList [data-evidence]")).to_have_count(2)
            expect(page.locator("#evidenceList [data-sha256]").first).to_contain_text("SHA-256 ")
            expect(page.locator('#evidenceList [data-origin="original"]')).to_have_count(2)
            page.locator("[data-view-evidence]").last.click()
            expect(page.locator(".net-evidence-body").last.locator("img.net-evidence-img")).to_have_count(1)
            page.select_option("#incStatus", "reported_to_1930")
            page.click("#saveIncStatus")
            expect(page.locator("#incidentList")).to_contain_text("Reported to 1930")
            with page.expect_download() as dl:
                page.click("#exportCapsule")
            capsule = json.loads(Path(dl.value.path()).read_text(encoding="utf-8"))
            assert capsule["capsule_version"] == 1 and len(capsule["evidence"]) == 2, capsule.keys()
            assert all(len(e["sha256"]) == 64 for e in capsule["evidence"])
            assert capsule["incident"]["status"] == "reported_to_1930"
            ok("incident created; text + screenshot evidence with SHA-256; status set; capsule exported")

            # Save a check to the incident: original + generated provenance.
            page.click('a[data-tab="check"]')
            page.select_option("#saveIncident", incident_id)
            page.click('#saveEvidenceForm button[type="submit"]')
            expect(page.locator("#panel-incidents")).to_be_visible()
            expect(page.locator('#evidenceList [data-origin="generated"]')).to_have_count(1)
            ok("check saved to incident as original + generated evidence")

            # Delete one evidence item (in-page confirm).
            delete_btn = page.locator("[data-del-evidence]").first
            delete_btn.click()
            delete_btn.click()
            expect(page.locator("#evidenceList [data-evidence]")).to_have_count(3)
            ok("evidence deleted after in-page confirmation")

            # 8. Start recovery: deep link into the existing workspace; a saved case is linked by PATCH.
            href = page.locator("#startRecovery").get_attribute("href")
            assert href == f"./index.html?incident={incident_id}#recover", href
            page.click("#startRecovery")
            expect(page.locator("#screen-report")).to_be_visible()
            assert "incident=" not in page.url
            page.evaluate("window.dispatchEvent(new CustomEvent('wapas:case-saved', {detail: {caseId: 'case_journey_link'}}))")
            wait_js(page, "localStorage.getItem('wapas-net-link') === null")
            inc = call(base, "GET", f"v1/incidents/{incident_id}", token=token)[1]
            assert inc["recovery_case_id"] == "case_journey_link", inc
            expect(page.locator("#netIncidentBanner")).to_contain_text("linked")
            page.goto(f"{base}/")
            expect(page.locator("#screen-act")).to_be_visible()
            expect(page.locator('.main-nav a[href="./network"]')).to_be_visible()
            ok("Start recovery opens the recovery workspace; case id saved on the incident; home still default")

            # 9. Hindi.
            page.goto(f"{base}/network.html#settings")
            page.select_option("#netLang", "hi")
            expect(page.locator('a[data-tab="dashboard"]')).to_have_text("डैशबोर्ड")
            expect(page.locator("html")).to_have_attribute("lang", "hi")
            page.select_option("#netLang", "en")
            ok("language switches to Hindi and back")

            # 10. Settings: privacy save + export.
            expect(page.locator("#privacyForm[data-loaded]")).to_be_attached()
            expect(page.locator("#prShare")).to_be_checked()
            # A slow reload must not undo a choice made while it was in flight (seen on AWS on 16 Dec:
            # "saved" was shown but the defaults were stored). Delay privacy GETs in the page, then redraw.
            page.evaluate("""() => { const f = window.fetch; window.fetch = (u, o) =>
                String(u).includes('v1/privacy') && (!o || !o.method || o.method === 'GET')
                  ? new Promise((r) => setTimeout(r, 800)).then(() => f(u, o)) : f(u, o); }""")
            page.evaluate("window.dispatchEvent(new HashChangeEvent('hashchange'))")
            page.uncheck("#prLog")
            expect(page.locator("#privacyForm[data-loaded]")).to_be_attached()
            page.wait_for_timeout(300)
            assert not page.is_checked("#prLog"), "a late settings reload reset the person's choice"
            page.uncheck("#prLog")
            page.select_option("#prRetention", "30")
            page.click('#privacyForm button[type="submit"]')
            expect(page.locator("#netToast")).to_contain_text("Privacy choices saved")
            privacy = call(base, "GET", "v1/privacy", token=token)[1]
            assert privacy == {"share_reports": True, "log_encounters": False, "evidence_retention_days": 30}, privacy
            with page.expect_download() as dl:
                page.click("#exportData")
            export = json.loads(Path(dl.value.path()).read_text(encoding="utf-8"))
            assert "incidents" in export and "reports" in export, export.keys()
            assert token not in json.dumps(export)
            ok("privacy saved; data export downloaded without tokens")

            # 11. Accessibility basics: 48px targets on visible controls.
            small = page.evaluate("""() => [...document.querySelectorAll('button, .net-btn, select, input:not([type=checkbox]):not([type=radio]), .net-tabs a')]
              .filter(e => e.offsetParent !== null)
              .map(e => [e.id || e.textContent.trim().slice(0, 30), e.getBoundingClientRect().height])
              .filter(([, h]) => h < 47.5)""")
            assert not small, small
            ok("visible controls are at least 48px tall")

            # 12. Delete account (in-page confirm).
            page.click("#deleteAccount")
            expect(page.locator("#deleteConfirm")).to_be_visible()
            page.click("#deleteYes")
            expect(page.locator("#panel-signin")).to_be_visible()
            assert page.evaluate("localStorage.getItem('wapas-net-device')") is None
            assert call(base, "GET", "v1/me", token=token)[0] == 401
            ok("account deleted; token rejected; signed-out view shown")

            # 13. Backend unreachable is shown honestly.
            page.route("**/v1/**", lambda route: route.abort())
            page.route("**/health", lambda route: route.abort())
            page.goto(f"{base}/network.html?offline=1#check")
            expect(page.locator("#netOffline")).to_be_visible()
            page.fill("#checkInput", DEMO["sms"])
            page.click('#checkForm button[type="submit"]')
            expect(page.locator("#netToast")).to_contain_text("cannot be reached")
            ok("unreachable backend shown as such")
            # Expected: the aborted requests above. The Permissions-Policy warning comes from the shared
            # static headers (a 'bluetooth' feature newer Chromium no longer recognises), not this page.
            problems[:] = [m for m in problems if not any(x in m for x in ("net::ERR_FAILED", "Failed to load resource", "Permissions-Policy"))]
        except Exception as exc:  # noqa: BLE001
            shot = ROOT / "artifacts" / "network_journey_failure.png"
            shot.parent.mkdir(exist_ok=True)
            page.screenshot(path=str(shot), full_page=True)
            problems.append(f"FAILED after {len(checks)} checks: {type(exc).__name__}: {exc} (screenshot {shot.relative_to(ROOT)})")
        finally:
            browser.close()
            if server is not None:
                server.shutdown()

    for msg in problems:
        print(f"  !!  {msg}")
    print(f"network journey: {len(checks)} checks passed, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
