# W.A.P.A.S. Network: 3-minute demo guide

Three products, one backend: the phone spots a scam text and reports it, the extension warns on the same link, and the website shows the incident, runs recovery and exports the evidence. Every step goes through the real `/v1` API. Nothing is staged in the UI.

All demo data is **CONTROLLED DEMONSTRATION DATA** from `packages/contracts/network.json` (`demo` block). It uses the reserved `.example` test domain and the number `+91 98765 43210`. Say so if anyone asks.

The recovery-only finals script (voice input, delay calculator) is in `finals/FINALS_PLAYBOOK.md` §5. This guide covers the network demo. The recovery part below uses the same screens.

## Local fallback setup

Prepare this before going to the venue. Start the live build for judging when the network is available. The local server runs on the laptop and works with the emulator or a USB-connected phone.

**1. Backend (fresh, empty).** The local server keeps data in memory, so a restart gives clean counts. Restart it after any test run.
```bash
cd wapas && npm ci && npm run build:engine && npm run stage:public
python3 scripts/dev_server.py 8765          # health: http://127.0.0.1:8765/health
```

**2. Website.** Open `http://127.0.0.1:8765/network.html` → create an account → **Connect a device** → note the 8-character code (valid 10 minutes, single use). Make one code for the phone and one for the extension.

**3. Android.** APK: `apps/android/app/build/outputs/apk/debug/app-debug.apk` (build: `cd apps/android && ./gradlew assembleDebug`).
- Emulator: `adb install -r app-debug.apk`. The debug build already points at `http://10.0.2.2:8765`.
- Real phone over USB (no Wi-Fi needed): `adb install -r app-debug.apk`, `adb reverse tcp:8765 tcp:8765`, then in the app go to **Network → Settings → Network API address** = `http://127.0.0.1:8765` → **Save**.
- In the app: **Allow call screening**, then **Allow notifications** (Home shows "On — incoming calls are checked on this phone"). Then **Network → Pairing code** → **Link with code**.

**4. Extension.** `chrome://extensions` → Developer mode → **Load unpacked** → `apps/extension/dist/ext` (or unzip `apps/extension/dist/wapas-extension.zip`; build with `cd apps/extension && npm ci && npm run package`). Options → API base URL `http://127.0.0.1:8765`. Popup → **Pairing code** → connect.

**5. Have ready.** The demo SMS in the phone's clipboard or a notes app (text below). From the repo root, run `python3 tests/integration/demo_seed.py http://127.0.0.1:8765` before going on stage if you are using the local backend. Open the website to Dashboard.

> Dear customer your SBI KYC is expiring today. Update now at https://sbi-kyc-update.example/login?ref=9123 or your account will be blocked. Share the OTP sent to you with our officer. Call +91 98765 43210

## Demo on the live AWS stack

Live base: `https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev` (website at `/dev/`, Network at `/dev/network.html`). Data persists there and is shared with every linked device, so clean up afterwards.

- **Before setup:** Open `/dev/health` and check that `ok` is true. Download both clients from [the release](https://github.com/ThatKJ/Wapas/releases/tag/apps-2026-12-16). The APK and extension default to the same live base.
- **15 minutes before the slot:** Install the APK and load the unpacked extension. Create a disposable demo account on the Network dashboard. Generate one pairing code for the phone and one for the extension. Pair each promptly. Codes expire after ten minutes and can be used once.
- **Seed once shortly before going on:** Run `python3 tests/integration/demo_seed.py https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev` from the repo root. On this Mac's Python, set `SSL_CERT_FILE=/etc/ssl/cert.pem` first. Two controlled accounts should produce `suspicious (2 separate accounts)` for the reserved demo domain. The phone's report during the demo raises it to `high_risk`, which the synced extension can intercept before the navigation request.
- **Straight after the demo:** Delete any saved demo recovery case from its workspace. Run `python3 tests/integration/demo_seed.py <live base> --remove` on the machine that seeded, then delete the demo account in **Network → Settings → Delete account**. The two seed reports and the phone report are withdrawn by these deletions. Verify that the public lookup for the reserved demo domain shows zero reporters, then sync the extension and confirm the saved warning is removed.
- **API rehearsal:** `python3 tests/integration/demo_flow.py --base <live base>` checks the cross-product flow over HTTP. Run it before stage seeding so the rehearsal gets clean report counts. Check the account and case cleanup totals as well as the pass count.

## The three-minute script

| Time | Screen | Do | Say |
|---|---|---|---|
| 0:00–0:25 | Phone | Share the SMS to W.A.P.A.S. (or paste it on **Message** → **Check**) | "A KYC scam text. W.A.P.A.S. flags it **High** with a rule-based check, not AI. The result highlights the KYC threat, the lookalike SBI link and the OTP request. The `?ref=` code is masked." |
| 0:25–0:45 | Phone | Scroll to the link → **Report** → **Fake link / phishing** → add “CONTROLLED DEMONSTRATION DATA” → **Send report**. Then **Save as incident**. | "Every report is a claim. This is the third separate demo account reporting the same link." |
| 0:45–0:55 | Website | Show the link in **Fraud intelligence** | "Two labelled demo accounts reported this earlier. Three separate reports move this link to High risk." |
| 0:55–1:20 | Laptop Chrome | Extension popup → **Sync now** → open `https://sbi-kyc-update.example/login` | "The extension never lets that request leave the browser. The warning shows the network status, how many separate accounts reported it, and when the list was synced. Go back, report, or continue after an informed tick box." |
| 1:20–1:40 | Website | Dashboard → **Your incidents** → the Android incident → evidence | "The incident from the phone is here, on the same account. Wapas redacts OTPs before saving the message and labels the generated explanation separately." |
| 1:40–2:35 | Website | **Start recovery** on that incident → the recovery flow → **Understand bank reply** → **Fill sample reply** → **Classify** → flip to the 2027 rules | The red-pen moment from the playbook: "Our sample bank reply says the customer shared an OTP. Wapas points out evidence or reasons the reply may be missing. The screen separates today’s 2017 rules from the directions taking effect on 1 January 2027." |
| 2:35–2:50 | Website | **Export Evidence Capsule (JSON)** | "SHA-256 hashes let you check that the export matches what Wapas stored. The capsule records evidence for the case." |
| 2:50–3:00 | Close | — | "Prevent on the phone, protect in the browser, recover on the web. One network. *Wapas* means *back*." |

**Optional, for Q&A (emulator only):** `adb emu gsm call 9876543210` after that number has been reported by two accounts. The notification reads "Caller marked: Suspicious … Reports are claims, not proof." The call still rings: W.A.P.A.S. warns and never blocks. (Screenshot: `docs/network/android-emulator/call-warning.png`.)

## If something fails

| Problem | Do this |
|---|---|
| Venue Wi-Fi is down | Try mobile tethering. If the AWS endpoint is still unreachable, switch to the prepared local fallback and tell the judges which backend they are seeing. Pair the local clients and seed the local backend. |
| Phone can't reach the backend | **Message → Check** still works offline and says "Checked offline on this phone". Skip the report step and say so. |
| Local backend crashed or restarted | Restart it (data is gone, since it's in memory). The phone now shows "Not linked" by itself. Re-pair all three with fresh codes, then re-run the seed. Takes about 2 minutes. |
| Extension shows no network warning | Press **Sync now**. Even without the feed, its rule-based lookalike check flags `sbi-kyc-update.example` (best effort; the page says so). |
| Everything is broken | Run `python3 tests/integration/demo_flow.py`. It runs the same phone → extension → website flow over real HTTP and prints 26 checks. Show the output. |

## Two-minute judge Q&A

| Likely question | Answer |
|---|---|
| Who benefits? | A person dealing with UPI or card fraud can check a suspicious follow-up message, prepare a bank call in Hindi or English, and assemble a dated case and evidence packet. The bank handles the complaint and outcome. |
| What runs on AWS? | API Gateway and Lambda serve the website and API in Mumbai. DynamoDB stores case and Network records, S3 holds evidence, and CloudWatch provides the dashboard and alarms. The health endpoint confirms the optional Bedrock and Polly features are off for this demo. |
| What is new here? | Android, the extension and the web workspace use one API. A phone report can become a browser warning, and the incident can then start a recovery case with its evidence attached. |
| How do you handle false reports? | One report is unverified. Corroboration uses separate accounts. The live demo uses three controlled accounts. A suspicious status can produce a best-effort warning, and the extension intercepts requests for high-risk or verified entries in its saved feed. The externally verified list is empty. Per-IP account creation limits offer limited protection against people creating multiple accounts. |
| What depends on being online? | The shared feed and reports need a connection. Android can run its local rule-based message check offline. The API Gateway throttle applies across the stage, and application rate limits are per Lambda instance. |
| What does the capsule prove? | A matching hash shows that the exported evidence matches what Wapas stored. It does not establish that fraud occurred or that anything was filed with a bank or police. |
| Where is AI used? | Scam detection and recovery decisions are deterministic. Bedrock and Polly are optional integrations and are off on this stage. Voice and deepfake detection are deferred. |

## Claims to avoid

- "AI detects scams." The detection is rule-based and deterministic. AI (Bedrock) is optional and off by default.
- Anything about voice, deepfake or call-audio analysis. It's not built and not shown in any UI.
- "Blocks UPI payments" or "blocks calls". The product warns; it never blocks a transaction or a call.
- "Running on AWS", unless the stack has actually been deployed and you've checked its URL that day.
- "Reported means scam." Reports are claims. "No known reports" doesn't mean safe.
- That a refund is guaranteed, or that the 2027 directions are in force today. They take effect on 1 Jan 2027.
