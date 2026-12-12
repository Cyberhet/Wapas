"""Cold-load profile: Chromium (Playwright), 360x740 mobile viewport, CDP network 400 ms RTT,
400 kbit/s down/up, CPU throttled 4x, empty cache, no compression (like production today).
Metrics (median of N runs):
- call1930_painted_s: when the top Call 1930 link was actually painted (Element Timing on
  a.em-call[elementtiming=call1930]). It is a plain tel: link, so it is usable from that moment;
  usable_check confirms nothing covers it (elementFromPoint at its centre).
- fcp_s, lcp_s; cls: layout shift before any input; initial_kb: bytes finished by first paint;
  bytes_kb: everything until network idle; guide_open_s: #toGuide opens the guide (scripts ready).
Use WAPAS_GZIP=1 on the dev server to simulate API Gateway compression."""
import json, statistics, sys, time
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765/"
N = int(sys.argv[2]) if len(sys.argv) > 2 else 3
runs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for _ in range(N):
        ctx = b.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); cdp = ctx.new_cdp_session(pg)
        cdp.send("Network.enable"); cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
        cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 400, "downloadThroughput": 50000, "uploadThroughput": 50000})
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        pg.add_init_script("""window.__perf={cls:0,lcp:0,call:null};
          new PerformanceObserver(l=>{for(const e of l.getEntries()) if(!e.hadRecentInput) __perf.cls+=e.value}).observe({type:'layout-shift',buffered:true});
          new PerformanceObserver(l=>{for(const e of l.getEntries()) __perf.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
          new PerformanceObserver(l=>{for(const e of l.getEntries()) if(e.identifier==='call1930'&&__perf.call===null) __perf.call=e.renderTime||e.loadTime}).observe({type:'element',buffered:true});""")
        t0 = time.time()
        pg.goto(URL, wait_until="commit")
        pg.wait_for_selector("a[href='tel:1930']", state="visible", timeout=120000); call = time.time() - t0
        pg.wait_for_function("document.querySelector('#langToggle') && document.documentElement.dataset.ready !== undefined || window.__wapasReady || document.querySelector('#toGuide')?.onclick !== undefined", timeout=120000)
        pg.wait_for_load_state("load", timeout=180000); load = time.time() - t0
        pg.wait_for_timeout(500)
        before = pg.evaluate("({...__perf, usable: (()=>{const a=document.querySelector('a.em-call');const r=a.getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!e&&a.contains(e)})()})")
        # interactive: clicking Tell us what happened shows the guide textarea
        pg.click("#toGuide"); pg.wait_for_selector("#guideText", state="visible", timeout=120000); inter = time.time() - t0
        pg.wait_for_load_state("networkidle", timeout=180000)
        fcp = pg.evaluate("(performance.getEntriesByName('first-contentful-paint')[0]||{}).startTime||null")
        res = pg.evaluate("performance.getEntriesByType('resource').map(e=>({n:e.name.split('/').pop(),b:e.transferSize,s:Math.round(e.startTime)}))")
        nav = pg.evaluate("performance.getEntriesByType('navigation')[0].transferSize")
        ends = pg.evaluate("performance.getEntriesByType('resource').map(e=>({b:e.transferSize,end:e.responseEnd}))")
        initial = nav + sum(r["b"] for r in ends if r["end"] <= fcp)
        runs.append({"initial_kb": round(initial / 1024), "call1930_painted_s": round((before["call"] or 0) / 1000, 2), "usable_check": before["usable"],
                     "lcp_s": round(before["lcp"] / 1000, 2), "cls": round(before["cls"], 4),
                     "bytes_kb": round((nav + sum(r["b"] for r in res)) / 1024), "fcp_s": round(fcp / 1000, 2), "call1930_visible_s": round(call, 2), "load_s": round(load, 2), "guide_open_s": round(inter, 2), "requests": len(res) + 1, "res": res})
        ctx.close()
    b.close()
med = {k: statistics.median(r[k] for r in runs) for k in ("initial_kb", "bytes_kb", "fcp_s", "call1930_painted_s", "lcp_s", "cls", "load_s", "guide_open_s", "requests")}
med["usable_check"] = all(r["usable_check"] for r in runs)
print(json.dumps(med))
print(json.dumps(sorted(runs[0]["res"], key=lambda r: -r["b"])[:20]))
