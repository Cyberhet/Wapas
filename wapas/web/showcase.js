/* Homepage interactive demo: one scam message followed across the Android app, the W.A.P.A.S. Network
   and the Chrome extension, ending on the dashboard and the recovery case.
   - The message and link checks call the real rule-based service (./v1/analyze/*). Only the bundled
     synthetic samples are sent; nothing is reported or stored.
   - The network step is a local simulation. It never calls the report endpoint and shares nothing. */

const SMS_EN = "Your SBI KYC is expiring. Update now at https://sbi-kyc-update.example/login or your account will be blocked. Share the OTP with our officer.";
const SMS_HI = "आपके SBI खाते की KYC समाप्त होने वाली है। https://sbi-kyc-update.example/login पर अभी अपडेट करें, वरना खाता बंद हो जाएगा। हमारे अधिकारी को OTP बताएँ।";
const LINK = "https://sbi-kyc-update.example/login";
const LINK_SHOWN = "sbi-kyc-update.example/login";
// Mirrors the backend thresholds: 1 account unverified, 2 separate accounts suspicious (shared to devices), 3 high risk.
const STATUS_FOR = ["no_known_reports", "unverified_report", "suspicious", "high_risk"];
const LEVELS = ["high", "medium", "low", "none_found"];

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reduced() ? Math.min(ms, 60) : ms));
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function initShowcase(translate) {
  const demo = document.getElementById("product-demo");
  if (!demo) return () => {};
  const tabs = [...demo.querySelectorAll('[role="tab"]')];
  const panels = [...demo.querySelectorAll("[data-demo-panel]")];
  const panel = (name) => demo.querySelector(`[data-demo-panel="${name}"]`);
  const phone = demo.querySelector(".wx-demo-phone");
  const browser = demo.querySelector(".wx-demo-browser");
  const net = demo.querySelector(".wx-net");
  const autoplayBtn = document.getElementById("wxAutoplay");
  const t = (key, vars = {}) => translate(key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
  const hindi = () => document.documentElement.lang === "hi";

  const state = { message: null, url: null, reports: 0, opened: false, story: 0, current: 0 };

  /* ---------- tabs ---------- */
  function select(index, { focus = false, user = false } = {}) {
    if (user) stopStory();
    state.current = index;
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      tab.classList.toggle("wx-done", i < index);
      panels[i].hidden = !on;
    });
    demo.dataset.step = String(index);
    if (focus) tabs[index].focus();
    if (panels[index].dataset.demoPanel === "web") playFeed();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(i, { user: true }));
    tab.addEventListener("keydown", (event) => {
      const next = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length,
        ArrowDown: (i + 1) % tabs.length, ArrowUp: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next, { focus: true, user: true });
    });
  });
  demo.querySelectorAll("[data-next]").forEach((b) => b.addEventListener("click", () => {
    const to = Number(b.dataset.next);
    select(to, { user: true });
    tabs[to].focus({ preventScroll: true });
  }));

  /* ---------- the rule-based service ---------- */
  async function analyze(route, body) {
    const response = await fetch(`./v1/analyze/${route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error("check failed");
    const data = await response.json();
    if (!data.risk || !Array.isArray(data.signals)) throw new Error("result missing");
    return data;
  }
  const levelOf = (r) => (LEVELS.includes(r?.risk?.level) ? r.risk.level : "unknown");
  const signalText = (s) => (hindi() ? s.label_hi : s.label) || s.label;

  /* ---------- 01 · Android ---------- */
  const androidBtn = panel("android").querySelector("[data-demo-check]");
  function paintMessage() {
    const box = panel("android").querySelector(".showcase-result");
    const r = state.message;
    if (!r) { box.hidden = true; return; }
    box.hidden = false;
    box.replaceChildren();
    if (r.loading || r.failed) {
      box.removeAttribute("data-level");
      const p = el("p", "wx-res-wait");
      if (r.loading) p.append(el("span", "wx-spin"));
      p.append(t(r.loading ? "showcase.running" : "showcase.unavailable"));
      box.append(p);
      return;
    }
    const level = levelOf(r);
    box.dataset.level = level;
    const score = Math.max(0, Math.min(100, Number(r.risk.score) || 0));
    const top = el("div", "wx-res-top");
    const gauge = el("div", "wx-gauge");
    gauge.style.setProperty("--v", String(score));
    gauge.append(el("span", "", String(score)));
    const head = el("div", "wx-res-head");
    head.append(el("strong", "wx-res-level", t(`showcase.risk.${level}`)), el("small", "", t("wx.rule")));
    top.append(gauge, head);
    box.append(top);
    if (r.signals.length) {
      box.append(el("p", "wx-res-h", t("wx.phone.found")));
      const ul = el("ul", "wx-res-signals");
      r.signals.slice(0, 4).forEach((s, i) => {
        const li = el("li", "", signalText(s));
        li.style.setProperty("--i", String(i));
        ul.append(li);
      });
      box.append(ul);
    }
    const domains = (r.indicators || []).filter((x) => x.type === "domain");
    if (domains.length) {
      box.append(el("p", "wx-res-h", t("wx.phone.links")));
      for (const d of domains.slice(0, 2)) {
        const row = el("p", "wx-res-link");
        const v = el("code", "", d.value);
        v.dir = "ltr";
        row.append(v, el("span", `wx-st wx-st-${d.status}`, t(`wx.status.${STATUS_FOR.includes(d.status) ? d.status : "no_known_reports"}`)));
        box.append(row);
      }
    }
  }
  async function checkMessage() {
    if (androidBtn.disabled) return;
    androidBtn.disabled = true;
    phone.dataset.phoneState = "share";
    await wait(650);
    phone.dataset.phoneState = "app";
    state.message = { loading: true };
    paintMessage();
    try {
      const [data] = await Promise.all([analyze("message", { text: hindi() ? SMS_HI : SMS_EN, lang: hindi() ? "hi" : "en" }), wait(700)]);
      state.message = data;
    } catch {
      state.message = { failed: true };
    } finally {
      androidBtn.disabled = false;
      paintMessage();
      panel("android").querySelector("[data-next]").hidden = !!state.message.failed;
    }
  }
  androidBtn.addEventListener("click", () => { stopStoryIfUser(); void checkMessage(); });

  /* ---------- 02 · Network simulation ---------- */
  const reportBtn = document.getElementById("wxReport");
  function paintNetwork() {
    const n = state.reports;
    net.dataset.reports = String(n);
    const status = STATUS_FOR[Math.min(n, 3)];
    const s = net.querySelector(".wx-net-status");
    s.dataset.status = status;
    s.textContent = t(`wx.status.${status}`);
    document.getElementById("wxNetCount").textContent = String(n);
    panel("network").querySelectorAll(".wx-ladder li").forEach((li) => {
      li.classList.toggle("wx-on", Number(li.dataset.at) <= n);
      li.classList.toggle("wx-now", Number(li.dataset.at) === Math.min(n, 3));
    });
    reportBtn.disabled = n >= 3;
    reportBtn.querySelector("span").textContent = t(n >= 3 ? "wx.net.full" : "wx.net.add");
    panel("network").querySelector("[data-next]").hidden = n < 2;
  }
  function addReport() {
    if (state.reports >= 3) return;
    state.reports += 1;
    paintNetwork();
    const core = net.querySelector(".wx-node-core");
    core.classList.remove("wx-pulse");
    void core.offsetWidth;
    core.classList.add("wx-pulse");
  }
  reportBtn.addEventListener("click", () => { stopStoryIfUser(); addReport(); });
  document.getElementById("wxReset").addEventListener("click", () => {
    stopStoryIfUser();
    state.reports = 0;
    paintNetwork();
  });

  /* ---------- 03 · Chrome extension ---------- */
  const chromeBtn = panel("chrome").querySelector("[data-demo-check]");
  const urlEl = document.getElementById("wxUrl");
  function paintChrome() {
    const n = state.reports;
    const status = STATUS_FOR[Math.min(n, 3)];
    const st = document.getElementById("wxInterStatus");
    st.textContent = t(`wx.status.${status}`);
    st.dataset.status = status;
    const reasons = document.getElementById("wxInterReasons");
    reasons.replaceChildren();
    reasons.append(el("li", n >= 2 ? "wx-r-net" : "wx-r-muted", n >= 2 ? t("wx.chrome.reportsLine", { n }) : t("wx.chrome.noReports")));
    const rule = panel("chrome").querySelector(".showcase-result");
    const r = state.url;
    if (!r) { rule.hidden = true; return; }
    rule.hidden = false;
    if (r.loading || r.failed) {
      rule.removeAttribute("data-level");
      rule.textContent = t(r.loading ? "showcase.running" : "showcase.unavailable");
      return;
    }
    const level = levelOf(r);
    rule.dataset.level = level;
    rule.textContent = t(`showcase.risk.${level}`);
    r.signals.slice(0, 3).forEach((s) => reasons.append(el("li", "", signalText(s))));
  }
  async function openLink() {
    if (chromeBtn.disabled) return;
    chromeBtn.disabled = true;
    browser.dataset.browserState = "typing";
    urlEl.textContent = "";
    state.url = { loading: true };
    const lookup = analyze("url", { url: LINK, lang: hindi() ? "hi" : "en" }).then((d) => d, () => ({ failed: true }));
    if (reduced()) urlEl.textContent = LINK_SHOWN;
    else for (const ch of LINK_SHOWN) { urlEl.textContent += ch; await wait(26); }
    browser.dataset.browserState = "loading";
    await wait(520);
    state.url = await lookup;
    paintChrome();
    browser.dataset.browserState = "blocked";
    chromeBtn.disabled = false;
    panel("chrome").querySelector("[data-next]").hidden = false;
  }
  chromeBtn.addEventListener("click", () => { stopStoryIfUser(); void openLink(); });

  /* ---------- 04 · Dashboard ---------- */
  let feedTimer = 0;
  function playFeed() {
    const items = [...document.querySelectorAll("#wxFeed li")];
    clearTimeout(feedTimer);
    items.forEach((li) => li.classList.remove("wx-in"));
    items.forEach((li, i) => { feedTimer = setTimeout(() => li.classList.add("wx-in"), reduced() ? 0 : 260 + i * 380); });
  }

  /* ---------- the whole story, hands-free ---------- */
  // Story steps call the actions directly; a click by the person always takes over from the story.
  function stopStoryIfUser() { stopStory(); }
  function setStoryUi(on) {
    autoplayBtn.setAttribute("aria-pressed", String(on));
    autoplayBtn.querySelector("[data-i18n]").dataset.i18n = on ? "wx.lab.stop" : "wx.lab.play";
    autoplayBtn.querySelector("[data-i18n]").textContent = t(on ? "wx.lab.stop" : "wx.lab.play");
    demo.classList.toggle("wx-playing", on);
  }
  function stopStory() {
    if (!state.story) return;
    state.story = 0;
    setStoryUi(false);
  }
  async function story() {
    const run = Date.now();
    state.story = run;
    setStoryUi(true);
    const alive = () => state.story === run;
    try {
      select(0);
      await wait(500); if (!alive()) return;
      await checkMessage(); await wait(2200); if (!alive()) return;
      select(1); state.reports = 0; paintNetwork(); await wait(700);
      for (let i = 0; i < 3; i += 1) { if (!alive()) return; addReport(); await wait(1000); }
      await wait(900); if (!alive()) return;
      select(2); await wait(500); if (!alive()) return;
      await openLink(); await wait(2600); if (!alive()) return;
      select(3); await wait(2400);
    } finally {
      if (alive()) stopStory();
    }
  }
  autoplayBtn.addEventListener("click", () => {
    if (state.story) stopStory();
    else {
      demo.querySelector(".wx-steps").scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      void story();
    }
  });

  paintNetwork();
  paintChrome();
  select(0);

  return () => {
    paintMessage();
    paintNetwork();
    paintChrome();
    if (autoplayBtn) setStoryUi(!!state.story);
  };
}
