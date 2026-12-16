// End-to-end: real Chromium + unpacked extension + real W.A.P.A.S. backend.
// Usage: WAPAS_API=http://127.0.0.1:8767 node tests/e2e/e2e.mjs
// The backend must already be running (cd wapas && python3 scripts/dev_server.py 8767).
//
// The container has no route to the public internet, so https://example.com/ and the
// deterministic-risk test page are served by Playwright's request routing. A control check
// proves routing does not bypass the extension: the phish domain is routed too and must still
// be redirected to the interstitial by declarativeNetRequest.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const EXT = join(here, "..", "..", "dist", "ext");
const API = (process.env.WAPAS_API ?? "http://127.0.0.1:8767").replace(/\/$/, "");
const contract = JSON.parse(readFileSync(join(here, "..", "..", "..", "..", "packages", "contracts", "network.json"), "utf8"));
const PHISH = contract.demo.phish_url; // https://sbi-kyc-update.example/login
const PHISH_DOMAIN = contract.demo.phish_domain;
const LEGIT = contract.demo.legit_url; // https://example.com/
const RISKY = "https://sbi.co.in.verify-account.xyz/login"; // deterministic high, not in the network
const CHROME = process.env.CHROME_PATH
  ?? ["/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"].find((p) => existsSync(p));

let passed = 0;
const results = [];
async function step(name, fn) {
  try {
    await fn();
    passed++;
    results.push(`ok   ${name}`);
    console.log(`ok   ${name}`);
  } catch (e) {
    results.push(`FAIL ${name}: ${e.message}`);
    console.log(`FAIL ${name}\n${e.stack}`);
    throw e;
  }
}

async function api(method, path, body, token, extra = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

const stub = (title, body) => `<!doctype html><html><head><title>${title}</title></head><body>${body}</body></html>`;

async function main() {
  assert.ok(existsSync(join(EXT, "manifest.json")), "run npm run build first");
  const ping = await api("GET", "/health").catch(() => null);
  assert.ok(ping && ping.status === 200, `backend not reachable at ${API}`);

  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "wapas-ext-")), {
    executablePath: CHROME,
    headless: false,
    // RISKY is a real-looking domain that started resolving on the public internet (Dec 2026). Never contact it:
    // the browser treats it as non-existent, so the test is hermetic and the result does not depend on the network.
    args: ["--headless=new", `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, "--no-first-run",
      `--host-resolver-rules=MAP ${new URL(RISKY).hostname} ~NOTFOUND`],
  });
  try {
    await ctx.route(/^https:\/\/(example\.com|sbi\.co\.in\.verify-account\.xyz|sbi-kyc-update\.example)\//, (route) => {
      const u = new URL(route.request().url());
      if (u.hostname === "example.com" && u.pathname === "/links") {
        return route.fulfill({ contentType: "text/html", body: stub("Links", `<h1>Links</h1><p style="margin:40px">
          <a id="fake" href="https://kyc-refund-help.example/verify">www.onlinesbi.sbi</a> ·
          <a id="phish" href="${PHISH}">Update KYC</a> ·
          <a id="fine" href="https://example.com/about">example.com/about</a></p>`) });
      }
      if (u.hostname === "example.com") return route.fulfill({ contentType: "text/html", body: stub("Example Domain", "<h1>Example Domain</h1>") });
      return route.fulfill({
        contentType: "text/html",
        body: stub("Login", `<h1>Bank login</h1><form id=f action="/done"><input name=user><input type=password id=pw name=pw><button id=go>Login</button></form>`),
      });
    });

    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent("serviceworker");
    const extId = new URL(sw.url()).host;
    const extUrl = (p) => `chrome-extension://${extId}/${p}`;
    const swEval = (fn, arg) => sw.evaluate(fn, arg);
    const sendMsg = (msg) => swEval(async (m) => {
      // Re-enter the router the same way pages do.
      return await new Promise((resolve) => chrome.runtime.sendMessage(m, resolve));
    }, msg);
    void sendMsg;

    // --- Options: point the extension at the test backend ---
    await step("options page sets API base URL and syncs (needs account → honest state)", async () => {
      const page = await ctx.newPage();
      await page.goto(extUrl("options.html"));
      await page.fill("#api-base", API);
      await page.click("#server-form button[type=submit]");
      await page.waitForFunction(() => document.querySelector("#server-msg")?.textContent?.length > 0);
      const st = await swEval(async () => (await chrome.storage.local.get(["settings", "feed"])));
      assert.equal(st.settings.apiBase, API);
      assert.equal(st.feed.last_error, "needs_account");
      await page.close();
    });

    // --- Network: 3 independent accounts report the demo phish URL → high_risk ---
    const accounts = [];
    await step("3 accounts report the demo phish URL → domain becomes high_risk", async () => {
      for (const p of ["web", "android", "web"]) {
        const r = await api("POST", "/v1/accounts", { device: { platform: p, label: `e2e ${p}` } });
        assert.equal(r.status, 201);
        accounts.push(r.data);
      }
      for (const a of accounts) {
        const r = await api("POST", "/v1/reports", { indicator: { type: "url", value: PHISH }, category: "fake_kyc", source_platform: "web" },
          a.device_token, { "idempotency-key": crypto.randomUUID() });
        assert.ok([200, 201].includes(r.status), JSON.stringify(r.data));
      }
      const look = await api("GET", `/v1/indicators/lookup?type=domain&value=${PHISH_DOMAIN}`);
      assert.equal(look.data.status, "high_risk");
    });

    // --- Popup: pair with a code made on "the website" (account 0) ---
    await step("popup pairing with a code → feed syncs and DNR rule installed", async () => {
      const code = await api("POST", "/v1/devices/pair-codes", null, accounts[0].device_token);
      assert.equal(code.status, 201);
      const page = await ctx.newPage();
      await page.goto(extUrl(`popup.html?url=${encodeURIComponent(LEGIT)}`));
      await page.waitForSelector("#unpaired:not([hidden])");
      await page.fill("#pair-code", code.data.code);
      await page.click("#pair-form button[type=submit]");
      await page.waitForSelector("#paired:not([hidden])");
      assert.equal(await page.textContent("#account-id"), accounts[0].account_id);
      await page.click("#sync-now");
      await page.waitForFunction(() => /\b[1-9]\d* /.test(document.querySelector("#sync")?.textContent ?? ""));
      const rules = await swEval(() => chrome.declarativeNetRequest.getDynamicRules());
      assert.ok(rules.some((r) => (r.condition.requestDomains ?? []).includes("sbi-kyc-update.example")), JSON.stringify(rules));
      assert.ok(!rules.some((r) => (r.condition.requestDomains ?? []).includes("example.com")));
      // Popup status for example.com: live lookup, never "safe"
      await page.reload();
      await page.waitForSelector("#site-status .badge");
      const badge = await page.textContent("#site-status .badge");
      assert.ok(/No known reports|Unknown/.test(badge), badge);
      assert.match(await page.textContent("#site-note"), /does not mean it is safe/);
      await page.close();
    });

    const tab = await ctx.newPage();
    await step("navigating to the demo phish URL shows the interstitial (DNR, pre-request)", async () => {
      await tab.goto(PHISH).catch(() => {});
      await tab.waitForURL(/interstitial\.html/, { timeout: 10000 });
      assert.ok(tab.url().startsWith(extUrl("interstitial.html#")));
      assert.ok(tab.url().endsWith(PHISH), tab.url());
      await tab.waitForSelector("#status .badge");
      assert.equal((await tab.textContent("#status .badge")).trim().replace(/^\W+/, ""), "High risk");
      assert.match(await tab.textContent("#reasons"), /High risk — (?:[3-9]|\d{2,}) report/);
      assert.match(await tab.textContent("#interception"), /before it was requested/);
      assert.ok(await tab.isVisible("#override-box"));
    });

    await step("https://example.com/ loads normally (not redirected)", async () => {
      const p = await ctx.newPage();
      await p.goto(LEGIT);
      await p.waitForLoadState("domcontentloaded");
      assert.equal(p.url(), LEGIT);
      assert.equal(await p.textContent("h1"), "Example Domain");
      assert.equal(await p.$("wapas-financial-warning"), null);
      await p.close();
    });

    await step("warning_shown alert posted to the account (log_encounters on)", async () => {
      let found = null;
      for (let i = 0; i < 20 && !found; i++) {
        const r = await api("GET", "/v1/alerts", null, accounts[0].device_token);
        found = r.data.alerts.find((a) => a.kind === "warning_shown" && a.platform === "extension" && a.indicator?.value === PHISH_DOMAIN);
        if (!found) await new Promise((res) => setTimeout(res, 250));
      }
      assert.ok(found, "no warning_shown alert");
      assert.equal(found.risk_level, "high");
    });

    await step("override requires the acknowledgement, then allows this tab+domain only", async () => {
      await tab.click("#override-box summary");
      await tab.click("#continue");
      assert.match(await tab.textContent("#msg"), /Tick the box/);
      await tab.check("#understand");
      await tab.click("#continue");
      await tab.waitForURL((u) => u.hostname === PHISH_DOMAIN, { timeout: 10000 });
      assert.equal(new URL(tab.url()).pathname, "/login");
      // Same tab again: still allowed
      await tab.goto(PHISH);
      assert.equal(new URL(tab.url()).hostname, PHISH_DOMAIN);
      // Financial Intent Firewall: password field on a high_risk domain → banner
      await tab.waitForSelector("wapas-financial-warning", { state: "attached", timeout: 5000 });
      // Another tab: still blocked
      const other = await ctx.newPage();
      await other.goto(PHISH).catch(() => {});
      await other.waitForURL(/interstitial\.html/, { timeout: 10000 });
      await other.close();
    });

    await step("Financial Intent Firewall blocks the first submit and never reads field values", async () => {
      await tab.fill("#pw", "hunter2-secret");
      await tab.press("#pw", "Enter"); // the fixed banner covers the button; Enter submits the form
      await tab.waitForSelector("wapas-financial-warning", { state: "attached" });
      await tab.waitForTimeout(300);
      assert.equal(new URL(tab.url()).pathname, "/login", "first submit should be held");
      const stored = JSON.stringify(await swEval(async () => ({ l: await chrome.storage.local.get(null), s: await chrome.storage.session.get(null) })));
      assert.ok(!stored.includes("hunter2"), "field value leaked into extension storage");
    });

    await step("deterministic-high URL not in the network → interstitial via webNavigation (best-effort wording)", async () => {
      const p = await ctx.newPage();
      await p.goto(RISKY).catch(() => {});
      // The redirect can land while the failed lookup is still settling, which aborts waitForURL's own wait.
      // Poll the tab's URL instead: what matters is that the warning page ends up in this tab.
      for (const until = Date.now() + 10000; !/interstitial\.html/.test(p.url()); await p.waitForTimeout(100)) {
        if (Date.now() > until) throw new Error(`no interstitial, tab is at ${p.url()}`);
      }
      await p.waitForLoadState("domcontentloaded");
      await p.waitForSelector("#status .badge");
      assert.equal((await p.textContent("#status .badge")).trim().replace(/^\W+/, ""), "Unknown");
      assert.match(await p.textContent("#status-note"), /does not mean it is safe/);
      assert.match(await p.textContent("#reasons"), /bank or brand/);
      assert.match(await p.textContent("#interception"), /may already have received a request/);
      await p.close();
    });

    await step("report from the popup (POST /v1/reports, source_platform extension)", async () => {
      const target = `https://kyc-refund-help-${Date.now()}.example/verify`; // fresh per run
      const p = await ctx.newPage();
      await p.goto(extUrl(`popup.html?url=${encodeURIComponent(target)}`));
      await p.waitForSelector("#site-status .badge");
      await p.selectOption("#category", "fake_kyc");
      await p.click("#report");
      await p.waitForFunction(() => /Reported|already/.test(document.querySelector("#msg")?.textContent ?? ""));
      assert.match(await p.textContent("#msg"), /Reported\. Network status now: Unverified report/);
      const mine = await api("GET", "/v1/reports", null, accounts[0].device_token);
      const rep = mine.data.reports.find((r) => r.indicator.value === target);
      assert.ok(rep, JSON.stringify(mine.data));
      assert.equal(rep.source_platform, "extension");
      assert.equal(rep.category, "fake_kyc");
      // second click → duplicate, counted once
      await p.click("#report");
      await p.waitForFunction(() => /already reported/.test(document.querySelector("#msg")?.textContent ?? ""));
      await p.close();
    });

    await step("'I lost money' creates an incident with evidence and opens <web>/?incident=<id>#recover", async () => {
      const p = await ctx.newPage();
      await p.goto(extUrl(`interstitial.html#${PHISH}`));
      await p.waitForSelector("#status .badge");
      // Capture the exact URL handed to window.open (the website may rewrite its own URL after reading it).
      await p.evaluate(() => { window.open = (u) => { window.__opened = u; return null; }; });
      await p.click("#recover");
      await p.waitForFunction(() => window.__opened, null, { timeout: 10000 });
      const opened = await p.evaluate(() => window.__opened);
      const u = new URL(opened);
      assert.equal(u.origin, API);
      assert.equal(u.hash, "#recover");
      const rec = await ctx.newPage();
      const resp = await rec.goto(opened);
      assert.equal(resp.status(), 200);
      const incId = u.searchParams.get("incident");
      assert.match(incId, /^inc_/);
      const inc = await api("GET", `/v1/incidents/${incId}`, null, accounts[0].device_token);
      assert.equal(inc.status, 200);
      assert.equal(inc.data.source_platform, "extension");
      const kinds = inc.data.evidence.map((e) => e.kind).sort();
      assert.deepEqual(kinds, ["page_metadata", "url"]);
      await rec.close();
      await p.close();
    });

    await step("verified_malicious: no override offered (UI)", async () => {
      // Simulate a verified entry in the local cache (verified list is operator-curated server side).
      await swEval(async () => {
        const { feed } = await chrome.storage.local.get("feed");
        feed.items["domain|verified-bad.example"] = { type: "domain", value: "verified-bad.example", status: "verified_malicious", report_count: 0 };
        await chrome.storage.local.set({ feed });
      });
      const p = await ctx.newPage();
      await p.goto(extUrl("interstitial.html#https://verified-bad.example/"));
      await p.waitForSelector("#status .badge");
      assert.equal(await p.isVisible("#override-box"), false);
      assert.equal(await p.isVisible("#no-override"), true);
      await p.close();
    });

    await step("pause protection → no interstitial; resume → interstitial again", async () => {
      const pop = await ctx.newPage();
      await pop.goto(extUrl(`popup.html?url=${encodeURIComponent(LEGIT)}`));
      await pop.waitForSelector("#pause:not(:empty)");
      await pop.click("#pause");
      await pop.waitForFunction(() => document.body.dataset.paused === "true");
      const p = await ctx.newPage();
      await p.goto(PHISH).catch(() => {});
      await p.waitForTimeout(500);
      assert.equal(new URL(p.url()).hostname, PHISH_DOMAIN);
      await pop.click("#pause");
      await pop.waitForFunction(() => document.body.dataset.paused === "false");
      await p.goto(PHISH).catch(() => {});
      await p.waitForURL(/interstitial\.html/, { timeout: 10000 });
      await p.close();
      await pop.close();
    });

    const stats = async () => (await swEval(() => chrome.storage.local.get("stats"))).stats ?? { warnings: 0, xray: 0, reports: 0 };

    await step("Link X-ray: hovering a disguised or reported link shows the card, a plain link does not, no request sent", async () => {
      const p = await ctx.newPage();
      await p.goto("https://example.com/links");
      await p.waitForLoadState("domcontentloaded");
      const sent = [];
      p.on("request", (r) => { if (r.url().startsWith(API)) sent.push(r.url()); });
      const before = (await stats()).xray;
      await p.hover("#fine");
      await p.waitForTimeout(700);
      assert.equal((await stats()).xray, before, "plain link should not be flagged");
      await p.hover("#fake"); // text names onlinesbi.sbi, link opens another site
      await p.waitForSelector("wapas-link-xray", { state: "attached", timeout: 5000 });
      for (let i = 0; i < 20 && (await stats()).xray === before; i++) await p.waitForTimeout(100);
      assert.equal((await stats()).xray, before + 1);
      await p.hover("#phish"); // high_risk in the network cache
      for (let i = 0; i < 20 && (await stats()).xray === before + 1; i++) await p.waitForTimeout(100);
      assert.equal((await stats()).xray, before + 2);
      assert.deepEqual(sent, [], "Link X-ray must not contact the server");
      await p.close();
    });

    await step("message scanner: rule-based result for a pasted SMS (POST /v1/analyze/message)", async () => {
      const p = await ctx.newPage();
      await p.goto(extUrl(`popup.html?url=${encodeURIComponent(LEGIT)}`));
      await p.click("#tab-scan");
      assert.ok(await p.isVisible("#panel-scan"));
      await p.click("#scan-sample");
      await p.waitForSelector(".scan-head .badge", { timeout: 10000 });
      assert.match(await p.textContent(".scan-head .badge"), /High/);
      assert.match(await p.textContent("#scan-out"), /OTP/);
      assert.match(await p.textContent("#scan-out"), /Rule-based · not AI/);
      await p.close();
    });

    await step("right-click check: a selection handed over in session storage opens the scanner", async () => {
      await swEval(() => chrome.storage.session.set({ pendingCheck: { kind: "text", value: "Your electricity will be cut tonight. Pay now at http://bescom-bill-pay.xyz or share OTP" } }));
      const p = await ctx.newPage();
      await p.goto(extUrl("popup.html?pending=1"));
      await p.waitForSelector(".scan-head .badge", { timeout: 10000 });
      assert.ok(await p.isVisible("#panel-scan"));
      assert.equal((await swEval(() => chrome.storage.session.get("pendingCheck"))).pendingCheck, undefined, "hand-over is consumed");
      await p.close();
    });

    await step("golden hour: timer starts, the toolbar badge counts minutes, steps persist, stop clears it", async () => {
      const p = await ctx.newPage();
      await p.goto(extUrl(`popup.html?url=${encodeURIComponent(LEGIT)}`));
      await p.click("#tab-gold");
      await p.selectOption("#gold-ago", "15");
      await p.click("#gold-go");
      await p.waitForSelector("#gold-run:not([hidden])");
      assert.match(await swEval(() => chrome.action.getBadgeText({})), /^1[56]m$/);
      assert.match(await p.textContent("#gold-time"), /^00:1[56]:\d\d$/);
      await p.check("#gold-steps input[data-step=s1]");
      await p.waitForFunction(() => /^1 of 5/.test(document.querySelector("#gold-count")?.textContent ?? ""));
      assert.equal((await swEval(() => chrome.storage.local.get("golden"))).golden.steps.s1, true);
      await p.click("#gold-stop");
      await p.waitForSelector("#gold-start:not([hidden])");
      assert.equal(await swEval(() => chrome.action.getBadgeText({})), "");
      await p.close();
    });

    await step("language switch: Hindi in the popup and the warning page without restarting Chrome", async () => {
      const p = await ctx.newPage();
      await p.goto(extUrl(`popup.html?url=${encodeURIComponent(LEGIT)}`));
      await p.waitForSelector("#protection:not(:empty)");
      await p.selectOption("#lang", "hi");
      await p.waitForFunction(() => document.querySelector("#protection")?.textContent === "सुरक्षा चालू");
      const w = await ctx.newPage();
      await w.goto(extUrl(`interstitial.html#${PHISH}`));
      await w.waitForSelector("#status .badge");
      assert.equal((await w.textContent("#title")).trim(), "रुकिए: यह साइट धोखाधड़ी हो सकती है");
      assert.equal(await w.getAttribute("html", "lang"), "hi");
      await p.selectOption("#lang", "auto");
      await p.waitForFunction(() => document.querySelector("#protection")?.textContent === "Protection on");
      await w.close();
      await p.close();
    });

    await step("on-device counters reflect real warnings and reports", async () => {
      const s = await stats();
      assert.ok(s.warnings >= 3, JSON.stringify(s));
      assert.ok(s.reports >= 1, JSON.stringify(s));
      const p = await ctx.newPage();
      await p.goto(extUrl(`popup.html?url=${encodeURIComponent(LEGIT)}`));
      await p.waitForFunction((n) => document.querySelector("#stat-warnings")?.textContent === String(n), s.warnings);
      await p.close();
    });

    await step("privacy centre: log_encounters off is saved to the server; devices list; logout", async () => {
      const p = await ctx.newPage();
      await p.goto(extUrl("options.html"));
      await p.waitForSelector("#privacy-form:not([hidden])");
      await p.waitForSelector("#devices li");
      assert.ok((await p.textContent("#devices")).includes("this browser"));
      await p.uncheck("#log-encounters");
      await p.waitForFunction(() => document.querySelector("#privacy-msg")?.textContent === "Saved.");
      const priv = await api("GET", "/v1/privacy", null, accounts[0].device_token);
      assert.equal(priv.data.log_encounters, false);
      await p.click("#clear-cache");
      await p.waitForFunction(() => /^0 reported/.test(document.querySelector("#cache-info")?.textContent ?? ""));
      const rules = await swEval(() => chrome.declarativeNetRequest.getDynamicRules());
      assert.equal(rules.length, 0);
      // Refill the cache so logout must clear actual data and active rules.
      const feed = await p.evaluate(async () =>
        new Promise((resolve) => chrome.runtime.sendMessage({ type: "sync", full: true }, resolve)));
      assert.ok(feed.ok);
      assert.ok((await swEval(() => chrome.declarativeNetRequest.getDynamicRules())).length > 0);
      const logout = p.locator("#devices li", { hasText: "this browser" }).locator("button");
      await logout.click();
      await p.waitForSelector("#privacy-unpaired:not([hidden])");
      const after = await swEval(async () => ({
        rules: await chrome.declarativeNetRequest.getDynamicRules(),
        storage: await chrome.storage.local.get(["account", "feed", "lastFullSync"]),
      }));
      assert.equal(after.rules.length, 0);
      assert.equal(after.storage.account, undefined);
      assert.equal(after.storage.lastFullSync, undefined);
      assert.equal(after.storage.feed.cursor, null);
      assert.deepEqual(after.storage.feed.items, {});
      const devs = await api("GET", "/v1/devices", null, accounts[0].device_token);
      assert.ok(!devs.data.devices.some((d) => d.platform === "extension"), "extension device not revoked");
      await p.close();
    });
  } finally {
    await ctx.close();
  }
  console.log(`\nE2E: ${passed} passed, 0 failed`);
}

main().catch((e) => {
  console.error(`\nE2E FAILED after ${passed} passing steps: ${e.message}`);
  process.exit(1);
});
