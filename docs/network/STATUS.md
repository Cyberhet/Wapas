# W.A.P.A.S. Network — implementation status (16 Dec 2026, branch `reconstruct/network`)

Labels: VERIFIED = implemented and tests executed here. CONTROLLED DEMO = runs for real but on labelled demo data. ENV = implemented, needs environment validation. PERM = permission dependent. DEFERRED. BLOCKED.

| Area | Status | Evidence / where |
|---|---|---|
| Shared contract + design tokens | VERIFIED | `packages/contracts/NETWORK_API.md`, `network.json`, `packages/design-tokens/tokens.json` |
| Backend `/v1` (identity, pairing, revocation, analysis, reports, reputation, feed, chains, alerts, incidents, Evidence Capsule, privacy, export, deletion) | VERIFIED locally | `wapas/backend/network.py`, `network_rules.py`; `backend/test_network.py` 39/39; DynamoDB path via moto 1/1 |
| Backend on AWS (NetworkTable, evidence bucket, IAM in `wapas/infra/template.yaml`) | BLOCKED (not deployed) | cfn-lint + `validate:infra` pass. 16 Dec: no AWS credentials on the release Mac (AWS CLI installed, no profile). Deploy also needs Kirtan's approval (CLAUDE.md). Everything below runs against the local backend. |
| Existing recovery + RBI engine | VERIFIED unchanged | `npm test` 228/228 JS + Python; `test:api` 64/64; `test:bank-reply` 17+6; holdout 27/28 (WH24 documented) |
| Website command centre (`wapas/web/network.*`) | VERIFIED locally | `tests/network_journey.py` 16/16; `browser_journey` 0 issues, `ui_audit` 0, `visual_regression` 2490 assertions 0 issues, simplicity 33/33 |
| Browser extension (MV3) | VERIFIED locally | `apps/extension`: 26/26 unit, manifest check, Playwright e2e 14/14 in Chromium against real backend |
| Android core (normalisation, rules, feed, API client) | VERIFIED | `apps/android`: 42 JVM tests (`:core:test`), Compose app type-checked against android.jar + Compose desktop libs |
| Android APK | VERIFIED | Built on macOS 16 Dec with the locked toolchain (`./gradlew assembleDebug`) → `apps/android/app/build/outputs/apk/debug/app-debug.apk`. Ran on an Android 34 arm64 emulator: launch; notification and call-screening denial (no crash, status stays Off); role grant; shared-SMS check (rule-based, reasons quoted, query masked); link/UPI/`upi://` lookups; account create and pairing by code; report → backend `unverified_report`; incident saved and visible to the paired web account, OTP redacted, evidence hashes verify in the capsule; offline check labelled as offline; revoked token now shows Not linked (fixed, `611dc62`). Screenshots in `docs/network/android-emulator/`. |
| Android call screening | PERM, VERIFIED on emulator | Simulated call (`adb emu gsm call`) from a number reported by two demo accounts → notification "Caller marked: Suspicious … Reports are claims, not proof."; the call still rang (never blocks). Not yet tried on a physical phone or carrier call. |
| Cross-product flow (Android report → extension feed → web incident → recovery → capsule) | VERIFIED at API level; CONTROLLED DEMO in the UIs | `tests/integration/demo_flow.py` 26/26 over real HTTP. 16 Dec: real Android UI → backend → web account checked on the emulator (above). Live script: `docs/demo-guide.md`; `tests/integration/demo_seed.py` adds the two labelled corroborating demo reports. |
| Voice / deepfake detection (Android, web meetings) | DEFERRED | No licensed, tested model; not shown in any UI. |
| Cognito | DEFERRED | Device-token identity instead (hashed tokens, pairing codes, revocation); no new infra. |
| Rate limits | ENV | In-process per Lambda instance; API Gateway throttling still applies. Not a global limit. |

## Test run, 16 Dec 2026 (macOS, this branch)

| Suite | Result |
|---|---|
| Android `:core:test` | 44/44 (2 new: revoked token) |
| Android APK on emulator | manual checks above, 0 crashes |
| Backend `/v1` `backend/test_network.py` | 39/39 |
| Cross-product `tests/integration/demo_flow.py` | 26/26 |
| Extension unit + manifest | 26/26, manifest OK |
| Extension e2e (Chromium, real backend) | 14/14 |
| Website `tests/network_journey.py` | 16/16 |
| Engine/JS `npm test` | 228/228 |
| API `test:api` | 64/64 |
| Bank reply `test:bank-reply` | 17/17 |
| Holdout `test:holdout` | 27/28, WH24 only (documented, pre-existing) |
| Signature contradiction | OK |
| Security red-team | 19/19 |

Not re-run on 16 Dec: the visual regression (2,490 checks) and the full `verify:all` gate.

Known limitations: reputation is report counting with documented thresholds, not validated trust; Sybil resistance is limited to per-IP account-creation limits; "verified_malicious" ships empty; the Android app has run on an emulator only, not a physical phone.
