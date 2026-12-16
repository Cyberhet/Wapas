"""Exercise the local-only call sheet, estimate alignment and footer on both layouts."""
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from dev_server import serve


def run():
    server = serve()
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    origin = f"http://127.0.0.1:{server.server_port}"
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for width, language in [(1440, "en"), (320, "hi")]:
                context = browser.new_context(viewport={"width": width, "height": 900},
                                              permissions=["clipboard-read", "clipboard-write"],
                                              reduced_motion="reduce")
                page = context.new_page()
                page.goto(origin + "/#recoveryScene", wait_until="networkidle")
                expect(page.locator("#sceneTitle")).to_be_in_viewport()
                if language == "hi":
                    page.locator("#langToggle").select_option("hi")
                for selector in [".scene-heading", ".scene-read", ".scene-steps"]:
                    box = page.locator(selector).bounding_box()
                    assert abs(box["x"] + box["width"] / 2 - width / 2) < 2, selector
                page.locator('.footer-links a[href="#bankDesk"]').click()
                reason = page.locator("#bankReason")
                scripts = set()
                for choice in ["unknown", "tricked", "follow"]:
                    reason.select_option(choice)
                    scripts.add(page.locator("#bankWords").inner_text())
                assert len(scripts) == 3 and all(scripts)
                page.locator("#bankLog summary").click()
                page.locator("#bankRef").fill("DEMO-431")
                page.locator("#bankFollow").fill("2027-01-19")
                page.locator("#bankCopy").click()
                expect(page.locator("#bankStatus")).to_contain_text("कॉपी हो गए" if language == "hi" else "copied")
                copied = page.evaluate("navigator.clipboard.readText()")
                with page.expect_download() as pending:
                    page.locator("#bankDownload").click()
                download = pending.value
                assert download.suggested_filename == "wapas-bank-call.txt"
                sheet = Path(download.path()).read_text().strip()
                assert sheet == copied.strip()
                assert "DEMO-431" in sheet and "2027-01-19" in sheet and page.locator("#bankWords").inner_text() in sheet
                page.reload()
                expect(page.locator("#bankRef")).to_have_value("")
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.locator('.footer-base [data-go="privacy"]').click()
                expect(page.locator("#screen-privacy")).to_be_visible()
                if width > 1000:
                    page.locator('.main-nav a[href="#how"]').click()
                    expect(page.locator("#how")).to_be_in_viewport()
                context.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
    print("Bank call, copy, download, language, navigation and centered layout checks passed.")


if __name__ == "__main__":
    run()
