# W.A.P.A.S. for Android

The Android client checks suspicious messages, links, and UPI IDs and can hand a saved incident to the web workspace. It uses Kotlin and Jetpack Compose, supports English and Hindi, and targets the shared Wapas API. [Network contract](../../packages/contracts/NETWORK_API.md)

## Install and pair

Install the **Android 0.6.0** APK on Android 10 or newer. The published build uses the live AWS service. To link it to the web workspace, open Network on the phone and enter a fresh code from **Connect a device** on the web dashboard. [APK and checksum](https://github.com/ThatKJ/Wapas/releases/tag/apps-2026-12-16) · [Network dashboard](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/network) · [Full v2 walkthrough](../../docs/demo-guide.md)

The redesigned Android screens are in the repository source. Build an APK from this directory to try them. [Release status](../../docs/network/STATUS.md)

## Modules

| Module | What | Needs |
|---|---|---|
| `core/` | Plain Kotlin/JVM: contract models, normalisation (mirrors the contract), offline rules (port of `wapas/engine/src/scam_check.ts`), feed cache and matching, OkHttp API client, repository | Maven Central only |
| `app/` | Android app: Compose UI, `CallScreeningService`, Keystore-encrypted token, JobScheduler feed sync, notifications | Android Gradle Plugin and AndroidX from Google Maven |
| `compilecheck/` | Only with `-Pwapas.coreOnly=true`. Type-checks **all** of `app/src/main/java`: platform code against `android.jar`, and Compose UI against the JetBrains Compose 1.7.3 desktop artifacts, with `R`/`BuildConfig` generated from `app/src/main/res` plus small stubs for androidx.activity/lifecycle. It exists for machines that cannot reach Google Maven. | Maven Central only |

## Build from source

Use JDK 17 or newer, Android SDK 35, and Build Tools 35.0.1. Configure the SDK in Android Studio or set `sdk.dir` in `local.properties`. The Gradle wrapper is included.

From the repository root:

```sh
cd apps/android
./gradlew assembleDebug
```

The output is `app/build/outputs/apk/debug/app-debug.apk`. The debug build defaults to `http://10.0.2.2:8765` for an emulator running alongside the local web/API server. For a USB-connected phone, run `adb reverse tcp:8765 tcp:8765` and set the debug app’s API address to `http://127.0.0.1:8765` in Network settings. Debug cleartext is limited to the emulator host and loopback.

```sh
./gradlew assembleRelease
```

The release build defaults to the Mumbai AWS HTTPS endpoint. At build time you can override the base with `-Pwapas.apiBaseUrl=…` and `-Pwapas.webBaseUrl=…`. A release build without a configured keystore uses the debug key for local sideload testing. [Build configuration](app/build.gradle.kts) · [Local server setup](../../docs/demo-guide.md#use-a-local-backend)

## Tests

```sh
./gradlew :core:test -Pwapas.coreOnly=true
./gradlew :core:test -Pwapas.coreOnly=true -Dwapas.devServer=http://127.0.0.1:8766
```
- `NormalizeTest`, `ContractTest`: normalisation rules and the enums/fixtures read from `packages/contracts/network.json`.
- `LocalRulesTest`: offline rules, OTP redaction, and how feed statuses force `high`.
- `FeedAndUpiTest`: feed merge/downgrade/removal, call-number matching, file store, and `upi://` parsing.
- `RepositoryTest` (MockWebServer): auth header, `Idempotency-Key`, `source_platform: android`, incremental `since=` sync, offline fallbacks, and the privacy-gated `warning_shown` alert.
- `DevServerIntegrationTest`: runs against the real dev server on port 8766. From `wapas/`, stage assets with `python3 scripts/stage_public.py` and start it with `python3 scripts/dev_server.py 8766`. It creates an account, analyses the demo SMS, reports (and replays the idempotency key), looks up, syncs the feed, lists alerts, creates an incident and unpairs. It also checks that client normalisation equals the server's on 17 cases. If the server is unreachable, the test is skipped.

## Permissions

| Permission / role | Why | If denied |
|---|---|---|
| `INTERNET`, `ACCESS_NETWORK_STATE` | API and feed sync | – |
| `POST_NOTIFICATIONS` (13+) | Call warnings | Home shows "Notifications are off". Call protection is **not** shown as active. |
| `ROLE_CALL_SCREENING` (RoleManager) | Check incoming numbers | Home shows "Call screening not allowed yet". Protection is **not** shown as active. |

The app does **not** request `READ_SMS`, `RECEIVE_SMS`, `RECORD_AUDIO`, `READ_CALL_LOG` or `CALL_PHONE`. 1930 opens the dialer through `ACTION_DIAL`, and you press call yourself.

## Capability matrix

| Capability | Status |
|---|---|
| Check a pasted or shared message (`ACTION_SEND text/plain`) → `/v1/analyze/message` | Supported |
| Offline message check (local rules + saved feed), labelled "Checked offline" | Supported |
| Look up a number, link, website or UPI ID → `/v1/indicators/lookup`, with offline fallback to the saved feed | Supported |
| Parse a pasted `upi://pay?...` link, or open one from another app (VIEW `upi:`), to check the payee | Supported. The payment is never completed or forwarded. |
| Scan a QR code in the app | Not included. A QR scanner app can hand the `upi://` link to W.A.P.A.S. instead. |
| Report to the network (`POST /v1/reports`, `Idempotency-Key`, `source_platform: android`) | Supported (needs an account) |
| Create an account or pair with a code, Keystore AES-GCM token storage, unpair (revokes the token) | Supported |
| Feed sync: every 6 h through JobScheduler plus manual "Sync now"; shows last sync, `generated_at` and errors | Supported |
| Alerts list; `warning_shown` posted only when paired and `log_encounters` is true | Supported |
| Call warnings from the **local** feed (no network while a call rings), with an explainable notification | Depends on permissions (call-screening role + notifications) |
| Auto-block calls | Not done on purpose. Calls are always allowed. |
| Create an incident from a checked message plus evidence (message with OTP-like digits redacted, and the generated explanation); open `<web>/?incident=<id>#recover` | Supported (needs an account) |
| Offline emergency help: 1930 dial, cybercrime.gov.in, "Stop the next debit" checklist in English and Hindi | Supported (no account or network needed) |
| Read SMS inbox automatically | Not possible by design (no SMS permissions) |
| Call audio, recording, voice or deepfake analysis | Not possible or not implemented, and not shown in the app |

## Honesty rules applied
- `unknown` and `no_known_reports` are never shown as safe. Both always come with "this does not mean it is safe".
- Analysis is labelled "Rule-based check" and never "AI". Score is described as a sum of rule weights, not a probability.
- When the network is unreachable, the app says so and keeps showing the saved feed with its `generated_at`.
- The text of a message check is kept in memory only. Excerpts and uploaded evidence have OTP-like 4–8 digit runs redacted.

## Strings
`tools/gen_strings.py` generates both `strings.xml` files from one table, so English and Hindi keys can't drift. Edit the table, then run `python3 tools/gen_strings.py`.
