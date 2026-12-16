import { $, applyI18n, errorText, fmtTime, send, statusBadge, t } from "./ui.ts";

let tabUrl = "";
let tabTitle = "";

function msg(text: string, error = false): void {
  const el = $("#msg");
  el.textContent = text;
  el.className = error ? "msg error" : "msg";
}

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
  $("#sync").textContent = sync;
  $("#sync").dataset.error = f.last_error ?? "";
  $("#paired").hidden = !st.account;
  $("#unpaired").hidden = !!st.account;
  if (st.account) $("#account-id").textContent = st.account.account_id;
  ($("#dashboard") as HTMLAnchorElement).href = `${st.webBase}/`;
  return st;
}

async function renderSite(): Promise<void> {
  const site = $("#site");
  if (!/^https?:\/\//i.test(tabUrl)) {
    $("#site-domain").textContent = t("site_not_web");
    $("#site-status").replaceChildren();
    $("#site-actions").hidden = true;
    return;
  }
  const a = await send<any>({ type: "assess", url: tabUrl, live: true });
  $("#site-domain").textContent = a.domain ?? tabUrl;
  const live = a.live as any;
  // Live lookup is authoritative when available; otherwise show the cached status and say so.
  const status: string = live?.status ?? a.status;
  site.dataset.status = status;
  $("#site-status").replaceChildren(statusBadge(status));
  $("#site-source").textContent = live ? t("source_live") : `${t("source_cache")}${a.liveError === "offline" ? ` — ${t("sync_offline")}` : ""}`;
  $("#site-note").textContent = status === "unknown" || status === "no_known_reports" ? t("note_not_safe") : (live?.explanation ?? "");
  $("#site-level").replaceChildren(statusBadge(a.heuristics.level, "level"));
  const ul = $("#site-signals");
  ul.replaceChildren(...a.heuristics.signals.map((s: any) => {
    const li = document.createElement("li");
    li.textContent = t(`signal_${s.id}`);
    return li;
  }));
}

async function main(): Promise<void> {
  applyI18n();
  const params = new URLSearchParams(location.search);
  if (params.get("url")) {
    tabUrl = params.get("url")!; // used by tests / when opened as a page
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabUrl = tab?.url ?? "";
    tabTitle = tab?.title ?? "";
  }
  await renderState();
  await renderSite().catch((e) => msg(errorText(e), true));
}

$("#pause").addEventListener("click", async () => {
  const st = await send<any>({ type: "getState" });
  await send({ type: "setPaused", paused: !st.settings.paused });
  await renderState();
});
$("#sync-now").addEventListener("click", async () => {
  await send({ type: "sync", full: true });
  await renderState();
  await renderSite().catch(() => {});
});
$("#report").addEventListener("click", async () => {
  try {
    const category = ($("#category") as HTMLSelectElement).value;
    const r = await send<any>({ type: "report", url: tabUrl, category });
    msg(r.duplicate ? t("report_duplicate") : t("report_done", t(`status_${r.indicator_status?.status ?? "unknown"}`)));
    await renderSite().catch(() => {});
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
