# W.A.P.A.S. browser extension (Chromium, Manifest V3)

The Wapas Chromium extension checks the current site, syncs the shared risk feed, and can save a page as an incident for the web recovery workspace. It uses Manifest V3 and supports English and Hindi. [Network API](../../packages/contracts/NETWORK_API.md)

## Install and pair

Download the published **0.3.0** ZIP, unzip it, and open `chrome://extensions`. Enable **Developer mode**, select **Load unpacked**, and choose the folder containing `manifest.json`. The published ZIP uses the live AWS service. Generate a single-use code with **Connect a device** on the website and enter it in the popup. [Release and checksum](https://github.com/ThatKJ/Wapas/releases/tag/apps-2026-12-16) · [Network dashboard](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/network) · [Full v2 walkthrough](../../docs/demo-guide.md)

The refreshed popup and warning page are available in source builds. [Release status](../../docs/network/STATUS.md)

## What it does
| Module | How |
|---|---|
| **Pre-Click Firewall** | Caches the network feed (`GET /v1/intel/feed?since=`) in `chrome.storage.local` with `generated_at`. It syncs when the browser starts, on install, every 15 min (`chrome.alarms`) and after a report. `high_risk` / `verified_malicious` domains and URLs become `declarativeNetRequest` dynamic redirect rules (main_frame only) pointing to `interstitial.html`, so **the request is never sent**. `suspicious` entries and URLs with a **high rule-based risk** (lookalike/brand in host, brand in subdomain, punycode, IP host, `@` userinfo, shortener, risky TLD, `.apk`) are redirected from `webNavigation.onBeforeNavigate`. That path is **best-effort**: the request may already have started, and the interstitial says so. |
| **Interstitial** | Shows the network status label exactly as the API gives it (`unknown` / `no_known_reports` are never shown as safe), the rule-based level, reasons, and when the cache was generated and last synced. Buttons: Go back, Report, "I lost money" (creates an incident with `page_metadata` + `url` evidence, then opens `<web>/?incident=<id>#recover`), and an informed override: a tick box, then "Continue anyway", which adds a DNR **session** allow rule for that tab + domain only. No override is offered for `verified_malicious`. |
| **Financial Intent Firewall** | The content script asks the service worker whether the page's domain is `suspicious`+ in the cache or has a high rule-based risk. Only then does it look for password/OTP/UPI PIN/card fields (by type/autocomplete/name attributes) or payment wording. It shows a closed-shadow-DOM banner and holds the first submit of a form with sensitive fields. **It never reads or stores field values** (the E2E test checks this). |
| **Popup** | Current site: a live `GET /v1/indicators/lookup` when the popup opens, otherwise the cached status. Also: report (`POST /v1/reports`, `source_platform: extension`, `Idempotency-Key`), pause/resume, pairing code (`POST /v1/devices/pair`) or create account, last sync / offline state, dashboard link, and "I lost money". |
| **Privacy Control Centre** (options) | Module toggles, pause, API base URL (live for the published ZIP, local for a development build) and website URL (defaults to the API origin), `log_encounters` / `share_reports` (`PUT /v1/privacy`), clear cache, device list with revoke and logout (`DELETE /v1/devices/{id}`). |
| **Link X-ray** (new) | Hovering a link (or focusing it with the keyboard) checks its real destination **on this device**: the cached network feed plus the rule-based URL checks, through the `linkCheck` message. No request leaves the browser (the E2E test checks this). A card appears only when something is off: the link's visible text names one site but it opens another (`lib/xray.ts`), the destination is reported, or the rule-based level is medium/high. It shows the real site with the part that matters highlighted (`login.secure.` grey, `sbi-kyc-update.example` bold). Toggle in settings. |
| **Check a message** (new) | Popup tab: paste an SMS or WhatsApp message and press Check. It is sent once to `POST /v1/analyze/message` (deterministic rules, not saved) and the popup shows the level, score, each matched rule with the quoted phrase, and what to do, in English or Hindi. Labelled "Rule-based · not AI". |
| **Right-click check** (new) | `contextMenus`: "Check this link with W.A.P.A.S." on links and "Check this text" on a selection. The value is handed over in `chrome.storage.session` (never in a page address) and opens the popup in its own window, on the site or message tab. |
| **Golden hour** (new) | Popup tab for someone who has just lost money: a timer from when it happened (now, 15, 30, 60 or 180 minutes ago), shown in the popup and as a badge on the toolbar icon (`chrome.action`, red in the first hour, amber after), plus the five steps: call 1930, call the bank, report at cybercrime.gov.in, keep the evidence, build the case on W.A.P.A.S. Ticks are saved locally. W.A.P.A.S. never contacts the bank, blocks a card or files a report. |
| **Counters and language** (new) | Warnings shown, risky links flagged and reports sent, counted on this device only (reset in settings). English/Hindi switch in the popup and settings, applied without restarting Chrome. |
| **Alerts** | When a warning is shown and the account has `log_encounters` on, it posts `warning_shown` to `POST /v1/alerts`, at most once per domain and surface every 10 min. |

Not included in this version: web-meeting deepfake detection.

Account needed: the feed endpoint requires a device token, so network warnings start once the browser is paired or an account is created. Until then the popup says so and the rule-based URL checks still run.

## Permissions (and why)
- `storage`: feed cache, settings, device token (local); overrides (session).
- `alarms`: 15-minute feed sync.
- `declarativeNetRequestWithHostAccess`: pre-request redirect of `high_risk`/`verified_malicious` sites to the warning page, plus tab-scoped override rules. It acts only where host access is granted.
- `contextMenus`: the right-click "Check with W.A.P.A.S." items. No install warning.
- `webNavigation`: catches top-level navigations to `suspicious` or rule-based-high URLs, which are not in DNR rules.
- `host_permissions: <all_urls>`: (1) DNR **redirect** actions need host access to the request URL, (2) the Financial Intent Firewall content script must run on any page, (3) the API base URL is user-configurable. Popup lookups also need the active tab's URL. This is what lets us avoid `tabs`.
- Not requested: `tabs`, `scripting`, `cookies`, `history`, `webRequest`. No remote code. CSP `script-src 'self'`.

Privacy: the extension never sends your browsing history. Live lookups happen only when you open the popup. Navigation checks and Link X-ray use the local cache. A pasted message is sent only when you press Check. Alerts are sent only for pages where a warning was shown, and only when `log_encounters` is on.

## Build, test, and package

Use Node.js 24. From the repository root:

```sh
cd apps/extension
npm ci
npm run build
npm test
npm run typecheck
```

Load `dist/ext` as an unpacked extension. A development build defaults to `http://127.0.0.1:8765`. Run `npm run package` to create `dist/wapas-extension.zip` with the hosted API as its default. Set `WAPAS_DEFAULT_API` before building if you need a different default. [Build script](scripts/build.mjs)

For the browser test, start a fresh Wapas backend on port 8767 in a separate terminal. Point `CHROME_PATH` at a Chromium or Chrome for Testing executable that accepts unpacked extensions.

```sh
WAPAS_API=http://127.0.0.1:8767 CHROME_PATH=/path/to/chromium npm run test:e2e
```

The test uses a disposable local backend and routes sample URLs locally. [Backend setup](../../wapas/README.md) · [Test runner](tests/e2e/e2e.mjs)

## Layout
`src/lib/` holds pure logic, unit-tested with Node's type stripping: `normalize.ts` (contract normalisation), `heuristics.ts`, `rules.ts` (DNR rules), `warning.ts` (status → action), `assess.ts`. `src/background.ts` is the service worker, `src/content.ts` the financial banner, and `src/{popup,options,interstitial}.ts` the pages. `static/` holds HTML, CSS and the manifest. `scripts/` holds the build, messages, manifest validation and package scripts.

## Known limits
- The webNavigation path (suspicious / rule-based high) is not pre-request, as noted above.
- The client normaliser uses WHATWG URL parsing. It can differ from the server on unusual paths (for example, `..` segments are collapsed). Matching uses the domain first, so this does not affect warnings for reported domains.
- Incremental sync uses the server cursor. A full resync runs every 6 h or when you press "Sync now", so the cache drops entries that were downgraded.
