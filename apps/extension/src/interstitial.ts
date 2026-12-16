import { $, applyI18n, errorText, fmtTime, hostXray, initLang, send, severity, statusBadge, t } from "./ui.ts";

const target = decodeURIComponentSafe(location.hash.slice(1));
function decodeURIComponentSafe(s: string): string {
  // DNR substitutes the raw URL; the webNavigation path does too. Only decode if it was encoded.
  return /^https?%3A/i.test(s) ? decodeURIComponent(s) : s;
}

async function main(): Promise<void> {
  await initLang();
  applyI18n();
  document.title = t("int_page_title");
  $("#target").textContent = target || "—";
  if (!/^https?:\/\//i.test(target)) {
    $("#status").append(statusBadge("unknown"));
    return;
  }
  const [a, state] = await Promise.all([send<any>({ type: "assess", url: target }), send<any>({ type: "getState" })]);
  render(a, state);
  void send({ type: "warningShown", url: target, surface: "interstitial" }).catch(() => {});
}

function render(a: any, state: any): void {
  const status: string = a.status;
  const level: string = a.heuristics.level;
  const verified = status === "verified_malicious";
  document.body.dataset.status = status;
  document.body.dataset.decision = a.decision.action;
  $("#title").textContent = verified ? t("int_title_block") : t("int_title");
  document.body.dataset.sev = String(severity(status, level));
  $("#domain").replaceChildren(hostXray(a.heuristics?.host || a.domain || ""));
  $("#status").replaceChildren(statusBadge(status));
  if (status === "unknown" || status === "no_known_reports") {
    $("#status-note").textContent = t("note_not_safe");
  }
  $("#level").replaceChildren(statusBadge(level, "level"));
  const reasons = $("#reasons");
  if (a.match) {
    const li = document.createElement("li");
    li.className = "net";
    li.textContent = t("reason_network", [t(`status_${a.match.status}`), String(a.match.report_count ?? 0)]);
    reasons.append(li);
  }
  for (const s of a.heuristics.signals) {
    const li = document.createElement("li");
    li.textContent = t(`signal_${s.id}`);
    reasons.append(li);
  }
  if (!reasons.children.length) {
    const li = document.createElement("li");
    li.textContent = t("reason_none");
    reasons.append(li);
  }
  $("#interception").textContent = a.decision.preRequest ? t("int_prerequest") : t("int_bestEffort");
  $("#cache").textContent = t("int_cache", [fmtTime(state.feed.generated_at), fmtTime(state.feed.last_sync_at)]);
  [...reasons.children].forEach((li, i) => ((li as HTMLElement).style.animationDelay = `${0.35 + i * 0.09}s`));
  if (verified) {
    $("#override-box").hidden = true;
    $("#no-override").hidden = false;
  }
  requestAnimationFrame(() => document.body.classList.add("ready"));
}

function msg(text: string, error = false): void {
  const el = $("#msg");
  el.textContent = text;
  el.className = error ? "msg error" : "msg";
}

$("#back").addEventListener("click", () => {
  if (history.length > 1) history.back();
  else location.replace("about:blank");
});
$("#continue").addEventListener("click", async () => {
  const ok = ($("#understand") as HTMLInputElement).checked;
  if (!ok) {
    msg(t("int_tick_first"), true);
    return;
  }
  try {
    await send({ type: "override", url: target });
    location.replace(target);
  } catch (e) {
    msg(errorText(e), true);
  }
});
$("#report").addEventListener("click", async () => {
  try {
    const r = await send<any>({ type: "report", url: target, category: "phishing" });
    msg(r.duplicate ? t("report_duplicate") : t("report_done", t(`status_${r.indicator_status?.status ?? "unknown"}`)));
  } catch (e) {
    msg(errorText(e), true);
  }
});
$("#recover").addEventListener("click", async () => {
  try {
    const r = await send<any>({ type: "recover", url: target });
    window.open(r.recovery_url, "_blank");
  } catch (e) {
    msg(errorText(e), true);
    const st = await send<any>({ type: "getState" });
    $("#recover-fallback").hidden = false;
    ($("#recover-fallback") as HTMLAnchorElement).href = `${st.webBase}/#recover`;
  }
});

void main().catch((e) => msg(errorText(e), true));
