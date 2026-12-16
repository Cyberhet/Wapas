"""Live browser checks for OCR, typed Hindi intake and fresh-context helpers.

Run against the deployed stage URL. Tokens stay in memory and are never written
to the report. No denied AWS service is invoked.

  python3 tests/live_features.py --base https://<id>.execute-api.ap-south-1.amazonaws.com/dev
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import requests
from playwright.sync_api import sync_playwright


def wait_js(page, expression: str, timeout: float = 30000) -> None:
    """Poll a page expression with page.evaluate. Playwright's wait_for_function evaluates its string with
    eval, which the site's Content-Security-Policy (no 'unsafe-eval') blocks on API Gateway."""
    end = time.monotonic() + timeout / 1000
    while not page.evaluate(expression):
        if time.monotonic() > end:
            raise TimeoutError(f"timed out after {timeout:.0f} ms waiting for: {expression}")
        page.wait_for_timeout(100)

ROOT = Path(__file__).resolve().parent.parent
FACTS = {
    "transactions": [{"id": "T1", "occurredAt": "2027-01-10T10:00:00+05:30", "amountPaise": 1850000}],
    "bankCategory": "commercial", "accountType": "savings", "holderType": "individual",
    "fault": "customer", "reportedToBankAt": "2027-01-12T10:00:00+05:30",
    "reportedToNcrpAt": "2027-01-12T10:00:00+05:30", "ncrpAckNumber": "12345678901234",
    "compensationUsedBefore": False,
    "recoveredPaise": None, "bankRespondedAt": None,
    "ws": {"v": 1, "provenance": {}, "txnMeta": {}, "candidates": [],
           "history": [], "bankReplies": [], "done": {}, "drafts": {}, "files": [],
           "synthetic": False},
}
TEXT = ("UPI Ref UPIREF123456789, Rs 18,500.00, 10 Jan 2027 10:00, "
        "test@upi, HDFC Bank, GPay")
IST = timezone(timedelta(hours=5, minutes=30))
EXPECTED_OCR = {"utr": "UPI634100218893", "amount_paise": "18400",
                "txn_at": f"{(datetime.now(IST) - timedelta(days=3)):%Y-%m-%d}T19:10"}
EXPECTED_TYPED = {"utr": "UPIREF123456789", "amount_paise": "18500",
                  "txn_at": "2027-01-10T10:00"}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True)
    parser.add_argument("--report", default=str(ROOT / "artifacts" / "live_features_report.json"))
    parser.add_argument("--shots", default=str(ROOT / "artifacts" / "live_screenshots"))
    args = parser.parse_args(argv)
    base = args.base.rstrip("/")
    shots = Path(args.shots).resolve()
    shots.mkdir(parents=True, exist_ok=True)
    report: dict[str, Any] = {"base": base, "checks": [], "console_errors": [],
                              "page_errors": [], "helper": {}}

    def check(name: str, ok: bool, detail: Any = "") -> None:
        report["checks"].append({"name": name, "ok": bool(ok), "detail": str(detail)[:300]})

    def shot(page: Any, name: str) -> str:
        path = shots / f"{name}.png"
        page.screenshot(path=str(path), full_page=True)
        return str(path)

    def hook(page: Any, label: str) -> None:
        page.on("console", lambda msg: report["console_errors"].append(f"{label}: {msg.text}")
                if msg.type == "error" else None)
        page.on("pageerror", lambda exc: report["page_errors"].append(f"{label}: {exc}"))

    session = requests.Session()
    created = session.post(base + "/cases", json={"facts": FACTS, "lang": "hi"}, timeout=30)
    created.raise_for_status()
    case = created.json()
    case_id, token = case["case_id"], case["case_token"]
    invite = session.post(base + f"/cases/{case_id}/helpers", json={"scope": "read"},
                          headers={"Authorization": f"Bearer {token}"}, timeout=30)
    invite.raise_for_status()
    helper_url = invite.json()["helper_url"]
    helper_path = helper_url.removeprefix(urlparse(base).path) or "/"

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            # 1. Bare stage URL (no trailing slash) must load all relative assets.
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
            page = ctx.new_page()
            hook(page, "bare-stage")
            response = page.goto(base, wait_until="networkidle")
            check("bare_stage_root", response is not None and response.status == 200)
            check("bare_stage_app", page.locator("#screen-act").is_visible())
            check("bare_stage_no_console_errors", not report["console_errors"], report["console_errors"][:2])

            # 2. Browser-local OCR of the labelled synthetic sample.
            page.locator("#toIntake").click()
            page.locator("#loadSynthetic").click()
            started = time.perf_counter()
            page.locator("#ocrFields").click()
            page.wait_for_selector('[data-extract-field="utr"]', timeout=120000)
            ocr_ms = round((time.perf_counter() - started) * 1000)
            values = {key: page.locator(f'[data-extract-field="{key}"]').input_value()
                      for key in EXPECTED_OCR}
            matched = sum(1 for key, expected in EXPECTED_OCR.items() if values.get(key) == expected)
            report["ocr"] = {"engine": "Tesseract.js 5.1.1 in headless Chromium",
                             "image": "in-app labelled synthetic receipt (canvas PNG)",
                             "elapsed_ms": ocr_ms, "fields": values,
                             "exact_field_matches": matched, "fields_checked": len(EXPECTED_OCR),
                             "privacy": "image decoded in browser; no image upload"}
            check("browser_ocr_complete", matched == len(EXPECTED_OCR), values)
            check("browser_ocr_latency_recorded", ocr_ms > 0, f"{ocr_ms} ms")
            report["ocr"]["screenshot"] = shot(page, "live-ocr-proposals")
            page.locator("#confirmFields").click()
            check("ocr_confirmation_populates_case",
                  page.locator("#inUtr").input_value() == EXPECTED_OCR["utr"]
                  and page.locator("#inAmount").input_value() == "18400",
                  page.locator("#inUtr").input_value())
            page.reload(wait_until="networkidle")

            # 3. Typed Hindi/English text intake (deterministic server parser).
            page.locator("#toIntake").click()
            page.locator('[data-intake-mode="paste"]').click()
            page.locator("#hindiText").fill(TEXT)
            page.locator("#parseHindi").click()
            wait_js(page, "document.querySelector('[data-extract-field=\"utr\"]')?.value === 'UPIREF123456789'")
            typed = {key: page.locator(f'[data-extract-field="{key}"]').input_value()
                     for key in EXPECTED_OCR}
            report["typed_intake"] = {"fields": typed,
                                      "measurement": "deterministic text parser; no speech model"}
            check("typed_hindi_intake", typed == EXPECTED_TYPED, typed)
            report["typed_intake"]["screenshot"] = shot(page, "live-typed-intake")
            page.locator("#confirmFields").click()
            check("typed_confirmation_populates_case",
                  page.locator("#inUtr").input_value() == "UPIREF123456789")
            ctx.close()

            # 4. Helper invitation in a brand-new browser context (empty storage).
            helper_ctx = browser.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True)
            helper_page = helper_ctx.new_page()
            hook(helper_page, "helper-fresh")
            helper_token: list[str] = []

            def capture(response: Any) -> None:
                if response.url.endswith("/helper-exchange") and response.status == 200:
                    try:
                        helper_token.append(response.json()["token"])
                    except Exception:
                        pass

            helper_page.on("response", capture)
            helper_page.goto(base + helper_path, wait_until="networkidle")
            wait_js(helper_page, "!document.querySelector('#helperBanner').hidden")
            check("fresh_context_helper_exchange", bool(helper_token), f"token captured={bool(helper_token)}")
            check("helper_read_only_view", helper_page.locator("#inAmount").is_disabled())
            check("helper_fragment_cleared", "#helper=" not in helper_page.url, helper_page.url[-40:])
            check("helper_lands_on_workspace", helper_page.locator("#screen-workspace").is_visible())
            report["helper"]["screenshot"] = shot(helper_page, "live-helper-fresh-context")
            helper_ctx.close()

            # 5. Cache isolation: a different browser context has no case data.
            stranger = browser.new_context()
            stranger_page = stranger.new_page()
            hook(stranger_page, "stranger")
            stranger_page.goto(base + "/", wait_until="networkidle")
            check("stranger_no_helper_banner", stranger_page.locator("#helperBanner").is_hidden())
            status = session.get(base + f"/cases/{case_id}", timeout=30).status_code
            check("stranger_no_owner_token", status == 401, f"status={status}")
            if helper_token:
                headers = {"Authorization": f"Bearer {helper_token[0]}"}
                status = session.get(base + f"/cases/{case_id}", headers=headers, timeout=30).status_code
                check("helper_token_scoped_read", status == 200, f"status={status}")
                status = session.patch(base + f"/cases/{case_id}", json={"fault": "bank"},
                                       headers=headers, timeout=30).status_code
                check("helper_token_write_refused", status == 403, f"status={status}")
            stranger.close()
            browser.close()
    finally:
        session.delete(base + f"/cases/{case_id}",
                       headers={"Authorization": f"Bearer {token}"}, timeout=30)

    report["summary"] = {"total": len(report["checks"]),
                         "passed": sum(1 for c in report["checks"] if c["ok"])}
    out = Path(args.report).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"live features: {report['summary']['passed']}/{report['summary']['total']} checks; report={out}")
    for c in report["checks"]:
        if not c["ok"]:
            print("FAIL", c["name"], c["detail"])
    return 0 if report["summary"]["passed"] == report["summary"]["total"] else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
