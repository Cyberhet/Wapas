import { $, applyI18n, errorText, fmtTime, hostXray, initLang, send, severity, statusBadge, t } from "./ui.ts";
import { lang, resolveLang, setLang } from "./lib/i18n.ts";

let tabUrl = "";
let tabTitle = "";
let webBase = "";
let goldTick = 0;
let lastScan: any = null;

function msg(text: string, error = false): void {
  const el = $("#msg");
  el.textContent = text;
  el.className = error ? "msg error" : "msg";
}

function countUp(el: HTMLElement, to: number): void {
  const from = Number(el.dataset.v ?? 0);
  el.dataset.v = String(to);
  if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.textContent = String(to);
    return;
  }
  const t0 = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / 700);
    el.textContent = String(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- state (hero, account)
async function renderState(): Promise<any> {
  const st = await send<any>({ type: "getState" });
  const paused = st.settings.paused;
  document.body.dataset.paused = String(paused);
  $("#protection").textContent = paused ? t("protection_paused") : t("protection_on");
  $("#pause").textContent = paused ? t("btn_resume") : t("btn_pause");
  const f = st.feed;
  let sync = t("sync_last", [fmtTime(f.last_sync_at), String(f.count)]);
  if (f.last_error === "offline") sync = `${t("sync_offline")} ${t("sync_cached", fmtTime(f.generated_at))}`;
  else if (f.last_error === "needs_account") sync = t("sync_needs_account");
  else if (f.last_error === "unauthorized") sync = t("sync_unauthorized");
  else if (f.last_error) sync = `${t("sync_failed")} (${f.last_error})`;
  if (paused) sync = `${t("paused_note")} ${sync}`;
  $("#sync").textContent = sync;
  $("#sync").dataset.error = f.last_error ?? "";
  $("#paired").hidden = !st.account;
  $("#unpaired").hidden = !!st.account;
  if (st.account) $("#account-id").textContent = st.account.account_id;
  webBase = st.webBase;
  ($("#dashboard") as HTMLAnchorElement).href = `${st.webBase}/network`;
  countUp($("#stat-warnings"), st.stats?.warnings ?? 0);
  countUp($("#stat-xray"), st.stats?.xray ?? 0);
  countUp($("#stat-reports"), st.stats?.reports ?? 0);
  ($("#lang") as HTMLSelectElement).value = st.settings.lang ?? "auto";
  renderGolden(st.golden);
  return st;
}

// ---------------------------------------------------------------- this site
async function renderSite(): Promise<void> {
  const site = $("#site");
  if (!/^https?:\/\//i.test(tabUrl)) {
    $("#site-domain").textContent = t("site_not_web");
    $("#site-status").replaceChildren();
    $("#site-level").replaceChildren();
    $("#verdict").textContent = "";
    $("#site-actions").hidden = true;
    site.dataset.sev = "none";
    return;
  }
  const a = await send<any>({ type: "assess", url: tabUrl, live: true });
  const host = a.heuristics?.host || a.domain || tabUrl;
  $("#site-domain").replaceChildren(hostXray(host));
  const live = a.live as any;
  // Live lookup is authoritative when available; otherwise show the cached status and say so.
  const status: string = live?.status ?? a.status;
  const level: string = a.heuristics.level;
  const sev = severity(status, level);
  site.dataset.status = status;
  site.dataset.sev = String(sev);
  $("#verdict").textContent = t(`verdict_${sev}`);
  // The gauge: 0 → far left, 4 → far right.
  const frac = [0.08, 0.3, 0.52, 0.74, 0.96][sev];
  requestAnimationFrame(() => {
    $("#g-fill").style.strokeDasharray = `${frac * 100} 100`;
    $("#needle").style.transform = `rotate(${-90 + frac * 180}deg)`;
  });
  $("#site-status").replaceChildren(statusBadge(status));
  $("#site-source").textContent = live ? t("source_live") : `${t("source_cache")}${a.liveError === "offline" ? ` — ${t("sync_offline")}` : ""}`;
  // The server explains in English only; in Hindi, say the same from the bilingual strings.
  const explain = live && lang() === "hi" && live.report_count
    ? t("reason_network", [t(`status_${status}`), String(live.independent_reporters ?? live.report_count)])
    : (live?.explanation ?? "");
  $("#site-note").textContent = status === "unknown" || status === "no_known_reports" ? t("note_not_safe") : explain;
  $("#site-level").replaceChildren(statusBadge(level, "level"));
  const ul = $("#site-signals");
  ul.replaceChildren(...a.heuristics.signals.map((s: any, i: number) => {
    const li = document.createElement("li");
    li.textContent = t(`signal_${s.id}`);
    li.style.animationDelay = `${0.08 * i}s`;
    return li;
  }));
}

// ---------------------------------------------------------------- tabs
const TABS = ["site", "scan", "gold"] as const;
function selectTab(name: (typeof TABS)[number], focus = false): void {
  for (const n of TABS) {
    const tab = $(`#tab-${n}`);
    const on = n === name;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
    $(`#panel-${n}`).hidden = !on;
    if (on && focus) tab.focus();
  }
  document.body.dataset.tab = name;
  const tab = $(`#tab-${name}`);
  const ink = document.querySelector<HTMLElement>(".tab-ink");
  if (ink) {
    ink.style.width = `${tab.offsetWidth}px`;
    ink.style.transform = `translateX(${tab.offsetLeft}px)`;
  }
}
for (const n of TABS) $(`#tab-${n}`).addEventListener("click", () => selectTab(n));
$(".tabs").addEventListener("keydown", (e) => {
  const i = TABS.indexOf(document.body.dataset.tab as any);
  const k = (e as KeyboardEvent).key;
  const next = k === "ArrowRight" ? (i + 1) % 3 : k === "ArrowLeft" ? (i + 2) % 3 : k === "Home" ? 0 : k === "End" ? 2 : -1;
  if (next < 0) return;
  e.preventDefault();
  selectTab(TABS[next], true);
});

// ---------------------------------------------------------------- message scanner
function renderScan(r: any): void {
  lastScan = r;
  const out = $("#scan-out");
  out.replaceChildren();
  if (!r) return;
  const hi = lang() === "hi";
  const level: string = r.risk?.level ?? "none_found";
  const score: number = r.risk?.score ?? 0;
  const head = document.createElement("div");
  head.className = "scan-head";
  head.dataset.level = level;
  const meter = document.createElement("div");
  meter.className = "meter";
  meter.setAttribute("role", "img");
  meter.setAttribute("aria-label", t("scan_score", String(score)));
  const bar = document.createElement("i");
  meter.append(bar);
  const sc = document.createElement("p");
  sc.className = "small";
  sc.textContent = t("scan_score", String(score));
  head.append(statusBadge(level, "level"), meter, sc);
  out.append(head);
  requestAnimationFrame(() => (bar.style.width = `${Math.max(4, score)}%`));
  const h = document.createElement("p");
  h.className = "label";
  h.textContent = t("scan_found");
  out.append(h);
  const ul = document.createElement("ul");
  ul.className = "signals";
  const sigs: any[] = r.signals ?? [];
  if (!sigs.length) {
    const li = document.createElement("li");
    li.className = "quiet";
    li.textContent = t("scan_none");
    ul.append(li);
  }
  sigs.forEach((s, i) => {
    const li = document.createElement("li");
    li.style.animationDelay = `${0.08 * i}s`;
    const b = document.createElement("b");
    b.textContent = (hi ? s.label_hi : s.label) || s.id;
    li.append(b);
    if (s.excerpt) {
      const q = document.createElement("q");
      q.textContent = s.excerpt;
      li.append(q);
    }
    ul.append(li);
  });
  out.append(ul);
  const advice: string[] = (hi ? r.advice_hi : r.advice) ?? [];
  if (advice.length) {
    const ah = document.createElement("p");
    ah.className = "label";
    ah.textContent = t("scan_do");
    const ol = document.createElement("ol");
    ol.className = "advice";
    for (const x of advice) {
      const li = document.createElement("li");
      li.textContent = x;
      ol.append(li);
    }
    out.append(ah, ol);
  }
  const d = document.createElement("p");
  d.className = "small muted";
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = t("tag_rules");
  d.append((hi ? r.disclaimer_hi : r.disclaimer) ?? "", document.createElement("br"), tag);
  out.append(d);
}

async function runScan(): Promise<void> {
  const text = ($("#scan-text") as HTMLTextAreaElement).value.trim();
  if (!text) {
    msg(t("scan_empty"), true);
    return;
  }
  msg("");
  const btn = $("#scan-go") as HTMLButtonElement;
  btn.disabled = true;
  document.body.classList.add("scanning");
  $("#scan-out").textContent = t("scan_checking");
  try {
    const [r] = await Promise.all([send<any>({ type: "analyzeMessage", text }), new Promise((res) => setTimeout(res, 650))]);
    renderScan(r);
  } catch (e) {
    $("#scan-out").replaceChildren();
    msg(errorText(e), true);
  } finally {
    btn.disabled = false;
    document.body.classList.remove("scanning");
  }
}
$("#scan-go").addEventListener("click", () => void runScan());
$("#scan-sample").addEventListener("click", () => {
  ($("#scan-text") as HTMLTextAreaElement).value = t("scan_sample");
  void runScan();
});

// ---------------------------------------------------------------- golden hour
function pad(n: number): string {
  return String(n).padStart(2, "0");
}
function renderGolden(g: any): void {
  clearInterval(goldTick);
  const running = !!g;
  $("#gold-start").hidden = running;
  $("#gold-run").hidden = !running;
  $("#gold-dot").hidden = !running;
  document.body.dataset.golden = String(running);
  if (!running) return;
  const boxes = [...document.querySelectorAll<HTMLInputElement>("#gold-steps input[data-step]")];
  for (const b of boxes) b.checked = !!g.steps?.[b.dataset.step!];
  const done = boxes.filter((b) => b.checked).length;
  $("#gold-count").textContent = t("gold_done_n", String(done));
  const tick = () => {
    const ms = Math.max(0, Date.now() - g.startedAt);
    const s = Math.floor(ms / 1000);
    $("#gold-time").textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    const inHour = ms < 3600_000;
    $("#gold-run").dataset.phase = inHour ? "hour" : "late";
    $("#gold-state").textContent = inHour ? t("gold_in_hour") : t("gold_past_hour");
    $("#gold-ring").style.strokeDasharray = `${inHour ? (ms / 3600_000) * 100 : 100} 100`;
  };
  tick();
  goldTick = window.setInterval(tick, 1000);
}
$("#gold-go").addEventListener("click", async () => {
  const g = await send<any>({ type: "goldenStart", minutesAgo: Number(($("#gold-ago") as HTMLSelectElement).value) });
  renderGolden(g);
});
$("#gold-stop").addEventListener("click", async () => {
  await send({ type: "goldenStop" });
  renderGolden(null);
});
$("#gold-steps").addEventListener("change", async (e) => {
  const box = e.target as HTMLInputElement;
  if (!box.dataset.step) return;
  const g = await send<any>({ type: "goldenStep", id: box.dataset.step, done: box.checked });
  renderGolden(g);
});
$("#gold-case").addEventListener("click", () => void openRecovery());

async function openRecovery(): Promise<void> {
  try {
    const url = /^https?:\/\//i.test(tabUrl) ? tabUrl : "";
    if (!url) throw new Error("no page");
    const r = await send<any>({ type: "recover", url, title: tabTitle });
    await chrome.tabs.create({ url: r.recovery_url });
  } catch {
    // No account or no web page: the website's recovery needs neither.
    await chrome.tabs.create({ url: `${webBase}/#recover` });
  }
}

// ---------------------------------------------------------------- main
async function main(): Promise<void> {
  await initLang();
  applyI18n();
  const params = new URLSearchParams(location.search);
  let pending: { kind: string; value: string } | null = null;
  if (params.get("pending")) {
    const { pendingCheck } = await chrome.storage.session.get("pendingCheck");
    await chrome.storage.session.remove("pendingCheck");
    pending = pendingCheck ?? null;
    document.body.classList.add("windowed");
  }
  if (params.get("url")) {
    tabUrl = params.get("url")!; // used by tests / when opened as a page
  } else if (pending?.kind === "url") {
    tabUrl = pending.value;
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabUrl = tab?.url ?? "";
    tabTitle = tab?.title ?? "";
  }
  const st = await renderState();
  selectTab(pending?.kind === "text" ? "scan" : params.get("tab") === "gold" || (st.golden && !params.get("url") && !pending) ? "gold" : "site");
  requestAnimationFrame(() => document.body.classList.add("ready"));
  if (pending?.kind === "text") {
    ($("#scan-text") as HTMLTextAreaElement).value = pending.value;
    void runScan();
  }
  await renderSite().catch((e) => msg(errorText(e), true));
}

$("#lang").addEventListener("change", async () => {
  const v = ($("#lang") as HTMLSelectElement).value as "auto" | "en" | "hi";
  await send({ type: "saveSettings", patch: { lang: v } });
  setLang(resolveLang(v));
  applyI18n();
  await renderState();
  await renderSite().catch(() => {});
  if (lastScan) renderScan(lastScan);
  selectTab((document.body.dataset.tab as any) || "site");
});
$("#pause").addEventListener("click", async () => {
  const st = await send<any>({ type: "getState" });
  await send({ type: "setPaused", paused: !st.settings.paused });
  await renderState();
});
$("#sync-now").addEventListener("click", async () => {
  const b = $("#sync-now");
  b.classList.add("spin");
  try {
    await send({ type: "sync", full: true });
    await renderState();
    await renderSite().catch(() => {});
  } finally {
    b.classList.remove("spin");
  }
});
$("#report").addEventListener("click", async () => {
  try {
    const category = ($("#category") as HTMLSelectElement).value;
    const r = await send<any>({ type: "report", url: tabUrl, category });
    msg(r.duplicate ? t("report_duplicate") : t("report_done", t(`status_${r.indicator_status?.status ?? "unknown"}`)));
    await renderSite().catch(() => {});
    await renderState();
  } catch (e) {
    msg(errorText(e), true);
  }
});
$("#recover").addEventListener("click", async () => {
  try {
    const r = await send<any>({ type: "recover", url: tabUrl, title: tabTitle });
    await chrome.tabs.create({ url: r.recovery_url });
  } catch (e) {
    msg(errorText(e), true);
  }
});
$("#pair-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await send({ type: "pair", code: ($("#pair-code") as HTMLInputElement).value });
    msg(t("paired_ok"));
    await renderState();
  } catch (err) {
    msg(errorText(err), true);
  }
});
$("#create").addEventListener("click", async () => {
  try {
    await send({ type: "createAccount" });
    msg(t("account_created"));
    await renderState();
  } catch (err) {
    msg(errorText(err), true);
  }
});
$("#options").addEventListener("click", (e) => {
  e.preventDefault();
  void chrome.runtime.openOptionsPage();
});

void main();
