"""The landing page must render identically from styles.css alone (what is painted before
rest.css arrives) and with both stylesheets. Scripts are off, as they are before first paint.
Also checks the emergency controls are visible and usable from the critical styles alone."""
import os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("WAPAS_PREVIEW_URL")
if not BASE:   # like the other browser suites, test this checkout, not whatever is running on 8765
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    from dev_server import serve
    server = serve(0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    BASE = f"http://127.0.0.1:{server.server_port}"
BASE = BASE.rstrip("/") + "/"
issues = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (320, 360, 768, 1440):
        shots = {}
        for mode in ("critical", "full"):
            ctx = b.new_context(java_script_enabled=False, viewport={"width": w, "height": 900})
            pg = ctx.new_page()
            if mode == "critical":
                pg.route("**/rest.css*", lambda r: r.fulfill(status=200, content_type="text/css", body=""))
            pg.goto(BASE, wait_until="load")
            shots[mode] = pg.screenshot(full_page=True, animations="disabled")
            if mode == "critical":
                call = pg.locator('a[href="tel:1930"]').first
                box = call.bounding_box()
                if not call.is_visible() or not box or box["height"] < 40 or box["y"] > 900:
                    issues.append(f"{w}px: Call 1930 not visible and tappable above the fold from critical CSS ({box})")
                if not any(l.is_visible() for l in pg.locator('a[href^="https://cybercrime.gov.in"]').all()):
                    issues.append(f"{w}px: online report link not visible from critical CSS")
            ctx.close()
        if shots["critical"] != shots["full"]:
            issues.append(f"{w}px: landing differs between critical-only and full styles")
    # Offline emergency card: static, bilingual, no scripts, nothing personal, downloadable from the landing with scripts off.
    ctx = b.new_context(java_script_enabled=False, viewport={"width": 360, "height": 740}); pg = ctx.new_page()
    r = pg.request.get(BASE + "emergency.html"); html = r.text()
    if r.status != 200 or "tel:1930" not in html or "1930 पर कॉल करें" not in html or "<script" in html.lower():
        issues.append("emergency card missing, not bilingual, or contains scripts")
    pg.goto(BASE, wait_until="load")
    if not any(l.is_visible() for l in pg.locator('a[href="./emergency.html"][download]').all()):
        issues.append("emergency card link not visible with scripts off")
    ctx.close()
    b.close()
for i in issues: print("ISSUE", i)
print(f"critical css: {len(issues)} issues")
sys.exit(1 if issues else 0)
