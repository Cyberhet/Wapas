// Shared helpers for extension pages (popup, options, interstitial).
import { lang, resolveLang, setLang, t } from "./lib/i18n.ts";
import { splitHost } from "./lib/xray.ts";

export { t };

/** Load the language choice (Settings → Language) before the first applyI18n(). */
export async function initLang(): Promise<void> {
  const { settings } = await chrome.storage.local.get("settings");
  setLang(resolveLang(settings?.lang));
}

export function applyI18n(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n!)));
  root.querySelectorAll<HTMLElement>("[data-i18n-placeholder]").forEach((el) =>
    el.setAttribute("placeholder", t(el.dataset.i18nPlaceholder!)));
  root.querySelectorAll<HTMLElement>("[data-i18n-aria]").forEach((el) =>
    el.setAttribute("aria-label", t(el.dataset.i18nAria!)));
  document.documentElement.lang = lang();
  document.body.classList.toggle("hi", lang() === "hi");
}

export class UiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export async function send<T = any>(msg: Record<string, unknown>): Promise<T> {
  const res = await chrome.runtime.sendMessage(msg);
  if (!res?.ok) throw new UiError(res?.error?.code ?? "internal", res?.error?.message ?? "Error");
  return res.result as T;
}

export function errorText(e: unknown): string {
  const code = (e as UiError)?.code;
  if (code === "offline") return t("err_offline");
  if (code === "not_paired" || code === "unauthorized") return t("err_not_paired");
  if (code === "rate_limited") return t("err_rate_limited");
  return `${t("err_generic")} (${(e as Error)?.message ?? code})`;
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return t("never");
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString();
}

const ICON: Record<string, string> = {
  unknown: "?", no_known_reports: "i", unverified_report: "⚑", suspicious: "!", high_risk: "⛔", verified_malicious: "⛔",
  none_found: "i", low: "i", medium: "!", high: "⛔",
};

/** A status pill: colour + icon + word (never colour alone). */
export function statusBadge(status: string, kind: "status" | "level" = "status"): HTMLElement {
  const el = document.createElement("span");
  el.className = `badge ${kind}-${status}`;
  el.dataset.status = status;
  const icon = document.createElement("span");
  icon.className = "badge-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = ICON[status] ?? "?";
  const word = document.createElement("span");
  word.textContent = t(`${kind}_${status}`);
  el.append(icon, word);
  return el;
}

export function $(sel: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
}

/** "login.secure." in grey, the real site in bold: the part that says who you are talking to. */
export function hostXray(host: string): DocumentFragment {
  const f = document.createDocumentFragment();
  const { sub, site } = splitHost(host);
  if (sub) {
    const s = document.createElement("span");
    s.className = "xr-sub";
    s.textContent = sub;
    f.append(s);
  }
  const b = document.createElement("b");
  b.className = "xr-site";
  b.textContent = site;
  f.append(b);
  return f;
}

/** 0 = nothing found … 4 = high risk. Drives the gauge and the headline; never says "safe". */
export function severity(status: string, level: string): number {
  if (status === "high_risk" || status === "verified_malicious" || level === "high") return 4;
  if (status === "suspicious") return 3;
  if (status === "unverified_report" || level === "medium") return 2;
  if (level === "low") return 1;
  return 0;
}
