# W.A.P.A.S. Network — implementation status (15 Dec 2026, branch `reconstruct/network`)

Labels: VERIFIED = implemented and tests executed here. ENV = implemented, needs environment validation. PERM = permission dependent. DEFERRED. BLOCKED.

| Area | Status | Evidence / where |
|---|---|---|
| Shared contract + design tokens | VERIFIED | `packages/contracts/NETWORK_API.md`, `network.json`, `packages/design-tokens/tokens.json` |
| Backend `/v1` (identity, pairing, revocation, analysis, reports, reputation, feed, chains, alerts, incidents, Evidence Capsule, privacy, export, deletion) | VERIFIED locally | `wapas/backend/network.py`, `network_rules.py`; `backend/test_network.py` 39/39; DynamoDB path via moto 1/1 |
| Backend on AWS (NetworkTable, evidence bucket, IAM in `wapas/infra/template.yaml`) | BLOCKED (not deployed) | cfn-lint + `validate:infra` pass. AWS keys in this environment are rejected; deploy needs Kirtan's approval (CLAUDE.md). |
| Existing recovery + RBI engine | VERIFIED unchanged | `npm test` 228/228 JS + Python; `test:api` 64/64; `test:bank-reply` 17+6; holdout 27/28 (WH24 documented) |
| Website command centre (`wapas/web/network.*`) | VERIFIED locally | `tests/network_journey.py` 16/16; `browser_journey` 0 issues, `ui_audit` 0, `visual_regression` 2490 assertions 0 issues, simplicity 33/33 |
| Browser extension (MV3) | VERIFIED locally | `apps/extension`: 26/26 unit, manifest check, Playwright e2e 14/14 in Chromium against real backend |
| Android core (normalisation, rules, feed, API client) | VERIFIED | `apps/android`: 42 JVM tests (`:core:test`), Compose app type-checked against android.jar + Compose desktop libs |
| Android APK | BLOCKED | `dl.google.com` blocked in the built-in cloud environment (AGP/AndroidX artifacts redirect there). A `wapas` environment allowing it was created; build in a new thread on it or on a Mac: `cd apps/android && ./gradlew assembleDebug`. Not run on a device/emulator. |
| Android call screening | PERM + ENV | `CallScreeningService` with ROLE_CALL_SCREENING; local cache only; never auto-blocks. Untested on device. |
| Cross-product flow (Android report → extension feed → web incident → recovery → capsule) | VERIFIED at API level | `tests/integration/demo_flow.py` 26/26 over real HTTP with per-product device tokens. UI flows are covered per product above. |
| Voice / deepfake detection (Android, web meetings) | DEFERRED | No licensed, tested model; not shown in any UI. |
| Cognito | DEFERRED | Device-token identity instead (hashed tokens, pairing codes, revocation); no new infra. |
| Rate limits | ENV | In-process per Lambda instance; API Gateway throttling still applies. Not a global limit. |

Known limitations: reputation is report counting with documented thresholds, not validated trust; Sybil resistance is limited to per-IP account-creation limits; "verified_malicious" ships empty; the Android UI has not run on a device.
