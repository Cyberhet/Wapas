# W.A.P.A.S. Network: 3-minute demo guide

Three products, one backend: the phone spots a scam text and reports it, the extension warns on the same link, and the website shows the incident, runs recovery and exports the evidence. Every step goes through the real `/v1` API. Nothing is staged in the UI.

All demo data is **CONTROLLED DEMONSTRATION DATA** from `packages/contracts/network.json` (`demo` block). It uses the reserved `.example` test domain and the number `+91 98765 43210`. Say so if anyone asks.

The recovery-only finals script (voice input, delay calculator) is in `finals/FINALS_PLAYBOOK.md` §5. This guide covers the network demo. The recovery part below uses the same screens.

## Setup (do this 15 minutes before you go on)

Everything runs on one laptop. It doesn't need venue Wi-Fi.

**1. Backend (fresh, empty).** The local server keeps data in memory, so a restart gives clean counts. Restart it after any test run.
```bash
cd wapas && npm ci && npm run build:engine && npm run stage:public
python3 scripts/dev_server.py 8765          # health: http://127.0.0.1:8765/health
```
If the AWS stack is deployed, use its API URL everywhere below instead of `http://127.0.0.1:8765`. (Not deployed as of 16 Dec. See `docs/network/STATUS.md`.)

**2. Website.** Open `http://127.0.0.1:8765/network.html` → create an account → **Connect a device** → note the 8-character code (valid 10 minutes, single use). Make one code for the phone and one for the extension.

**3. Android.** APK: `apps/android/app/build/outputs/apk/debug/app-debug.apk` (build: `cd apps/android && ./gradlew assembleDebug`).
- Emulator: `adb install -r app-debug.apk`. The debug build already points at `http://10.0.2.2:8765`.
- Real phone over USB (no Wi-Fi needed): `adb install -r app-debug.apk`, `adb reverse tcp:8765 tcp:8765`, then in the app go to **Network → Settings → Network API address** = `http://127.0.0.1:8765` → **Save**.
- In the app: **Allow call screening**, then **Allow notifications** (Home shows "On — incoming calls are checked on this phone"). Then **Network → Pairing code** → **Link with code**.

**4. Extension.** `chrome://extensions` → Developer mode → **Load unpacked** → `apps/extension/dist/ext` (or unzip `apps/extension/dist/wapas-extension.zip`; build with `cd apps/extension && npm ci && npm run package`). Options → API base URL `http://127.0.0.1:8765`. Popup → **Pairing code** → connect.

**5. Have ready.** The demo SMS in the phone's clipboard or a notes app (text below). A terminal open at the repo root for the seed step. The website on the dashboard tab.

> Dear customer your SBI KYC is expiring today. Update now at https://sbi-kyc-update.example/login?ref=9123 or your account will be blocked. Share the OTP sent to you with our officer. Call +91 98765 43210

## Demo on the live AWS stack (instead of a laptop server)

Live base: `https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev` (website at `/dev/`, Network at `/dev/network.html`). Data persists there and is shared with every linked device, so clean up afterwards.

- **Android:** release APK `cd apps/android && ./gradlew assembleRelease` → `app/build/outputs/apk/release/app-release.apk`. It defaults to the live base and is HTTPS-only. Install with `adb install -r`, or copy it to the phone.
- **Extension:** `cd apps/extension && npm ci && npm run package` → `dist/wapas-extension.zip` (default server: the live base). Load unpacked from `dist/ext`.
- **Seed step:** `python3 tests/integration/demo_seed.py https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev`. On this Mac's python.org Python, first `export SSL_CERT_FILE=/etc/ssl/cert.pem`.
- **Straight after the demo:** `python3 tests/integration/demo_seed.py <live base> --remove`, then delete the demo account from the website (**Settings → Delete account**). Both withdraw their reports, so `sbi-kyc-update.example` leaves the shared feed.
- **Rehearse without touching the UI:** `python3 tests/integration/demo_flow.py --base <live base>` runs the whole cross-product flow over HTTP and deletes everything it created.

## The script (rehearse to 2:45)

| Time | Screen | Do | Say |
|---|---|---|---|
| 0:00–0:25 | Phone | Share the SMS to W.A.P.A.S. (or paste it on **Message** → **Check**) | "A KYC scam text. W.A.P.A.S. flags it **High** with a rule-based check, not AI. Every reason quotes the exact words: the KYC threat, the lookalike SBI link, the OTP request. The `?ref=` code is masked." |
| 0:25–0:45 | Phone | Scroll to the link → **Report** → **Fake link / phishing** → **Send report**. Then **Save as incident**. | "One report is a claim, not proof, so the network marks it *unverified* and doesn't push it to anyone yet." |
| 0:45–0:55 | Terminal | `python3 tests/integration/demo_seed.py http://127.0.0.1:8765` → prints `high_risk (3 separate accounts)` | "Two other people on the network report the same link. These are demo accounts, labelled as such. Three separate accounts: now it's shared." |
| 0:55–1:20 | Laptop Chrome | Extension popup → **Sync now** → open `https://sbi-kyc-update.example/login` | "The extension never lets that request leave the browser. The warning shows the network status, how many separate accounts reported it, and when the list was synced. Go back, report, or continue after an informed tick box." |
| 1:20–1:40 | Website | Dashboard → **Your incidents** → the Android incident → evidence | "The incident from the phone is here, on the same account. The original message is stored with the OTP already redacted on the phone, and the generated explanation is marked *generated*, kept apart from the original." |
| 1:40–2:35 | Website | **Start recovery** on that incident → the recovery flow → **Understand bank reply** → **Fill sample reply** → **Classify** → flip to the 2027 rules | The red-pen moment from the playbook: "The bank says 'you shared the OTP'. Wapas checks the reply against what RBI says it had to contain, under today's 2017 rules, and separately under the directions that take effect on 1 Jan 2027." |
| 2:35–2:50 | Website | **Export Evidence Capsule (JSON)** | "Everything in one file: SHA-256 hashes show it hasn't changed since we received it. They don't prove the fraud happened, and the file says so." |
| 2:50–3:00 | Close | — | "Prevent on the phone, protect in the browser, recover on the web. One network. *Wapas* means *back*." |

**Optional, for Q&A (emulator only):** `adb emu gsm call 9876543210` after that number has been reported by two accounts. The notification reads "Caller marked: Suspicious … Reports are claims, not proof." The call still rings: W.A.P.A.S. warns and never blocks. (Screenshot: `docs/network/android-emulator/call-warning.png`.)

## If something fails

| Problem | Do this |
|---|---|
| Venue Wi-Fi is down | Nothing changes. Backend, website and extension are on `localhost`. Use the emulator or a USB phone with `adb reverse`. |
| Phone can't reach the backend | **Message → Check** still works offline and says "Checked offline on this phone". Skip the report step and say so. |
| Backend crashed or restarted | Restart it (data is gone, since it's in memory). The phone now shows "Not linked" by itself. Re-pair all three with fresh codes, then re-run the seed. Takes about 2 minutes. |
| Extension shows no network warning | Press **Sync now**. Even without the feed, its rule-based lookalike check flags `sbi-kyc-update.example` (best effort; the page says so). |
| Everything is broken | Run `python3 tests/integration/demo_flow.py`. It runs the same phone → extension → website flow over real HTTP and prints 26 checks. Show the output. |

## Never say

- "AI detects scams." The detection is rule-based and deterministic. AI (Bedrock) is optional and off by default.
- Anything about voice, deepfake or call-audio analysis. It's not built and not shown in any UI.
- "Blocks UPI payments" or "blocks calls". The product warns; it never blocks a transaction or a call.
- "Running on AWS", unless the stack has actually been deployed and you've checked its URL that day.
- "Reported means scam." Reports are claims. "No known reports" doesn't mean safe.
- That a refund is guaranteed, or that the 2027 directions are in force today. They take effect on 1 Jan 2027.
