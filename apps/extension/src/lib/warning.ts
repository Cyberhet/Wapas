// Maps network status + deterministic URL risk to what the extension does.
import type { RiskLevel } from "./heuristics.ts";
import type { Status } from "./types.ts";

export type WarningAction = "none" | "interstitial" | "block";

export const STATUS_RANK: Record<Status, number> = {
  unknown: 0, no_known_reports: 0, unverified_report: 1, suspicious: 2, high_risk: 3, verified_malicious: 4,
};

export interface WarningDecision {
  action: WarningAction;
  overrideAllowed: boolean;
  /** true when the request is stopped before it is sent (DNR); false = best-effort (webNavigation). */
  preRequest: boolean;
  financialBanner: boolean;
  riskLevel: RiskLevel;
}

/** risk_level reported in alerts: a high_risk/verified_malicious network status forces "high" (contract rule). */
export function combinedRiskLevel(status: Status, level: RiskLevel): RiskLevel {
  if (STATUS_RANK[status] >= 3) return "high";
  if (status === "suspicious" && (level === "none_found" || level === "low")) return "medium";
  return level;
}

export function decideWarning(status: Status, level: RiskLevel): WarningDecision {
  const riskLevel = combinedRiskLevel(status, level);
  const financialBanner = STATUS_RANK[status] >= 2 || level === "high";
  if (status === "verified_malicious") {
    return { action: "block", overrideAllowed: false, preRequest: true, financialBanner, riskLevel };
  }
  if (status === "high_risk") {
    return { action: "interstitial", overrideAllowed: true, preRequest: true, financialBanner, riskLevel };
  }
  if (status === "suspicious" || level === "high") {
    return { action: "interstitial", overrideAllowed: true, preRequest: false, financialBanner, riskLevel };
  }
  return { action: "none", overrideAllowed: true, preRequest: false, financialBanner, riskLevel };
}

/** i18n message key for a status. Never maps unknown/no_known_reports to a "safe" wording. */
export function statusMessageKey(status: Status): string {
  return `status_${status}`;
}

export function worstStatus(statuses: Status[]): Status {
  let best: Status = "unknown";
  for (const s of statuses) if (STATUS_RANK[s] > STATUS_RANK[best]) best = s;
  return best;
}
