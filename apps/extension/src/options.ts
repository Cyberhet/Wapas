import { $, applyI18n, errorText, fmtTime, initLang, send, t } from "./ui.ts";
import { resolveLang, setLang } from "./lib/i18n.ts";
import { DEFAULT_API_BASE } from "./lib/types.ts";

function msg(sel: string, text: string, error = false): void {
  const el = $(sel);
  el.textContent = text;
  el.className = error ? "msg error" : "msg";
}

async function load(): Promise<void> {
  const st = await send<any>({ type: "getState" });
  ($("#mod-preclick") as HTMLInputElement).checked = st.settings.modules.preClick;
  ($("#mod-financial") as HTMLInputElement).checked = st.settings.modules.financial;
  ($("#mod-xray") as HTMLInputElement).checked = st.settings.modules.xray;
  ($("#lang") as HTMLSelectElement).value = st.settings.lang ?? "auto";
  document.body.dataset.paused = String(st.settings.paused);
  renderStats(st.stats);
  ($("#paused") as HTMLInputElement).checked = st.settings.paused;
  ($("#api-base") as HTMLInputElement).value = st.settings.apiBase;
  ($("#web-base") as HTMLInputElement).value = st.settings.webBase;
  $("#cache-info").textContent = t("cache_info", [String(st.feed.count), fmtTime(st.feed.generated_at), fmtTime(st.feed.last_sync_at)]);
  const paired = !!st.account;
  $("#privacy-unpaired").hidden = paired;
  $("#privacy-form").hidden = !paired;
  $("#devices-box").hidden = !paired;
  ($("#log-encounters") as HTMLInputElement).checked = st.settings.privacy.log_encounters;
  ($("#share-reports") as HTMLInputElement).checked = st.settings.privacy.share_reports;
  if (paired) {
    try {
      const p = await send<any>({ type: "getPrivacy" });
      ($("#log-encounters") as HTMLInputElement).checked = !!p.log_encounters;
      ($("#share-reports") as HTMLInputElement).checked = !!p.share_reports;
    } catch (e) {
      msg("#privacy-msg", errorText(e), true);
    }
    await loadDevices();
  }
}

async function loadDevices(): Promise<void> {
  const list = $("#devices");
  list.replaceChildren();
  try {
    const { devices } = await send<any>({ type: "listDevices" });
    for (const d of devices) {
      const li = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = `${d.label || d.platform} · ${d.platform}${d.current ? ` (${t("this_device")})` : ""} · ${t("last_seen")} ${fmtTime(d.last_seen_at)}`;
      const btn = document.createElement("button");
      btn.className = "secondary";
      btn.textContent = d.current ? t("btn_logout") : t("btn_revoke");
      btn.addEventListener("click", async () => {
        try {
          await send({ type: "revokeDevice", device_id: d.device_id });
          await load();
        } catch (e) {
          msg("#devices-msg", errorText(e), true);
        }
      });
      li.append(label, btn);
      list.append(li);
    }
  } catch (e) {
    msg("#devices-msg", errorText(e), true);
  }
}

function renderStats(s: any): void {
  $("#stat-warnings").textContent = String(s?.warnings ?? 0);
  $("#stat-xray").textContent = String(s?.xray ?? 0);
  $("#stat-reports").textContent = String(s?.reports ?? 0);
  $("#stats-since").textContent = t("stats_since", fmtTime(s?.since));
}

$("#reset-stats").addEventListener("click", async () => {
  renderStats(await send<any>({ type: "resetStats" }));
  msg("#modules-msg", t("stats_reset"));
});

$("#lang").addEventListener("change", async () => {
  const v = ($("#lang") as HTMLSelectElement).value as "auto" | "en" | "hi";
  await send({ type: "saveSettings", patch: { lang: v } });
  setLang(resolveLang(v));
  applyI18n();
  await load();
});

for (const id of ["#mod-preclick", "#mod-financial", "#mod-xray", "#paused"]) {
  $(id).addEventListener("change", async () => {
    await send({
      type: "saveSettings",
      patch: {
        paused: ($("#paused") as HTMLInputElement).checked,
        modules: {
          preClick: ($("#mod-preclick") as HTMLInputElement).checked,
          financial: ($("#mod-financial") as HTMLInputElement).checked,
          xray: ($("#mod-xray") as HTMLInputElement).checked,
        },
      },
    });
    document.body.dataset.paused = String(($("#paused") as HTMLInputElement).checked);
    msg("#modules-msg", t("saved"));
  });
}

$("#server-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const apiBase = ($("#api-base") as HTMLInputElement).value.trim().replace(/\/+$/, "");
  const webBase = ($("#web-base") as HTMLInputElement).value.trim().replace(/\/+$/, "");
  for (const v of [apiBase, webBase]) {
    if (v && !/^https?:\/\/[^\s/]+/i.test(v)) {
      msg("#server-msg", t("err_bad_url"), true);
      return;
    }
  }
  await send({ type: "saveSettings", patch: { apiBase: apiBase || DEFAULT_API_BASE, webBase } });
  const f = await send<any>({ type: "sync", full: true });
  msg("#server-msg", f.last_error ? `${t("saved")} — ${t("sync_failed")} (${f.last_error})` : `${t("saved")} — ${t("sync_ok")}`, !!f.last_error);
  await load();
});

$("#privacy-form").addEventListener("change", async () => {
  try {
    await send({
      type: "putPrivacy",
      privacy: {
        log_encounters: ($("#log-encounters") as HTMLInputElement).checked,
        share_reports: ($("#share-reports") as HTMLInputElement).checked,
      },
    });
    msg("#privacy-msg", t("saved"));
  } catch (e) {
    msg("#privacy-msg", errorText(e), true);
  }
});

$("#clear-cache").addEventListener("click", async () => {
  await send({ type: "clearCache" });
  msg("#cache-msg", t("cache_cleared"));
  await load();
});

void initLang().then(() => {
  applyI18n();
  if (new URLSearchParams(location.search).get("welcome") === "1") $("#welcome").hidden = false;
  return load();
});
