// Local (offline) assessment: cached network feed + deterministic URL checks.
import { assessUrl, type UrlAssessment } from "./heuristics.ts";
import { domainCandidates, indicatorKey, normalizeDomain, normalizeUrl } from "./normalize.ts";
import type { FeedIndicator, Status } from "./types.ts";
import { decideWarning, STATUS_RANK, type WarningDecision } from "./warning.ts";

export interface LocalAssessment {
  url: string;
  normalizedUrl: string | null;
  domain: string | null;
  /** Status from the local feed cache only. The cache holds suspicious+ entries, so absence = "unknown"
   *  locally (the popup may refine it with a live lookup). */
  status: Status;
  match: FeedIndicator | null;
  heuristics: UrlAssessment;
  decision: WarningDecision;
}

export function matchFeed(items: Record<string, FeedIndicator>, url: string): FeedIndicator | null {
  const nUrl = normalizeUrl(url);
  const domain = normalizeDomain(url);
  let best: FeedIndicator | null = null;
  const consider = (f: FeedIndicator | undefined) => {
    if (f && (!best || STATUS_RANK[f.status] > STATUS_RANK[best.status])) best = f;
  };
  if (nUrl) consider(items[indicatorKey("url", nUrl)]);
  if (domain) for (const d of domainCandidates(domain)) consider(items[indicatorKey("domain", d)]);
  return best;
}

export function assessLocal(items: Record<string, FeedIndicator>, url: string): LocalAssessment {
  const match = matchFeed(items, url);
  const status: Status = match ? match.status : "unknown";
  const heuristics = assessUrl(url);
  return {
    url,
    normalizedUrl: normalizeUrl(url),
    domain: normalizeDomain(url),
    status,
    match,
    heuristics,
    decision: decideWarning(status, heuristics.level),
  };
}
