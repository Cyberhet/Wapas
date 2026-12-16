// Link X-ray: deterministic, offline helpers shared by the content script and the extension pages.
// Nothing here talks to a server.

// Two-label public suffixes common for Indian users, so "onlinesbi.sbi.co.in" splits as sub "onlinesbi" + site "sbi.co.in".
const SECOND_LEVEL = new Set([
  "co.in", "gov.in", "nic.in", "org.in", "net.in", "ac.in", "edu.in", "res.in", "firm.in", "gen.in", "ind.in", "mil.in",
  "co.uk", "org.uk", "gov.uk", "ac.uk", "com.au", "net.au", "org.au", "co.nz", "com.sg", "com.my", "co.jp", "com.br",
]);
// Endings treated as a website name when they appear in a link's visible text (avoids "README.md"-style false hits).
const TEXT_TLDS = new Set([
  "com", "in", "org", "net", "co", "gov", "io", "info", "xyz", "top", "online", "site", "app", "bank", "me", "biz", "live",
  "shop", "club", "icu", "buzz", "vip", "tk", "ml", "ga", "cf", "gq", "click", "link", "sbi", "uk", "us", "ly", "gl", "gd",
  "cc", "ai", "dev", "store", "support", "work", "cyou", "sbs", "lol", "rest", "cam", "example",
]);

export interface HostParts {
  sub: string; // "login.secure." (with trailing dot) or ""
  site: string; // the part that names who you are really talking to
}

export function splitHost(host: string): HostParts {
  const h = String(host || "").toLowerCase().replace(/\.$/, "");
  if (!h || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(h) || h.startsWith("[")) return { sub: "", site: h };
  const labels = h.split(".");
  if (labels.length <= 2) return { sub: "", site: h };
  const lastTwo = labels.slice(-2).join(".");
  const n = SECOND_LEVEL.has(lastTwo) && labels.length >= 3 ? 3 : 2;
  const site = labels.slice(-n).join(".");
  const sub = labels.length > n ? `${labels.slice(0, -n).join(".")}.` : "";
  return { sub, site };
}

/** The first website name written in a link's visible text, if any ("Visit www.sbi.co.in" → "www.sbi.co.in"). */
export function domainInText(text: string): string | null {
  const s = String(text || "").slice(0, 300).toLowerCase();
  const re = /(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,24}))(?=$|[\s/:?#)\]"'.,;!])/g;
  for (const m of s.matchAll(re)) {
    if (TEXT_TLDS.has(m[2])) return m[1];
  }
  return null;
}

/** True when the visible text names one site but the link opens another (classic phishing trick). */
export function textMismatch(text: string, hrefHost: string): { shown: string; real: string } | null {
  const shown = domainInText(text);
  if (!shown || !hrefHost) return null;
  const a = splitHost(shown).site;
  const b = splitHost(hrefHost).site;
  if (!a || !b || a === b) return null;
  return { shown: a, real: b };
}
