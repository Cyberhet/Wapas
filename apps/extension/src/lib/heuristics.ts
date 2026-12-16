// Deterministic URL checks ("Rule-based check"). Mirrors the website engine's link rules
// (wapas/web/engine/scam_check.js) plus extension-specific signals (userinfo "@", brand in subdomain).
// Weights add up to a score capped at 100; levels follow the contract thresholds.

export type RiskLevel = "none_found" | "low" | "medium" | "high";

export interface UrlSignal {
  id: string;
  weight: number;
}

export interface UrlAssessment {
  url: string;
  host: string;
  score: number;
  level: RiskLevel;
  signals: UrlSignal[];
}

export const OFFICIAL = [
  "gov.in", "nic.in", "bank.in", "sbi", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com", "icicibank.com", "axisbank.com",
  "kotak.com", "pnbindia.in", "bankofbaroda.in", "canarabank.com", "unionbankofindia.co.in", "idfcfirstbank.com",
  "yesbank.in", "indusind.com", "paytm.com", "phonepe.com", "pay.google.com", "npci.org.in", "bhimupi.org.in",
  "rbi.org.in", "irctc.co.in", "amazon.in", "amazon.com", "flipkart.com", "airtel.in", "jio.com", "bescom.co.in",
  "mahadiscom.in", "tatapower.com", "bsesdelhi.com", "indiapost.gov.in",
];
export const BRANDS = /(?:sbi|hdfc|icici|axis|kotak|pnb|bankofbaroda|canara|paytm|phonepe|gpay|googlepay|npci|bhim|uidai|aadhaa?r|incometax|epfo|rbi|irctc|amazon|flipkart|airtel|jio|bescom|mahadiscom|msedcl|tneb|bses|tatapower|indiapost|india-post|cybercrime|customs)/;
export const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "goo.gl", "t.ly", "is.gd", "cutt.ly", "rb.gy", "shorturl.at",
  "tiny.cc", "ow.ly", "s.id", "v.gd", "rebrand.ly", "t.co", "shorte.st", "bitly.com"]);
export const RISKY_TLD = /\.(?:xyz|top|club|online|site|icu|buzz|live|vip|shop|tk|ml|ga|cf|gq|click|link|rest|cam|work|support|info|cyou|sbs|lol)$/;

export const WEIGHTS: Record<string, number> = {
  apk: 60, lookalike: 50, ip_host: 40, punycode: 40, at_in_url: 40, brand_in_subdomain: 25,
  shortener: 25, risky_tld: 25, plain_http: 10,
};

export function levelForScore(score: number): RiskLevel {
  if (score <= 0) return "none_found";
  if (score < 30) return "low";
  if (score < 60) return "medium";
  return "high";
}

export function isOfficialHost(host: string): boolean {
  return OFFICIAL.some((d) => host === d || host.endsWith(`.${d}`));
}

export function isPrivateHost(host: string): boolean {
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (!m) return host === "[::1]";
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || a === 0;
}

export function assessUrl(raw: string): UrlAssessment {
  const text = String(raw).trim();
  let u: URL | null = null;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`);
  } catch {
    u = null;
  }
  const host = u ? u.hostname.toLowerCase().replace(/\.$/, "") : "";
  const signals: UrlSignal[] = [];
  const add = (id: string) => signals.push({ id, weight: WEIGHTS[id] });
  if (!u || (u.protocol !== "http:" && u.protocol !== "https:") || !host) {
    return { url: text, host, score: 0, level: "none_found", signals };
  }
  if (isPrivateHost(host)) return { url: text, host, score: 0, level: "none_found", signals };
  const official = isOfficialHost(host);
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.startsWith("[")) add("ip_host");
  if (u.username || u.password || /^https?:\/\/[^/?#]*@/i.test(text)) add("at_in_url");
  if (host.split(".").some((p) => p.startsWith("xn--"))) add("punycode");
  if (SHORTENERS.has(host)) add("shortener");
  if (!official && RISKY_TLD.test(host)) add("risky_tld");
  if (!official && BRANDS.test(host.replace(/\./g, "-"))) {
    add("lookalike");
    // e.g. sbi.co.in.verify-login.xyz — an official name used as a subdomain of another site.
    const labels = host.split(".");
    const sub = labels.slice(0, -2).join(".");
    if (sub && (OFFICIAL.some((d) => sub === d || sub.endsWith(`.${d}`) || sub.includes(`${d}.`)) || BRANDS.test(sub))) {
      add("brand_in_subdomain");
    }
  }
  if (u.pathname.toLowerCase().endsWith(".apk")) add("apk");
  if (!official && u.protocol === "http:" && signals.length === 0) add("plain_http");
  const score = Math.min(100, signals.reduce((s, x) => s + x.weight, 0));
  return { url: text, host, score, level: levelForScore(score), signals };
}
