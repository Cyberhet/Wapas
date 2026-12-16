"""Browser-level journey checks and screenshot capture for Wapas.

Runs a real Chromium via Playwright against a temporary local static server.
No AWS and no external service is contacted. Results are saved to
artifacts/browser_report.json; screenshots to artifacts/screenshots/.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from local_static_server import BrowserTestServer
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
ART = ROOT / "artifacts"
SHOTS = ART / "screenshots"


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_: Any) -> None:
        pass


def serve() -> tuple[ThreadingHTTPServer, str]:
    server = BrowserTestServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(WEB)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Wapas browser journey (local or live AWS)")
    parser.add_argument("--base", help="Public HTTPS base URL; omit for the local static server")
    parser.add_argument("--report", default=str(ART / "browser_report.json"))
    parser.add_argument("--shots", default=str(SHOTS))
    args = parser.parse_args(argv)
    ART.mkdir(exist_ok=True)
    shots = Path(args.shots).resolve()
    shots.mkdir(parents=True, exist_ok=True)
    server, base = (None, args.base.rstrip("/")) if args.base else serve()
    report: dict[str, Any] = {"base": base, "desktop": [], "mobile": [], "console_errors": [], "page_errors": []}
    issues: list[dict[str, str]] = []

    def note(area: str, message: str) -> None:
        issues.append({"area": area, "issue": message})

    def shot(page: Any, name: str) -> str:
        path = shots / f"{name}.png"
        page.screenshot(path=str(path), full_page=True)
        return str(path.relative_to(ROOT))

    def hook(page: Any, label: str) -> None:
        page.on("console", lambda msg: report["console_errors"].append(f"{label}: {msg.text}")
                if msg.type == "error" else None)
        page.on("pageerror", lambda exc: report["page_errors"].append(f"{label}: {exc}"))

    with sync_playwright() as p:
        browser = p.chromium.launch()
        for label, size in (("desktop", {"width": 1440, "height": 900}),
                            ("mobile", {"width": 390, "height": 844})):
            ctx = browser.new_context(viewport=size, device_scale_factor=1, accept_downloads=True)
            page = ctx.new_page()
            hook(page, label)
            page.goto(base + "/", wait_until="networkidle")
            report[label].append({"step": "act", "screenshot": shot(page, f"{label}-01-act")})
            if label == "desktop":
                if not page.locator("#screen-act").is_visible():
                    note(label, "Act Now screen is not visible on load")
                if page.locator("html").get_attribute("lang") != "en":
                    note(label, "English-first default was not applied")
                if "Tell us what happened" not in page.locator("#toGuide").inner_text():
                    note(label, "English primary action copy is missing")
                if "Fill in the form" not in page.locator("#toIntake").inner_text():
                    note(label, "Form fallback route is missing")
                if "How to build your case" not in page.locator("#how").inner_text():
                    note(label, "Five-step landing section is missing")
                demo = page.locator("#product-demo")
                demo.get_by_role("tab", name="Android", exact=True).press("End")
                demo.get_by_role("button", name="Open the sample case").click()
                page.wait_for_selector("#screen-workspace:not([hidden])")
                page.reload(wait_until="networkidle")
                if page.locator("#resumeBanner").is_visible():
                    note(label, "Opening homepage sample created a recovery draft")
            page.locator("#toIntake").click()
            page.wait_for_timeout(100)
            report[label].append({"step": "intake", "screenshot": shot(page, f"{label}-02-intake")})
            page.locator("#loadSynthetic").click()
            page.wait_for_timeout(150)
            if not page.locator("#uploadPreview").is_visible():
                note(label, "Synthetic screenshot preview did not appear")
            page.locator("#extractFields").click()
            page.wait_for_timeout(150)
            if page.locator("[data-extract-field]").count() != 6:
                note(label, "Synthetic extraction did not show six confirmable fields")
            report[label].append({"step": "extraction", "screenshot": shot(page, f"{label}-02b-extraction")})
            page.locator('[data-intake-mode="paste"]').click()
            if not page.locator("#confirmFields").is_visible():
                note(label, "Suggested fields are hidden after switching to paste mode")
            page.locator('[data-intake-mode="upload"]').click()
            page.locator("#confirmFields").click()
            if page.locator("#inAmount").input_value() != "18400":
                note(label, "Confirmed extraction did not populate the amount input")
            if page.locator("#inUtr").input_value() != "UPI634100218893":
                note(label, "Confirmed extraction did not populate the UTR input")
            page.locator("#toQuestions").click()
            page.wait_for_timeout(100)
            report[label].append({"step": "questions", "screenshot": shot(page, f"{label}-03-questions")})
            page.locator("input[name=fault][value=third_party]").check()
            page.locator("#inBank").select_option("commercial")
            page.locator("#inAccount").select_option("savings")
            if page.locator("#inHolder").is_visible():
                note(label, "2017-rules case asks an irrelevant account-holder question")
            page.locator("#toWorkspace").click()
            page.wait_for_selector("#wsPanel .ws-hero")

            def module(name: str) -> None:
                nav = "#wsBottomNav" if label == "mobile" and name in ("overview", "strategy", "evidence", "appeals", "packet") else "#wsNav"
                page.locator(f'{nav} [data-module="{name}"]').click()
                page.wait_for_timeout(300)

            verdict = page.locator("#verdict").inner_text()
            if not verdict.strip():
                note(label, "Workspace verdict is empty")
            if page.locator(".ws-path").count() == 0:
                note(label, "Workspace shows no pathways")
            report[label].append({"step": "timeline", "verdict": verdict,
                                  "screenshot": shot(page, f"{label}-04-timeline")})
            module("twin")
            page.locator('[data-move="bank"]').click()
            page.locator('.tw-day[data-day="6"]').click()
            page.wait_for_timeout(150)
            diff = page.locator(".tw-changes").inner_text()
            if page.locator(".tw-changes .ws-changes li").count() == 0:
                note(label, "Digital Twin showed no change after moving the bank report to day 6")
            if "Practice mode" not in page.locator("#twinChip").inner_text():
                note(label, "What-if view is not labelled as practice mode")
            report[label].append({"step": "counterfactual", "diff": diff,
                                  "screenshot": shot(page, f"{label}-05-counterfactual")})
            module("overview")
            page.locator(".ws-disclose summary").first.click()
            page.locator(".ws-path summary").first.click()
            if page.locator(".ws-path[open] .ws-conds li").count() == 0:
                note(label, "Pathway explanation did not expand with its conditions")
            report[label].append({"step": "trace", "screenshot": shot(page, f"{label}-06-trace")})
            module("bank")
            page.locator("#bankSample").click()
            page.locator("#analyseReply").click()
            page.wait_for_timeout(150)
            bank_class = page.locator("#bankReplyOut .class").get_attribute("data-class")
            if bank_class != "REJECTED_NEGLIGENCE":
                note(label, f"Bank reply classifier returned {bank_class!r} for the sample reply")
            bank_label = page.locator("#bankReplyOut .class").inner_text()
            if "Rejected" not in bank_label:
                note(label, f"English UI did not translate the bank-reply class: {bank_label!r}")
            if page.locator("#bankReplyOut ol li").count() < 2:
                note(label, "Bank reply translated next steps did not render")
            report[label].append({"step": "bank_reply", "class": bank_class, "label": bank_label,
                                  "screenshot": shot(page, f"{label}-06b-bank-reply")})
            module("evidence")
            if page.locator("#gapList li").count() == 0:
                note(label, "Evidence checks list is empty")
            report[label].append({"step": "gaps", "screenshot": shot(page, f"{label}-07-gaps")})
            module("packet")
            packet = page.locator("#packetText").inner_text()
            if "1930" not in packet and "NCRP" not in packet:
                note(label, "Case packet missing 1930/NCRP content")
            report[label].append({"step": "packet", "length": len(packet),
                                  "screenshot": shot(page, f"{label}-08-packet")})
            module("deadlines")
            try:
                with page.expect_download(timeout=3000) as info:
                    page.locator("#downloadIcs").click()
                dl = info.value
                path = ART / f"{label}-reminders.ics"
                dl.save_as(str(path))
                text = path.read_text(encoding="utf-8")
                if "BEGIN:VCALENDAR" not in text:
                    note(label, "Downloaded .ics is not a calendar")
                report[label].append({"step": "calendar", "file": str(path.relative_to(ROOT)),
                                      "bytes": path.stat().st_size})
            except Exception as exc:  # noqa: BLE001 - report, do not abort journey
                note(label, f"Calendar download failed: {type(exc).__name__}")
            page.locator('#wsNav [data-privacy]').click()
            page.wait_for_timeout(100)
            privacy_en = page.locator("#screen-privacy").inner_text()
            for phrase in ("Screenshots stay in this browser", "Tesseract.js",
                           "we send its text to our server to pick out the transaction details",
                           "short-lived server session", "DynamoDB"):
                if phrase not in privacy_en:
                    note(label, f"Privacy disclosure missing: {phrase!r}")
            if "this tab only" in privacy_en.lower() or "offline demo" in privacy_en.lower():
                note(label, "Stale offline/this-tab-only privacy claim is still present")
            report[label].append({"step": "privacy", "screenshot": shot(page, f"{label}-09-privacy")})
            page.locator("#langToggle").select_option("hi")
            page.wait_for_timeout(100)
            if page.locator("html").get_attribute("lang") != "hi":
                note(label, "Language toggle did not switch html lang to hi")
            privacy_hi = page.locator('[data-i18n="pr.1"]').inner_text()
            if not any("\u0900" <= ch <= "\u097f" for ch in privacy_hi):
                note(label, "Hindi privacy copy was not translated")
            page.locator("#backToCase").click()
            page.wait_for_selector("#wsPanel .ws-mod-head, #wsPanel .ws-hero")
            page.locator('#wsNav [data-module="bank"]').click()
            hi_bank_label = page.locator("#bankReplyOut .class").inner_text()
            if not any("\u0900" <= ch <= "\u097f" for ch in hi_bank_label):
                note(label, f"Hindi UI did not translate the bank-reply class: {hi_bank_label!r}")
            report[label].append({"step": "hindi", "label": hi_bank_label,
                                  "screenshot": shot(page, f"{label}-10-hindi")})
            page.locator('#wsNav [data-privacy]').click()
            page.locator("#resetCase").click()
            page.wait_for_timeout(300)
            if not page.locator("#screen-act").is_visible():
                note(label, "Case deletion/reset did not return to Act Now")
            overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            if overflow > 1:
                note(label, f"Horizontal overflow of {overflow}px")
            report[label].append({"step": "reset", "overflow_px": overflow})
            ctx.close()

        # Real uploaded file must never trigger invented fields or a model call.
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        hook(page, "upload-real")
        page.goto(base + "/", wait_until="networkidle")
        page.locator("#toIntake").click()
        png = ART / "synthetic-upload.png"
        if not png.exists():
            from PIL import Image, ImageDraw
            img = Image.new("RGB", (420, 180), "white")
            draw = ImageDraw.Draw(img)
            draw.text((12, 12), "SYNTHETIC UPLOAD - no OCR available", fill="black")
            img.save(png)
        page.locator("#screenshotFile").set_input_files(str(png))
        page.wait_for_timeout(150)
        page.locator("#extractFields").click()
        page.wait_for_timeout(150)
        values = page.locator("[data-extract-field]").evaluate_all("els => els.map(e => e.value)")
        if any(values):
            note("upload-real", f"Real upload invented field values: {values}")
        if page.locator(".warning-list li").count() == 0:
            note("upload-real", "Real upload did not show manual-entry warnings")
        report["upload_real"] = {"values": values, "screenshot": shot(page, "desktop-14-real-upload")}
        page.locator('[data-intake-mode="manual"]').click()
        page.locator("#inAmount").fill("1000")
        page.locator("#inDate").fill("2026-11-20T10:00")
        page.locator("#inUtr").fill("MANUALREF0001")
        page.locator("#toQuestions").click()
        page.locator("#toWorkspace").click()
        page.locator('#wsNav [data-module="bank"]').click()
        page.locator("#analyseReply").click()
        empty_text = page.locator("#bankReplyOut").inner_text()
        if not empty_text.strip() or page.locator("#bankReplyOut .class").count():
            note("bank-empty", "Empty bank reply did not show an explicit empty state")
        report["bank_empty"] = {"screenshot": shot(page, "desktop-15-bank-empty")}
        ctx.close()

        # Refresh at a mid-flow screen must reset safely, not resume a half-written case.
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        hook(page, "refresh")
        page.goto(base + "/", wait_until="networkidle")
        page.locator("#toIntake").click()
        page.locator("#loadSynthetic").click()
        page.wait_for_timeout(150)
        page.locator("#extractFields").click()
        page.wait_for_timeout(100)
        page.locator("#confirmFields").click()
        page.locator("#toQuestions").click()
        page.locator("#toWorkspace").click()
        errors_before = len(report["page_errors"])
        page.reload(wait_until="networkidle")
        if not page.locator("#screen-act").is_visible():
            note("refresh", "Refresh did not return safely to Act Now")
        if len(report["page_errors"]) > errors_before:
            note("refresh", "Refresh raised a page error")
        report["refresh"] = {"screenshot": shot(page, "mobile-16-refresh")}
        ctx.close()

        # Tests page and helper view.
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        hook(page, "tests")
        page.goto(f"{base}/tests.html", wait_until="networkidle")
        page.wait_for_timeout(300)
        summary = page.locator("#summary").inner_text()
        match = re.search(r"(\d+)\s*/\s*(\d+)", summary)
        report["tests_page"] = {"summary": summary, "screenshot": shot(page, "desktop-11-tests")}
        if not match or match.group(1) != match.group(2):
            note("tests", f"Browser fixture page failed: {summary}")
        ctx.close()

        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        hook(page, "helper")
        page.goto(f"{base}/index.html#helper=demo-read", wait_until="networkidle")
        page.wait_for_timeout(200)
        if not page.locator("#helperBanner").is_visible():
            note("helper", "Helper banner is not visible")
        if not page.locator("#inAmount").is_disabled():
            note("helper", "Helper mode leaves fact inputs editable")
        for control in ("#screenshotFile", "#loadSynthetic", "#extractFields", "#ocrFields"):
            if not page.locator(control).is_disabled():
                note("helper", f"Helper mode leaves {control} editable")
        if not page.locator("#wsPanel .ws-hero").is_visible():
            note("helper", "Helper link did not open the read-only workspace")
        for control in ("#dFault", "#dBank", "#dAccount"):
            if not page.locator(control).is_disabled():
                note("helper", f"Helper mode leaves {control} editable")
        page.locator('#wsBottomNav [data-module="evidence"]').click()
        if not page.locator("#evRead").is_disabled():
            note("helper", "Helper mode leaves evidence entry enabled")
        report["helper"] = {"screenshot": shot(page, "mobile-12-helper")}
        ctx.close()

        # Keyboard navigation and malformed input on a fresh context.
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        hook(page, "keyboard")
        page.goto(base + "/", wait_until="networkidle")
        page.keyboard.press("Tab")
        focused = page.evaluate("document.activeElement && document.activeElement.tagName")
        report["keyboard"] = {"first_focus": focused}
        if focused in (None, "BODY"):
            note("keyboard", "Tab did not move focus to an interactive element")
        sequence = []
        for _ in range(12):
            page.keyboard.press("Tab")
            sequence.append(page.evaluate("""() => { const e = document.activeElement;
              return `${e.tagName}:${e.id || (e.textContent || '').trim().slice(0, 18)}`; }"""))
        report["keyboard"]["tab_sequence"] = sequence
        body_stops = [x for x in sequence if x.startswith("BODY:")]
        interactive = [x for x in sequence if not x.startswith("BODY:")]
        if len(body_stops) > 1 or len(set(interactive)) < 8:
            note("keyboard", f"Tab sequence did not traverse interactive controls: {sequence}")
        page.locator("#toIntake").click()
        page.locator('[data-intake-mode="manual"]').click()
        page.locator("#inAmount").fill("abc")
        page.locator("#toQuestions").click()
        page.wait_for_timeout(100)
        if not page.locator("#screen-intake").is_visible() or not page.locator("#intakeError").is_visible():
            note("error-state", "Invalid amount was not stopped with an explanation")
        report["error_state"] = {"screenshot": shot(page, "desktop-13-invalid-amount")}
        ctx.close()
        browser.close()

    if server is not None:
        server.shutdown()
    report["issues"] = issues
    out = Path(args.report).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"browser journey: {len(issues)} issues; report at {out.relative_to(ROOT)}")
    for item in issues:
        print(f"- {item['area']}: {item['issue']}")
    return 0 if not issues else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
