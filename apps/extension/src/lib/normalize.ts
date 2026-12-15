// Client mirror of the contract's normalisation rules (NETWORK_API.md "Normalisation").
// The server is authoritative; this exists so cached feed entries can be matched offline.

export type IndicatorType = "phone" | "url" | "domain" | "upi" | "message_pattern" | "organization";

/** url: lowercase scheme+host, IDNA→punycode host, drop fragment, drop query, drop default port,
 *  strip trailing "/" on path. Only http/https. Returns null when invalid. */
export function normalizeUrl(raw: string): string | null {
  const s = String(raw).trim();
  if (!s || s.length > 2048) return null;
  let u: URL;
  try {
    // Like the server: a value without a scheme is treated as http://
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `http://${s}`);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (!u.hostname) return null;
  // WHATWG URL already lowercases scheme/host, converts IDN to punycode and drops default ports.
  let path = u.pathname;
  while (path.length > 0 && path.endsWith("/")) path = path.slice(0, -1);
  const port = u.port ? `:${u.port}` : "";
  return `${u.protocol}//${hostOf(u)}${port}${path}`;
}

function hostOf(u: URL): string {
  return u.hostname.toLowerCase().replace(/\.$/, "");
}

/** domain: host of the URL lowercased, punycode, leading "www." removed.
 *  Accepts either a URL or a bare host name. */
export function normalizeDomain(raw: string): string | null {
  const s = String(raw).trim();
  if (!s) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `http://${s}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  let host = hostOf(u);
  if (!host) return null;
  const isIp = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.startsWith("[");
  if (!host.includes(".") && !isIp) return null; // server requires a dotted name or an IP
  if (host.startsWith("www.")) host = host.slice(4);
  return host || null;
}

/** Candidate domains to look up for a host: itself and each parent (a.b.example → a.b.example, b.example).
 *  Mirrors DNR requestDomains semantics (a domain rule also matches its subdomains). */
export function domainCandidates(domain: string): string[] {
  const parts = domain.split(".");
  const out: string[] = [];
  for (let i = 0; i < parts.length - 1; i++) out.push(parts.slice(i).join("."));
  if (parts.length === 1) out.push(domain);
  return out;
}

export function indicatorKey(type: string, value: string): string {
  return `${type}|${value}`;
}
