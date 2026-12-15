// Builds declarativeNetRequest dynamic rules from the cached network feed.
// Only high_risk and verified_malicious indicators become redirect rules (pre-request, cannot leak).
// Suspicious ones are handled by the webNavigation path (see background.ts), which is best-effort.
import { normalizeUrl } from "./normalize.ts";
import type { FeedIndicator } from "./types.ts";

export const BLOCKING_STATUSES = new Set(["high_risk", "verified_malicious"]);
export const RULE_PRIORITY = 1;
export const OVERRIDE_PRIORITY = 100;
export const MAX_URL_RULES = 900; // regex rules are capped by Chrome at 1000 per extension
export const INTERSTITIAL_PATH = "/interstitial.html";

export interface DnrRule {
  id: number;
  priority: number;
  action: { type: "redirect" | "allow"; redirect?: { regexSubstitution: string } };
  condition: {
    regexFilter?: string;
    requestDomains?: string[];
    resourceTypes: string[];
    tabIds?: number[];
    isUrlFilterCaseSensitive?: boolean;
  };
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
}

/** Regex (RE2-compatible) matching a normalised URL as the browser would request it:
 *  same scheme/host/port/path, optional trailing slash, any query string. */
export function urlRegex(normalized: string): string | null {
  const u = (() => {
    try {
      return new URL(normalized);
    } catch {
      return null;
    }
  })();
  if (!u) return null;
  const port = u.port ? `:${u.port}` : "";
  const path = u.pathname === "/" ? "" : u.pathname.replace(/\/+$/, "");
  return `^(${escapeRegex(`${u.protocol}//${u.hostname}${port}${path}`)}/?(?:\\?[^#]*)?)$`;
}

export function buildDnrRules(indicators: FeedIndicator[], extensionOrigin: string): DnrRule[] {
  const target = `${extensionOrigin}${INTERSTITIAL_PATH}#\\1`;
  const domains = new Set<string>();
  const urls = new Set<string>();
  for (const ind of indicators) {
    if (!BLOCKING_STATUSES.has(ind.status)) continue;
    if (ind.type === "domain" && ind.value) domains.add(ind.value.toLowerCase());
    else if (ind.type === "url") {
      const n = normalizeUrl(ind.value);
      if (n) urls.add(n);
    }
  }
  const rules: DnrRule[] = [];
  let id = 1;
  if (domains.size) {
    rules.push({
      id: id++,
      priority: RULE_PRIORITY,
      action: { type: "redirect", redirect: { regexSubstitution: target } },
      condition: {
        regexFilter: "^(https?://.*)$",
        requestDomains: [...domains].sort(),
        resourceTypes: ["main_frame"],
      },
    });
  }
  for (const u of [...urls].sort().slice(0, MAX_URL_RULES)) {
    const re = urlRegex(u);
    if (!re) continue;
    rules.push({
      id: id++,
      priority: RULE_PRIORITY,
      action: { type: "redirect", redirect: { regexSubstitution: target } },
      condition: { regexFilter: re, resourceTypes: ["main_frame"], isUrlFilterCaseSensitive: false },
    });
  }
  return rules;
}

/** Session rule that lets one tab continue to one domain after an informed override. */
export function buildOverrideRule(id: number, tabId: number, domain: string): DnrRule {
  return {
    id,
    priority: OVERRIDE_PRIORITY,
    action: { type: "allow" },
    condition: { requestDomains: [domain], tabIds: [tabId], resourceTypes: ["main_frame"] },
  };
}
