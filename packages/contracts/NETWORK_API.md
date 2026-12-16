# W.A.P.A.S. Network API — v1 (single source of truth)

Owner: lead agent. Clients (web, Android, extension) consume this; only the lead changes it.
Machine-readable schema: `openapi.yaml` (same content). Shared enums and fixtures: `network.json`.
Server: `wapas/backend/network.py`, mounted by `wapas/backend/app.py` under `/v1`.
Local dev: `cd wapas && python3 scripts/dev_server.py 8765` → base URL `http://127.0.0.1:8765`.
Android emulator reaches the host at `http://10.0.2.2:8765`.

## Conventions
- JSON in/out, UTF-8. Max request body 64 KiB (evidence: 2 MiB, base64).
- Timestamps: ISO 8601 UTC strings, e.g. `2026-12-15T16:00:00Z`.
- IDs are opaque strings with prefixes: `acc_`, `dev_`, `rep_`, `inc_`, `evd_`, `alr_`.
- Errors: HTTP status + `{"error": {"code": "snake_case", "message": "human text"}}`.
  Codes: `bad_request` 400, `unauthorized` 401, `forbidden` 403, `not_found` 404,
  `conflict` 409, `payload_too_large` 413, `rate_limited` 429, `internal` 500.
- Pagination: `?limit=` (default 50, max 200) and `?cursor=`; responses include `next_cursor` (null when done).
- Auth: `Authorization: Bearer <device_token>`. One token per device; tokens are 256-bit random, server
  stores only SHA-256. Every authenticated call is scoped to the token's account. Client-supplied
  account IDs are never trusted.
- Writes that create records accept `Idempotency-Key: <uuid>` (reports, incidents, evidence). Same key
  from the same account returns the original record with HTTP 200 instead of 201.
- No auth needed: `/health`, `/v1/analyze/*`, emergency guidance and the existing recovery
  engine endpoints. Emergency help never requires an account.

## Shared enums
- `platform`: `web` | `android` | `extension`
- `indicator.type`: `phone` | `url` | `domain` | `upi` | `message_pattern` | `organization`
- `risk.level` (analysis of one input, deterministic): `none_found` | `low` | `medium` | `high`
- `status` (network reputation of an indicator):
  - `unknown` — not a valid/known indicator, or never seen by the network
  - `no_known_reports` — valid indicator, no reports. NOT a statement that it is safe.
  - `unverified_report` — reported by exactly one account
  - `suspicious` — reported by ≥2 independent accounts
  - `high_risk` — reported by ≥3 independent accounts, or ≥2 accounts AND a high deterministic risk
  - `verified_malicious` — only from the operator-curated verified list (no user reports can reach it)
  Reports older than 90 days stop counting (handles reassigned phone numbers). A dispute
  (`category: "not_scam"`) from an independent account subtracts one corroboration.
- `report.category`: `phishing` | `payment_fraud` | `impersonation` | `fake_kyc` | `digital_arrest`
  | `job_investment` | `otp_request` | `other` | `not_scam`
- `incident.status`: `open` | `reported_to_bank` | `reported_to_1930` | `recovery_in_progress` | `closed`
- `evidence.kind`: `message_text` | `url` | `note` | `screenshot` | `transaction_ref` | `page_metadata`
- `evidence.origin`: `original` (user-supplied) | `generated` (produced by W.A.P.A.S, e.g. a risk explanation)
- `alert.kind`: `warning_shown` | `report_submitted` | `incident_created` | `network_match`

## Normalisation (server is authoritative; clients mirror for offline matching)
- phone: strip spaces/dashes/parens; `0XXXXXXXXXX` or 10-digit Indian mobile → `+91XXXXXXXXXX`; keep other `+` E.164. 8–15 digits else invalid.
- url: lowercase scheme+host, IDNA→punycode host, drop fragment, drop query string, drop default port, strip trailing `/` on path. Only http/https.
- domain: registrable host of the URL lowercased, punycode, leading `www.` removed.
- upi: lowercase, trim; must match `^[a-z0-9.\-_]{2,256}@[a-z][a-z0-9.\-]{1,64}$`.

## Endpoints

### Identity and devices
| Method | Path | Auth | Body → Response |
|---|---|---|---|
| POST | `/v1/accounts` | none | `{device:{platform,label}}` → 201 `{account_id, device_id, device_token}` |
| GET | `/v1/me` | yes | → `{account_id, device_id, platform, created_at, privacy}` |
| POST | `/v1/devices/pair-codes` | yes | → 201 `{code, expires_at}` (8 chars A–Z2–9, 10 min, single use) |
| POST | `/v1/devices/pair` | none | `{code, device:{platform,label}}` → 201 `{account_id, device_id, device_token}` |
| GET | `/v1/devices` | yes | → `{devices:[{device_id, platform, label, created_at, last_seen_at, current}]}` |
| DELETE | `/v1/devices/{device_id}` | yes | → 204. Revokes that device's token (own device = logout). |

### Deterministic analysis (no auth, nothing stored)
| POST | `/v1/analyze/url` | `{url}` → `Assessment` |
| POST | `/v1/analyze/message` | `{text, lang?}` → `Assessment` (text ≤ 5,000 chars; never stored; OTP-like digit runs are redacted in `excerpt` fields) |
| GET | `/v1/indicators/lookup?type=&value=` | → `IndicatorStatus` (auth optional) |

`Assessment`:
```json
{"engine": "deterministic-rules", "engine_version": "net-1",
 "risk": {"level": "high", "score": 78},
 "signals": [{"id": "otp_request", "label": "Asks for an OTP", "label_hi": "OTP माँगता है",
              "weight": 30, "excerpt": "share the ****** you received"}],
 "indicators": [{"type": "url", "value": "https://sbi-kyc-update.example/login", "status": "suspicious",
                 "report_count": 2}],
 "advice": ["Do not share OTPs, UPI PINs or passwords with anyone."],
 "advice_hi": ["..."],
 "disclaimer": "Rule-based check. It can miss scams and can flag genuine messages."}
```
`score` is the sum of rule weights capped at 100 (not a probability). `level`: 0 → none_found, 1–29 low, 30–59 medium, ≥60 high. A network status of `high_risk`/`verified_malicious` on any extracted indicator forces level `high`.

`IndicatorStatus`:
```json
{"indicator": {"type": "domain", "value": "sbi-kyc-update.example"}, "valid": true,
 "status": "suspicious", "report_count": 2, "independent_reporters": 2,
 "platforms": ["android", "extension"], "categories": ["phishing"],
 "first_reported_at": "...", "last_reported_at": "...", "explanation": "Reported by 2 separate accounts. Reports are claims, not proof."}
```

### Collective intelligence (auth)
| POST | `/v1/reports` | `{indicator:{type,value}, category, source_platform, note?, incident_id?, related?:[{type,value}]}` → 201 `{report_id, indicator_status: IndicatorStatus, duplicate:false}`. Same account + same indicator within 24 h → 200 with `duplicate:true` (does not count twice). Rate limit 20 reports / account / hour. `note` ≤ 500 chars, never distributed. |
| GET | `/v1/reports` | own reports → `{reports:[...], next_cursor}` |
| DELETE | `/v1/reports/{report_id}` | withdraw own report → 204, status recomputed |
| GET | `/v1/intel/feed?since=` | → `{generated_at, cursor, indicators:[{type,value,status,report_count,updated_at}]}` Only `suspicious`, `high_risk`, `verified_malicious` are distributed (a single report never reaches other users' caches). `since` = previous `cursor` for incremental sync. |
| GET | `/v1/intel/chains?type=&value=` | → `{indicator, links:[{type,value,status,relation,evidence_count}]}` `relation`: `same_report` (reported together, exact) or `same_incident` (in one incident, exact). No inferred links. Links that come from another account's private report or incident are shown only when the linked indicator is `suspicious` or above. |

### Alerts (auth) — cross-device activity for this account
| POST | `/v1/alerts` | `{kind, platform, indicator?, risk_level?, title}` → 201 alert. Only sent when privacy `log_encounters` is true. |
| GET | `/v1/alerts?since=` | → `{alerts:[{alert_id, kind, platform, device_id, indicator, risk_level, title, created_at}], next_cursor}` Includes `network_match` alerts the server creates when an indicator this account encountered/reported is later raised to `suspicious` or above. |

### Incidents and Evidence Capsule (auth, owner-only)
| POST | `/v1/incidents` | `{title, description?, source_platform, indicators?:[{type,value}], occurred_at?}` → 201 Incident |
| GET | `/v1/incidents` | → `{incidents:[Incident], next_cursor}` |
| GET | `/v1/incidents/{id}` | → Incident with `evidence:[Evidence]` (metadata, no content) |
| PATCH | `/v1/incidents/{id}` | `{status?, title?, description?, recovery_case_id?}` → Incident |
| DELETE | `/v1/incidents/{id}` | → 204, deletes evidence too |
| POST | `/v1/incidents/{id}/evidence` | `{kind, origin, content? (text ≤ 20k), content_base64? (png/jpeg/webp ≤ 2 MiB, magic-byte checked), mime_type?, captured_at?, source_platform}` → 201 Evidence `{evidence_id, kind, origin, sha256, size_bytes, captured_at, received_at, source_platform, device_id}` |
| GET | `/v1/incidents/{id}/evidence/{evidence_id}` | → Evidence with `content` or `content_base64` |
| DELETE | `/v1/incidents/{id}/evidence/{evidence_id}` | → 204 |
| GET | `/v1/incidents/{id}/capsule` | → Evidence Capsule export: `{capsule_version:1, exported_at, incident, evidence:[{...metadata, sha256, content|content_base64}], timeline:[...], statement}` `statement` explains: hashes show the file has not changed since W.A.P.A.S received it; they do not prove the incident happened. |

Incident: `{incident_id, title, description, status, source_platform, created_at, updated_at, occurred_at, indicators:[IndicatorStatus], recovery_case_id, evidence_count}`.

### Privacy and data rights (auth)
| GET/PUT | `/v1/privacy` | `{share_reports: bool (default true), log_encounters: bool (default true), evidence_retention_days: 30|90|365 (default 90)}` |
| GET | `/v1/export` | → everything stored for this account (account, devices without tokens, reports, alerts, incidents with evidence) |
| DELETE | `/v1/account` | → 204. Deletes account, devices, alerts, incidents, evidence and withdraws all its reports (statuses recomputed). |

### Recovery and RBI regulatory engine (existing, unchanged, no auth)
Reuse as-is: `POST /assess {facts, asOf}`, `POST /simulate`, `GET /rules/packs`, `POST /cases` (per-case bearer
token workspace), `POST /intake`. Clients link a recovery case to an incident with
`PATCH /v1/incidents/{id} {recovery_case_id}`. Deep link for handoff from Android/extension:
`<web>/?incident=<incident_id>#recover` (web reads it after pairing).

## Honesty rules every client must follow
- Show `status` labels verbatim in meaning: never render `no_known_reports` or `unknown` as "safe".
- Label analysis as "Rule-based check", never "AI".
- Never display counts, savings or statistics that are not from these endpoints.
- If the backend is unreachable, say so; keep showing cached feed data with its `generated_at`.
