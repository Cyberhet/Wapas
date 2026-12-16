export type Status = "unknown" | "no_known_reports" | "unverified_report" | "suspicious" | "high_risk" | "verified_malicious";

export interface FeedIndicator {
  type: string;
  value: string;
  status: Status;
  report_count: number;
  updated_at?: string;
}

export interface FeedCache {
  generated_at: string | null;
  cursor: string | null;
  items: Record<string, FeedIndicator>; // key "type|value"
  last_sync_at: string | null; // local clock, when a sync last succeeded
  last_attempt_at: string | null;
  last_error: string | null; // "offline" | "unauthorized" | http code etc.
}

export interface Settings {
  apiBase: string;
  webBase: string; // where the website (dashboard + recovery) is served; same origin as API in dev
  paused: boolean;
  lang: "auto" | "en" | "hi";
  modules: { preClick: boolean; financial: boolean; xray: boolean };
  privacy: { log_encounters: boolean; share_reports: boolean };
}

export interface Account {
  account_id: string;
  device_id: string;
  device_token: string;
}

/** Replaced at build time (scripts/build.mjs, WAPAS_DEFAULT_API); unit tests run the source directly. */
declare const __WAPAS_DEFAULT_API__: string | undefined;
export const DEFAULT_API_BASE: string =
  typeof __WAPAS_DEFAULT_API__ === "string" ? __WAPAS_DEFAULT_API__ : "http://127.0.0.1:8765";

export const DEFAULT_SETTINGS: Settings = {
  apiBase: DEFAULT_API_BASE,
  webBase: "",
  paused: false,
  lang: "auto",
  modules: { preClick: true, financial: true, xray: true },
  privacy: { log_encounters: true, share_reports: true },
};

export const EMPTY_FEED: FeedCache = {
  generated_at: null, cursor: null, items: {}, last_sync_at: null, last_attempt_at: null, last_error: null,
};

/** Counters kept on this device only: how often W.A.P.A.S. warned, flagged a link or sent a report. */
export interface Stats {
  warnings: number;
  xray: number;
  reports: number;
  since: string;
}

/** Golden-hour timer after money is lost. Local only. */
export interface Golden {
  startedAt: number;
  steps: Record<string, boolean>;
}
