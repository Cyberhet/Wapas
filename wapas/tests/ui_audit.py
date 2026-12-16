"""Rendered UI/UX adversarial audit for Wapas (Playwright, offline, real Chromium).

Checks contrast, typography, touch targets, focus visibility, horizontal
overflow at 375/390/1440px, Hindi rendering and loading/error/empty states.
Screenshots are written to artifacts/screenshots/ and a machine-readable
report to artifacts/ui_audit.json. No AWS and no external service is used.
"""
from __future__ import annotations

import json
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


CONTRAST_JS = r"""() => {
  const parse = (s) => { const m = (s || '').match(/[\d.]+/g) || []; return m.slice(0,3).map(Number); };
  const lum = (c) => { const f = c.map(v => { v/=255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); });
    return 0.2126*f[0] + 0.7152*f[1] + 0.0722*f[2]; };
  const background = (el) => { let cur = el; while (cur) { const c = getComputedStyle(cur).backgroundColor;
    if (c && c !== 'transparent' && !/^rgba\([^)]*,\s*0\)$/.test(c)) return c; cur = cur.parentElement; }
    return 'rgb(255,255,255)'; };
  const selectors = ['.button.primary', '.button.secondary', '.eyebrow', '.lede', '.hint', '.stamp',
    '.status.guidance', '.field input', '.bottomnav button', '.helper-banner', '.confidence'];
  return selectors.map(sel => { const el = document.querySelector(sel); if (!el || !el.getClientRects().length) return null;
    const cs = getComputedStyle(el); const a = lum(parse(cs.color)), b = lum(parse(background(el)));
    const ratio = (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
    return {selector: sel, ratio: Number(ratio.toFixed(2)), fontPx: Number.parseFloat(cs.fontSize)}; }).filter(Boolean);
}"""

TARGETS_JS = r"""() => [...document.querySelectorAll('button, a.button, input, select, textarea')]
  .filter(e => !e.disabled && e.getClientRects().length && !['radio','checkbox'].includes(e.type))
  .map(e => { const r = e.getBoundingClientRect(); return {tag: e.tagName, id: e.id, cls: e.className,
    text: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40),
    w: Math.round(r.width), h: Math.round(r.height)}; })
  .filter(x => x.h < 44 || x.w < 44)"""

TYPO_JS = r"""() => { const body = getComputedStyle(document.body); const h1 = document.querySelector('h1:not([hidden] h1)');
  const visible = [...document.querySelectorAll('p, span, li, small, b, code, label, legend, button, a')]
    .filter(e => e.getClientRects().length && (e.innerText || '').trim());
  const sizes = visible.map(e => Number.parseFloat(getComputedStyle(e).fontSize));
  return {bodyPx: Number.parseFloat(body.fontSize), lineHeight: Number.parseFloat(body.lineHeight)/Number.parseFloat(body.fontSize),
    h1Px: h1 ? Number.parseFloat(getComputedStyle(h1).fontSize) : null, minPx: Math.min(...sizes),
    fontFamily: body.fontFamily}; }"""


def main() -> int:
    ART.mkdir(exist_ok=True)
    SHOTS.mkdir(parents=True, exist_ok=True)
    server, base = serve()
    report: dict[str, Any] = {"base": base, "viewports": {}, "issues": []}
    issues: list[dict[str, str]] = report["issues"]

    def note(area: str, message: str) -> None:
        issues.append({"area": area, "issue": message})

    def overflow(page: Any) -> int:
        return int(page.evaluate("document.documentElement.scrollWidth - window.innerWidth"))

    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width in (320, 375, 390, 1440):
            ctx = browser.new_context(viewport={"width": width, "height": 844 if width < 700 else 900})
            page = ctx.new_page()
            page.goto(base, wait_until="networkidle")
            if page.locator("html").get_attribute("lang") != "en":
                note(f"{width}px", "English-first default was not applied")
            selector = page.locator("#langToggle")
            for code, hero, nav in (
                ("hi", "धोखाधड़ी पहचानें।", "कैसे काम करता है"),
                ("mr", "फसवणूक ओळखा.", "हे कसे काम करते"),
                ("kn", "ವಂಚನೆಯನ್ನು ಗುರುತಿಸಿ.", "ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ"),
                ("en", "Spot the scam.", "How it works"),
            ):
                selector.select_option(code)
                page.reload(wait_until="networkidle")
                assert page.locator("html").get_attribute("lang") == code
                assert page.locator('[data-i18n="showcase.headline"]').text_content() == hero
                assert page.locator('.main-nav [data-i18n="nav.how"]').text_content() == nav
                bounds = selector.bounding_box()
                assert bounds and bounds["height"] >= 44 and bounds["x"] + bounds["width"] <= width
                assert overflow(page) <= 1
                page.screenshot(path=str(SHOTS / f"language-{width}-{code}.png"))
            if width == 320:
                ctx.close()
                continue
            steps: list[dict[str, Any]] = []

            def step(name: str, screenshot: bool = False) -> None:
                over = overflow(page)
                if over > 1:
                    note(f"{width}px", f"{name}: horizontal overflow {over}px")
                entry: dict[str, Any] = {"screen": name, "overflow_px": over}
                if screenshot:
                    path = SHOTS / f"ui-{width}-{name}.png"
                    page.screenshot(path=str(path), full_page=True)
                    entry["screenshot"] = str(path.relative_to(ROOT))
                steps.append(entry)

            step("act")
            page.locator("#toIntake").click()
            step("intake", screenshot=True)
            page.locator('[data-intake-mode="manual"]').click()
            page.locator("#useSample").click()
            page.locator("#toQuestions").click()
            step("questions")
            page.locator("#toWorkspace").click()
            page.wait_for_selector("#wsPanel .ws-hero")
            step("timeline", screenshot=True)
            ws_targets = page.evaluate(TARGETS_JS)
            if ws_targets:
                note(f"{width}px", f"small touch targets in workspace: {ws_targets}")
            for mod in ("twin", "evidence", "transactions", "strategy", "bank", "appeals", "deadlines", "family", "packet"):
                page.locator(f'#wsNav [data-module="{mod}"]').click()
                page.wait_for_timeout(120)
                step(mod, screenshot=mod == "bank")
                mod_targets = page.evaluate(TARGETS_JS)
                if mod_targets:
                    note(f"{width}px", f"small touch targets in {mod}: {mod_targets}")
            page.locator("#wsNav [data-privacy]").click()
            step("privacy")
            privacy_text = page.locator("#screen-privacy").inner_text()
            for phrase in ("Screenshots stay in this browser", "Tesseract.js",
                           "we send its text to our server to pick out the transaction details", "short-lived server session"):
                if phrase not in privacy_text:
                    note(f"{width}px", f"privacy disclosure missing: {phrase!r}")

            contrast = page.evaluate(CONTRAST_JS)
            low = [x for x in contrast if x["ratio"] < 4.5 and x["fontPx"] >= 18]
            low_small = [x for x in contrast if x["ratio"] < 3.0]
            if low or low_small:
                note(f"{width}px", f"low contrast: {low + low_small}")
            typo = page.evaluate(TYPO_JS)
            if typo["bodyPx"] < 16 or typo["lineHeight"] < 1.4 or typo["minPx"] < 11:
                note(f"{width}px", f"typography below floor: {typo}")
            if width < 700 and typo["h1Px"] is not None and typo["h1Px"] < 24:
                note(f"{width}px", f"h1 too small on mobile: {typo['h1Px']}px")

            page.locator(".brand").click()
            targets = page.evaluate(TARGETS_JS)
            if targets:
                note(f"{width}px", f"small touch targets: {targets}")
            page.keyboard.press("Tab")
            focus = page.evaluate("""() => { const e = document.activeElement, cs = getComputedStyle(e);
              return {tag: e.tagName, id: e.id, outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth}; }""")
            if focus["outlineStyle"] == "none" or focus["outlineWidth"] in ("0px", ""):
                note(f"{width}px", f"focus indicator missing: {focus}")

            # Hindi rendering: English starts by default; the persistent switch must
            # translate static copy and dynamic engine output, with a Devanagari fallback.
            page.locator("#langToggle").select_option("hi")
            lang = page.evaluate("document.documentElement.lang")
            typo = page.evaluate(TYPO_JS)
            if lang != "hi" or "Devanagari" not in typo["fontFamily"]:
                note(f"{width}px", f"Hindi switch failed: lang={lang}, font={typo['fontFamily']!r}")
            page.locator(".brand").click()
            page.locator("#toIntake").click()
            hi_text = page.locator("#toQuestions").inner_text()
            if "आगे" not in hi_text:
                note(f"{width}px", f"Hindi static copy missing: {hi_text!r}")
            page.locator('[data-intake-mode="manual"]').click()
            page.locator("#useSample").click()
            page.locator("#toQuestions").click()
            page.locator("#toWorkspace").click()
            hi_verdict = page.locator("#verdict").inner_text()
            if not any("\u0900" <= ch <= "\u097f" for ch in hi_verdict):
                note(f"{width}px", f"Hindi dynamic verdict missing: {hi_verdict!r}")
            page.locator("#langToggle").select_option("en")
            if page.evaluate("document.documentElement.lang") != "en":
                note(f"{width}px", "English toggle did not restore html lang")

            # Loading, error and empty states on the intake screen.
            page.locator(".brand").click()
            page.locator("#toIntake").click()
            png = ART / "synthetic-upload.png"
            if not png.exists():
                from PIL import Image, ImageDraw
                img = Image.new("RGB", (420, 180), "white")
                ImageDraw.Draw(img).text((12, 12), "SYNTHETIC UPLOAD", fill="black")
                img.save(png)
            page.locator("#screenshotFile").set_input_files(str(png))
            page.wait_for_timeout(100)
            loading = page.evaluate("""() => { document.querySelector('#extractFields').click();
              return document.querySelector('#uploadStatus').textContent; }""")
            if "स्थानीय" not in loading and "locally" not in loading:
                note(f"{width}px", f"loading state not visible synchronously: {loading!r}")
            page.wait_for_timeout(100)
            no_model = page.locator("#uploadStatus").inner_text()
            if "मॉडल" not in no_model and "model" not in no_model:
                note(f"{width}px", f"no-model state missing model explanation: {no_model!r}")
            bad = ART / "invalid-upload.txt"
            bad.write_text("not an image", encoding="utf-8")
            page.locator("#screenshotFile").set_input_files(str(bad))
            page.wait_for_timeout(100)
            error = page.locator("#uploadStatus").inner_text()
            if not error.strip():
                note(f"{width}px", "invalid upload produced no error message")
            page.locator('[data-intake-mode="manual"]').click()
            page.locator("#inAmount").fill("")
            page.locator("#toQuestions").click()
            if not page.locator("#intakeError").is_visible():
                note(f"{width}px", "missing intake facts produced no visible error")
            page.locator("#useSample").click()
            page.locator("#toQuestions").click()
            page.locator("#toWorkspace").click()
            page.locator('#wsNav [data-module="bank"]').click()
            page.locator("#analyseReply").click()
            if not page.locator("#bankReplyOut").inner_text().strip():
                note(f"{width}px", "empty bank reply produced no empty state")
            report["viewports"][str(width)] = {"steps": steps, "contrast": contrast, "typography": typo,
                "small_targets": targets, "focus": focus, "states": {"loading": loading, "no_model": no_model,
                "error": error}}
            if width == 390:
                path = SHOTS / "ui-390-error-states.png"
                page.screenshot(path=str(path), full_page=True)
            ctx.close()
        browser.close()

    (ART / "ui_audit.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"ui audit: {len(issues)} issues; report at artifacts/ui_audit.json")
    for item in issues:
        print(f"- {item['area']}: {item['issue']}")
    return 0 if not issues else 1


if __name__ == "__main__":
    raise SystemExit(main())
