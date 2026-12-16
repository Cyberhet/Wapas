// W.A.P.A.S. extension service worker: feed sync, pre-click firewall rules, API calls on behalf of the UI.
import { ApiError, apiFetch } from "./lib/api.ts";
import { assessLocal, type LocalAssessment } from "./lib/assess.ts";
import { indicatorKey, normalizeDomain, normalizeUrl } from "./lib/normalize.ts";
import { buildDnrRules, buildOverrideRule, INTERSTITIAL_PATH } from "./lib/rules.ts";
import { resolveLang, setLang, t } from "./lib/i18n.ts";
import {
  type Account, DEFAULT_SETTINGS, EMPTY_FEED, type FeedCache, type FeedIndicator, type Golden, type Settings, type Stats, type Status,
} from "./lib/types.ts";
import { combinedRiskLevel, STATUS_RANK } from "./lib/warning.ts";

const SYNC_ALARM = "wapas-feed-sync";
const SYNC_MINUTES = 15;
const FULL_RESYNC_MS = 6 * 60 * 60 * 1000;
const ALERT_DEDUPE_MS = 10 * 60 * 1000;
const GOLDEN_ALARM = "wapas-golden-hour";
const GOLDEN_MAX_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_MESSAGE = 5000;

// ---------- storage helpers ----------
async function getSettings(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get("settings");
  const s = { ...DEFAULT_SETTINGS, ...(settings ?? {}) } as Settings;
  s.modules = { ...DEFAULT_SETTINGS.modules, ...(settings?.modules ?? {}) };
  s.privacy = { ...DEFAULT_SETTINGS.privacy, ...(settings?.privacy ?? {}) };
  return s;
}
async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const cur = await getSettings();
  const next: Settings = {
    ...cur, ...patch,
    modules: { ...cur.modules, ...(patch.modules ?? {}) },
    privacy: { ...cur.privacy, ...(patch.privacy ?? {}) },
  };
  await chrome.storage.local.set({ settings: next });
  return next;
}
async function getAccount(): Promise<Account | null> {
  const { account } = await chrome.storage.local.get("account");
  return (account as Account) ?? null;
}
async function getFeed(): Promise<FeedCache> {
  const { feed } = await chrome.storage.local.get("feed");
  return { ...EMPTY_FEED, ...(feed ?? {}) } as FeedCache;
}
async function saveFeed(feed: FeedCache): Promise<void> {
  await chrome.storage.local.set({ feed });
}
// ---------- on-device counters ----------
let statsQueue: Promise<unknown> = Promise.resolve();
async function getStats(): Promise<Stats> {
  const { stats } = await chrome.storage.local.get("stats");
  return { warnings: 0, xray: 0, reports: 0, since: new Date().toISOString(), ...(stats ?? {}) } as Stats;
}
function bump(k: "warnings" | "xray" | "reports"): Promise<unknown> {
  // Serialised so two quick events never overwrite each other.
  statsQueue = statsQueue.then(async () => {
    const s = await getStats();
    s[k] += 1;
    await chrome.storage.local.set({ stats: s });
  }).catch(() => {});
  return statsQueue;
}

// ---------- golden hour ----------
async function getGolden(): Promise<Golden | null> {
  const { golden } = await chrome.storage.local.get("golden");
  return (golden as Golden) ?? null;
}
function badgeText(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000));
  if (m < 60) return `${m}m`;
  return `${Math.min(99, Math.floor(m / 60))}h`;
}
async function paintGolden(): Promise<void> {
  let g = await getGolden();
  if (g && Date.now() - g.startedAt > GOLDEN_MAX_MS) {
    await chrome.storage.local.remove("golden");
    g = null;
  }
  if (!g) {
    await chrome.action.setBadgeText({ text: "" });
    await chrome.alarms.clear(GOLDEN_ALARM);
    return;
  }
  const ms = Date.now() - g.startedAt;
  await chrome.action.setBadgeBackgroundColor({ color: ms < 60 * 60 * 1000 ? "#b42318" : "#a15c07" });
  await chrome.action.setBadgeTextColor?.({ color: "#ffffff" });
  await chrome.action.setBadgeText({ text: badgeText(ms) });
  if (!(await chrome.alarms.get(GOLDEN_ALARM))) await chrome.alarms.create(GOLDEN_ALARM, { periodInMinutes: 1 });
}

// ---------- right-click "Check with W.A.P.A.S." ----------
async function setupMenus(): Promise<void> {
  setLang(resolveLang((await getSettings()).lang));
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: "wapas-link", title: t("ctx_link"), contexts: ["link"] });
  chrome.contextMenus.create({ id: "wapas-text", title: t("ctx_text"), contexts: ["selection"] });
}
chrome.contextMenus.onClicked.addListener(async (info) => {
  const value = info.menuItemId === "wapas-link" ? info.linkUrl ?? "" : (info.selectionText ?? "").slice(0, MAX_MESSAGE);
  if (!value) return;
  const kind = info.menuItemId === "wapas-link" || /^https?:\/\/\S+$/i.test(value.trim()) ? "url" : "text";
  // Handed over in session storage, never in the page address.
  await chrome.storage.session.set({ pendingCheck: { kind, value: value.trim() } });
  await chrome.windows.create({ url: chrome.runtime.getURL("popup.html?pending=1"), type: "popup", width: 420, height: 720 });
});

function webBase(s: Settings): string {
  return (s.webBase || s.apiBase).replace(/\/+$/, "");
}
async function api<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>, auth = true) {
  const s = await getSettings();
  const acc = auth ? await getAccount() : null;
  return apiFetch<T>({ base: s.apiBase, token: acc?.device_token }, method, path, body, headers);
}
async function requireAccount(): Promise<Account> {
  const acc = await getAccount();
  if (!acc) throw new ApiError(401, "not_paired", "Connect this browser to a W.A.P.A.S. account first.");
  return acc;
}

// ---------- feed sync ----------
interface FeedResponse {
  generated_at: string;
  cursor: string | null;
  indicators: FeedIndicator[];
}

let syncing: Promise<FeedCache> | null = null;
export function syncFeed(force = false): Promise<FeedCache> {
  if (!syncing) syncing = doSync(force).finally(() => (syncing = null));
  return syncing;
}

async function doSync(forceFull: boolean): Promise<FeedCache> {
  if (!(await getAccount())) {
    const feed = { ...EMPTY_FEED, last_attempt_at: new Date().toISOString(), last_error: "needs_account" };
    await resetFeed(feed);
    return feed;
  }
  const feed = await getFeed();
  const { lastFullSync } = await chrome.storage.local.get("lastFullSync");
  const full = forceFull || !feed.cursor || !lastFullSync || Date.now() - Number(lastFullSync) > FULL_RESYNC_MS;
  feed.last_attempt_at = new Date().toISOString();
  try {
    const q = !full && feed.cursor ? `?since=${encodeURIComponent(feed.cursor)}` : "";
    const { data } = await api<FeedResponse>("GET", `/v1/intel/feed${q}`);
    const items: Record<string, FeedIndicator> = full ? {} : { ...feed.items };
    for (const ind of data.indicators ?? []) {
      const key = indicatorKey(ind.type, ind.value);
      if (!(ind as { remove?: boolean }).remove && STATUS_RANK[ind.status] >= 2) items[key] = ind;
      else delete items[key]; // downgraded (e.g. disputed or expired)
    }
    feed.items = items;
    feed.generated_at = data.generated_at ?? null;
    feed.cursor = data.cursor ?? null;
    feed.last_sync_at = new Date().toISOString();
    feed.last_error = null;
    if (full) await chrome.storage.local.set({ lastFullSync: Date.now() });
    await saveFeed(feed);
    await refreshPrivacyQuietly();
  } catch (e) {
    const err = e as ApiError;
    if (err.status === 401) {
      const empty = { ...EMPTY_FEED, last_attempt_at: feed.last_attempt_at, last_error: "unauthorized" };
      await resetFeed(empty);
      return empty;
    }
    feed.last_error = err.code === "offline" ? "offline" : `${err.code ?? "error"}`;
    await saveFeed(feed);
  }
  await applyRules();
  return feed;
}

async function refreshPrivacyQuietly(): Promise<void> {
  if (!(await getAccount())) return;
  try {
    const { data } = await api<{ log_encounters: boolean; share_reports: boolean }>("GET", "/v1/privacy");
    await saveSettings({ privacy: { log_encounters: !!data.log_encounters, share_reports: !!data.share_reports } });
  } catch {
    /* keep the last known values */
  }
}

// ---------- declarativeNetRequest ----------
async function applyRules(): Promise<number> {
  const s = await getSettings();
  const feed = await getFeed();
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const active = !s.paused && s.modules.preClick && !!(await getAccount());
  const origin = chrome.runtime.getURL("").replace(/\/$/, "");
  const rules = active ? buildDnrRules(Object.values(feed.items), origin) : [];
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((r) => r.id),
    addRules: rules as chrome.declarativeNetRequest.Rule[],
  });
  return rules.length;
}

async function resetFeed(feed: FeedCache = { ...EMPTY_FEED }): Promise<void> {
  await saveFeed(feed);
  await chrome.storage.local.remove("lastFullSync");
  await applyRules();
}

// ---------- overrides (tab + domain, this browser session only) ----------
async function getOverrides(): Promise<Record<string, number>> {
  const { overrides } = await chrome.storage.session.get("overrides");
  return (overrides as Record<string, number>) ?? {};
}
async function isOverridden(tabId: number, domain: string | null): Promise<boolean> {
  if (!domain) return false;
  const o = await getOverrides();
  return Object.keys(o).some((k) => {
    const [t, d] = [k.slice(0, k.indexOf("|")), k.slice(k.indexOf("|") + 1)];
    return Number(t) === tabId && (domain === d || domain.endsWith(`.${d}`));
  });
}
async function addOverride(tabId: number, url: string): Promise<void> {
  const a = await localAssess(url);
  if (a.status === "verified_malicious") throw new ApiError(403, "forbidden", "Override is not offered for verified malicious sites.");
  const domain = a.match?.type === "domain" ? a.match.value : a.domain;
  if (!domain) throw new ApiError(400, "bad_request", "Invalid URL");
  const overrides = await getOverrides();
  const key = `${tabId}|${domain}`;
  if (!overrides[key]) {
    const used = new Set(Object.values(overrides));
    let id = 1;
    while (used.has(id)) id++;
    overrides[key] = id;
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [id],
      addRules: [buildOverrideRule(id, tabId, domain) as chrome.declarativeNetRequest.Rule],
    });
    await chrome.storage.session.set({ overrides });
  }
}
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const overrides = await getOverrides();
  const remove: number[] = [];
  for (const [k, id] of Object.entries(overrides)) {
    if (k.startsWith(`${tabId}|`)) {
      remove.push(id);
      delete overrides[k];
    }
  }
  if (remove.length) {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: remove });
    await chrome.storage.session.set({ overrides });
  }
});

// ---------- assessment ----------
async function localAssess(url: string): Promise<LocalAssessment> {
  const items = (await getAccount()) ? (await getFeed()).items : EMPTY_FEED.items;
  return assessLocal(items, url);
}

function interstitialUrl(url: string): string {
  return chrome.runtime.getURL(`${INTERSTITIAL_PATH.slice(1)}#${url}`);
}

// Best-effort path for "suspicious" and deterministic-high URLs. Unlike the DNR rules this runs
// asynchronously, so the browser may already have started the request before the redirect lands.
chrome.webNavigation.onBeforeNavigate.addListener(async (d) => {
  if (d.frameId !== 0 || !/^https?:/i.test(d.url)) return;
  const s = await getSettings();
  if (s.paused || !s.modules.preClick) return;
  const a = await localAssess(d.url);
  if (a.decision.action === "none") return;
  if (a.decision.preRequest) return; // handled by declarativeNetRequest before the request is sent
  if (await isOverridden(d.tabId, a.domain)) return;
  try {
    await chrome.tabs.update(d.tabId, { url: interstitialUrl(d.url) });
  } catch {
    /* tab gone */
  }
});

// ---------- alerts ----------
async function warningShown(url: string, surface: "interstitial" | "banner"): Promise<{ posted: boolean }> {
  await bump("warnings");
  const s = await getSettings();
  const acc = await getAccount();
  if (!acc || !s.privacy.log_encounters) return { posted: false };
  const a = await localAssess(url);
  const domain = a.domain;
  if (!domain) return { posted: false };
  const { alertSeen } = await chrome.storage.session.get("alertSeen");
  const seen = (alertSeen as Record<string, number>) ?? {};
  const k = `${surface}|${domain}`;
  if (seen[k] && Date.now() - seen[k] < ALERT_DEDUPE_MS) return { posted: false };
  seen[k] = Date.now();
  await chrome.storage.session.set({ alertSeen: seen });
  try {
    await api("POST", "/v1/alerts", {
      kind: "warning_shown",
      platform: "extension",
      indicator: { type: "domain", value: domain },
      risk_level: combinedRiskLevel(a.status, a.heuristics.level),
      title: surface === "interstitial" ? `Warning page shown for ${domain}` : `Payment/login warning shown on ${domain}`,
    });
    return { posted: true };
  } catch {
    return { posted: false };
  }
}

// ---------- account ----------
async function storeAccount(acc: Account): Promise<void> {
  await chrome.storage.local.set({ account: acc });
  await refreshPrivacyQuietly();
  void syncFeed(true);
}
async function createAccount(): Promise<Account> {
  const { data } = await api<Account>("POST", "/v1/accounts", { device: { platform: "extension", label: deviceLabel() } }, {}, false);
  await storeAccount(data);
  return data;
}
async function pair(code: string): Promise<Account> {
  const clean = String(code).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const { data } = await api<Account>("POST", "/v1/devices/pair", { code: clean, device: { platform: "extension", label: deviceLabel() } }, {}, false);
  await storeAccount(data);
  return data;
}
function deviceLabel(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : "Chromium";
  return `${browser} extension`;
}
async function logout(): Promise<void> {
  const acc = await getAccount();
  if (acc) {
    try {
      await api("DELETE", `/v1/devices/${encodeURIComponent(acc.device_id)}`);
    } catch {
      /* token may already be revoked; forget it locally anyway */
    }
  }
  await chrome.storage.local.remove("account");
  // Let a sync started with the old credentials finish before clearing its results.
  try {
    await syncing;
  } finally {
    await resetFeed();
  }
}

// ---------- reports / incidents ----------
async function report(url: string, category: string) {
  await requireAccount();
  const domain = normalizeDomain(url);
  const nUrl = normalizeUrl(url);
  if (!domain || !nUrl) throw new ApiError(400, "bad_request", "Only http/https pages can be reported.");
  const { status, data } = await api<{ report_id: string; duplicate: boolean; indicator_status: { status: Status } }>(
    "POST", "/v1/reports",
    // A URL report also counts against its domain on the server (unless official/shortener host).
    { indicator: { type: "url", value: nUrl }, category, source_platform: "extension" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  void syncFeed();
  if (!data.duplicate) await bump("reports");
  return { httpStatus: status, ...data };
}

async function recover(url: string, title?: string) {
  await requireAccount();
  const domain = normalizeDomain(url);
  const nUrl = normalizeUrl(url);
  const indicators = [] as { type: string; value: string }[];
  if (nUrl) indicators.push({ type: "url", value: nUrl });
  if (domain) indicators.push({ type: "domain", value: domain });
  const { data: inc } = await api<{ incident_id: string }>(
    "POST", "/v1/incidents",
    { title: domain ? `Money lost after visiting ${domain}` : "Money lost online", source_platform: "extension", indicators },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  const a = await localAssess(url);
  const meta = {
    url: nUrl ?? url, domain, page_title: title ?? null, captured_by: "W.A.P.A.S. extension",
    network_status_cached: a.status, rule_based_check: { level: a.heuristics.level, signals: a.heuristics.signals.map((x) => x.id) },
  };
  const ev = [
    { kind: "page_metadata", origin: "original", content: JSON.stringify(meta, null, 2), mime_type: "application/json" },
    ...(nUrl ? [{ kind: "url", origin: "original", content: nUrl }] : []),
  ];
  for (const e of ev) {
    try {
      await api("POST", `/v1/incidents/${encodeURIComponent(inc.incident_id)}/evidence`,
        { ...e, captured_at: new Date().toISOString(), source_platform: "extension" },
        { "Idempotency-Key": crypto.randomUUID() });
    } catch {
      /* incident exists; evidence can be added on the website */
    }
  }
  const s = await getSettings();
  return { incident_id: inc.incident_id, recovery_url: `${webBase(s)}/?incident=${encodeURIComponent(inc.incident_id)}#recover` };
}

// ---------- message router ----------
type Msg = { type: string; [k: string]: unknown };

async function handle(msg: Msg, sender: chrome.runtime.MessageSender): Promise<unknown> {
  switch (msg.type) {
    case "getState": {
      const [settings, account, feed, stats, golden] = await Promise.all([getSettings(), getAccount(), getFeed(), getStats(), getGolden()]);
      return {
        settings,
        stats,
        golden,
        webBase: webBase(settings),
        account: account ? { account_id: account.account_id, device_id: account.device_id } : null,
        feed: { generated_at: feed.generated_at, last_sync_at: feed.last_sync_at, last_attempt_at: feed.last_attempt_at,
          last_error: feed.last_error, count: Object.keys(feed.items).length },
      };
    }
    case "assess": {
      const url = String(msg.url);
      const a = await localAssess(url);
      let live: unknown = null;
      let liveError: string | null = null;
      if (msg.live && a.domain) {
        try {
          const { data } = await api("GET", `/v1/indicators/lookup?type=domain&value=${encodeURIComponent(a.domain)}`);
          live = data;
        } catch (e) {
          liveError = (e as ApiError).code;
        }
      }
      const tabId = (msg.tabId as number | undefined) ?? sender.tab?.id;
      const overridden = tabId !== undefined ? await isOverridden(tabId, a.domain) : false;
      return { ...a, live, liveError, overridden };
    }
    case "pageCheck": {
      const s = await getSettings();
      const lang = resolveLang(s.lang);
      if (s.paused) return { banner: false, xray: false, lang };
      const a = await localAssess(String(msg.url));
      return { banner: s.modules.financial && a.decision.financialBanner, xray: s.modules.xray, lang, status: a.status,
        level: a.heuristics.level, signals: a.heuristics.signals.map((x) => x.id), domain: a.domain };
    }
    case "linkCheck": {
      // Link X-ray: cached network data + rule-based URL checks only. No network request.
      const s = await getSettings();
      if (s.paused || !s.modules.xray) return { off: true };
      const a = await localAssess(String(msg.url));
      return { domain: a.domain, host: a.heuristics.host, status: a.status, level: a.heuristics.level,
        signals: a.heuristics.signals.map((x) => x.id), reports: a.match?.report_count ?? 0 };
    }
    case "xrayShown":
      await bump("xray");
      return { ok: true };
    case "resetStats":
      await chrome.storage.local.set({ stats: { warnings: 0, xray: 0, reports: 0, since: new Date().toISOString() } });
      return getStats();
    case "analyzeMessage": {
      const text = String(msg.text ?? "").trim().slice(0, MAX_MESSAGE);
      if (!text) throw new ApiError(400, "bad_request", "Paste a message first.");
      const { data } = await api("POST", "/v1/analyze/message", { text }, {}, false);
      return data;
    }
    case "goldenStart": {
      const ago = Math.min(Math.max(Number(msg.minutesAgo) || 0, 0), 24 * 60);
      const g: Golden = { startedAt: Date.now() - ago * 60000, steps: {} };
      await chrome.storage.local.set({ golden: g });
      await paintGolden();
      return g;
    }
    case "goldenStep": {
      const g = await getGolden();
      if (!g) return null;
      g.steps[String(msg.id)] = !!msg.done;
      await chrome.storage.local.set({ golden: g });
      return g;
    }
    case "goldenStop":
      await chrome.storage.local.remove("golden");
      await paintGolden();
      return { ok: true };
    case "sync":
      return syncFeed(!!msg.full);
    case "setPaused": {
      const s = await saveSettings({ paused: !!msg.paused });
      await applyRules();
      return s;
    }
    case "saveSettings": {
      const patch = msg.patch as Partial<Settings>;
      const s = await saveSettings(patch);
      await applyRules();
      if (patch.lang) await setupMenus().catch(() => {});
      return s;
    }
    case "createAccount":
      return createAccount().then((a) => ({ account_id: a.account_id, device_id: a.device_id }));
    case "pair":
      return pair(String(msg.code)).then((a) => ({ account_id: a.account_id, device_id: a.device_id }));
    case "logout":
      await logout();
      return { ok: true };
    case "report":
      return report(String(msg.url), String(msg.category || "phishing"));
    case "recover":
      return recover(String(msg.url), msg.title ? String(msg.title) : sender.tab?.title);
    case "override": {
      const tabId = (msg.tabId as number | undefined) ?? sender.tab?.id;
      if (tabId === undefined) throw new ApiError(400, "bad_request", "No tab");
      await addOverride(tabId, String(msg.url));
      return { ok: true };
    }
    case "warningShown":
      return warningShown(String(msg.url), msg.surface === "banner" ? "banner" : "interstitial");
    case "getPrivacy": {
      await requireAccount();
      const { data } = await api<Record<string, unknown>>("GET", "/v1/privacy");
      return data;
    }
    case "putPrivacy": {
      await requireAccount();
      const { data } = await api<{ log_encounters: boolean; share_reports: boolean }>("PUT", "/v1/privacy", msg.privacy);
      await saveSettings({ privacy: { log_encounters: !!data.log_encounters, share_reports: !!data.share_reports } });
      return data;
    }
    case "listDevices": {
      await requireAccount();
      const { data } = await api("GET", "/v1/devices");
      return data;
    }
    case "revokeDevice": {
      const acc = await requireAccount();
      if (msg.device_id === acc.device_id) {
        await logout();
        return { ok: true, self: true };
      }
      await api("DELETE", `/v1/devices/${encodeURIComponent(String(msg.device_id))}`);
      return { ok: true };
    }
    case "clearCache":
      await resetFeed();
      return { ok: true };
    case "debugRules":
      return { dynamic: await chrome.declarativeNetRequest.getDynamicRules(), session: await chrome.declarativeNetRequest.getSessionRules() };
    default:
      throw new ApiError(400, "bad_request", `Unknown message ${msg.type}`);
  }
}

chrome.runtime.onMessage.addListener((msg: Msg, sender, sendResponse) => {
  handle(msg, sender).then(
    (result) => sendResponse({ ok: true, result }),
    (e: ApiError) => sendResponse({ ok: false, error: { code: e.code ?? "internal", message: e.message, status: e.status ?? 0 } }),
  );
  return true;
});

// ---------- lifecycle ----------
async function ensureAlarm(): Promise<void> {
  const a = await chrome.alarms.get(SYNC_ALARM);
  if (!a) await chrome.alarms.create(SYNC_ALARM, { periodInMinutes: SYNC_MINUTES, delayInMinutes: SYNC_MINUTES });
}
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === SYNC_ALARM) void syncFeed();
  if (a.name === GOLDEN_ALARM) void paintGolden();
});
chrome.runtime.onInstalled.addListener((details) => {
  // First install only: open a tab that confirms it worked and says how to pin the icon.
  if (details.reason === "install") void chrome.tabs.create({ url: chrome.runtime.getURL("options.html?welcome=1") }).catch(() => {});
  void ensureAlarm();
  void syncFeed(true);
  void setupMenus().catch(() => {});
  void paintGolden();
});
chrome.runtime.onStartup.addListener(() => {
  void ensureAlarm();
  void syncFeed();
  void paintGolden();
});
