// One translator for every surface (popup, options, warning page, content script). Uses the bundled
// English/Hindi strings so the language switch works without restarting Chrome.
import { MESSAGES } from "../../scripts/messages.mjs";

export type Lang = "en" | "hi";
let LANG: Lang = browserLang();

export function browserLang(): Lang {
  try {
    return chrome.i18n.getUILanguage().toLowerCase().startsWith("hi") ? "hi" : "en";
  } catch {
    return "en";
  }
}
export function resolveLang(pref: unknown): Lang {
  return pref === "en" || pref === "hi" ? pref : browserLang();
}
export function setLang(l: Lang): void {
  LANG = l;
}
export function lang(): Lang {
  return LANG;
}
export function t(k: string, subs?: string | string[]): string {
  const pair = MESSAGES[k];
  const arr = subs === undefined ? [] : Array.isArray(subs) ? subs : [subs];
  if (!pair) return chrome.i18n?.getMessage?.(k, arr) || k;
  return pair[LANG === "hi" ? 1 : 0].replace(/\$(\d)/g, (_, d: string) => arr[Number(d) - 1] ?? "");
}
