# 14 · What W.A.P.A.S. does that others don't (finale, 17 Dec 2026)

Every claim here points to code or a test in this repository. Numbers marked **calculated** are arithmetic from the deployed settings, not measurements. We have not run a load test.

> **One line:** Most fraud tools stop at "don't get scammed" or "call 1930". W.A.P.A.S. protects on the device before the money goes, and after it goes it runs the RBI rules for *your* case, so you know what waiting costs and what the bank owes you an answer on.

## 1. The X-factor, in five points

1. **Before *and* after the fraud, in one product.**
   - *Before:* the Network warns on the phone, in Chrome and on the web.
   - *After:* the recovery engine works out the person's liability under the RBI 2017 circular, and under the directions in force from 1 January 2027 where they apply. It shows what each day of delay costs, checks the bank's reply against what the rules say it must contain, and fills in RBI's own compensation form.
   - The field we surveyed (31 public Round 1 repos, see `FINALS_PLAYBOOK.md` §3) does one side or the other.
2. **AI reads, rules decide.**
   - No model decides a right, a deadline or a risk level. The recovery engine and the Network risk rules are deterministic and labelled "Rule-based · not AI" on screen.
   - The recovery engine exists twice, in TypeScript (browser) and Python (server), and both are checked against the same cases plus a frozen holdout set.
3. **Protection runs on the device, not in our cloud.**
   - Chrome redirects a reported site to the warning page *before the request is sent*, using `declarativeNetRequest` rules built from the cached feed.
   - Android warns on an incoming call from a reported number using the same local cache. There is no network call in the screening path, the app never accesses call audio, and it never blocks a call.
   - The new Link X-ray checks a hovered link offline. A test proves it sends no request.
4. **One report never warns anyone.**
   - A single account's report stays "unverified". Devices are warned only when separate accounts report the same thing within 90 days: 2 accounts make it *suspicious* (or *high risk* if the rule-based check also rates it high), and 3 or more make it *high risk*.
   - Each "not a scam" dispute from another account subtracts one. The "verified malicious" list is curated by the operator, not by votes.
   - Other devices see only the number, link or UPI ID, never who reported it.
5. **One network, three surfaces, no identity.**
   - Web, Android app and Chrome extension link with a one-time 8-character code. No name, phone number or email is asked for.
   - Device tokens are stored only as SHA-256 hashes on the server, and in the Android Keystore on the phone.

## 2. Tech choices that differ from the usual entry

| Most entries | W.A.P.A.S. | Where to see it |
|---|---|---|
| An LLM answers "is this a scam?" | Deterministic rules with a score and the matched phrase quoted. The same rules run for web, Android and Chrome | `wapas/backend/network_rules.py`, `POST /v1/analyze/message` |
| Server checks every URL or call | Devices sync a small incremental feed (`GET /v1/intel/feed?since=`) and check locally | `apps/extension/src/background.ts`, `apps/android/.../FeedSync.kt` |
| Warning after the page loads | Pre-request redirect for high-risk sites; best-effort redirect for suspicious ones, and the page says which | `apps/extension/src/lib/rules.ts` |
| Generic "report within the deadline" | The same facts run day by day to show how much each day of waiting costs | `wapas/engine/src` |
| A complaint letter | A check of the bank's *reply* against the paragraphs it must satisfy, and RBI's Annex compensation form | `wapas/backend/bank_reply.py` |
| Screenshots as proof | An evidence capsule: SHA-256 of each item. The capsule itself says a hash shows the item is unchanged, not that the fraud happened | `wapas/backend/network.py` (`CAPSULE_STATEMENT`) |
| Store everything | Cases expire after 30 days and pairing codes after 10 minutes (DynamoDB TTL). Reports count towards a status for 90 days. Pasted messages are checked and not saved | `wapas/infra/template.yaml`, `network.py` |

### New in the extension tonight (0.3.0)
- **Link X-ray:** hover any link to see the site it really opens, with the part that matters highlighted. It flags links whose text names one site but open another (the classic bank-phishing trick). It runs offline.
- **Check a message:** paste an SMS in the popup and get the rule-based result, in English or Hindi.
- **Right-click "Check with W.A.P.A.S."** on any link or selected text.
- **Golden hour:** a timer on the toolbar icon from when the money left, with the 1930, bank, cybercrime.gov.in and evidence steps. W.A.P.A.S. never contacts the bank or files anything itself.
- **Counters** of warnings shown, links flagged and reports sent, kept on the device only.
- **English/Hindi switch** that applies without restarting Chrome.
- **Tests:** 20 end-to-end steps against a real backend, 6 of them new.

## 3. Scalability, said honestly

**Why it scales:** the expensive work happens on the devices.
- Server load grows with *how many devices sync*, not with how many pages people open or calls they receive.
- A Chrome extension syncs every 15 minutes, and only changes since its last cursor. That is 96 feed requests a day per always-on browser.
- Browsing and incoming calls are checked against the local copy.

**Stack:**
- API Gateway, one Lambda function, and DynamoDB on-demand in a single-table design (`pk`/`sk`), with TTL expiry.
- Nothing runs between requests. CloudWatch alarms and a dashboard are defined in the template.

**Today's ceiling (calculated, deliberate for the Free Tier):**
- The stage throttle is 20 requests/s steady and 40 burst. That is about 1.7 million requests a day, or roughly 18,000 always-on extension devices syncing every 15 minutes.
- Raising it is one parameter change. We have not load-tested any of this.
- **A second, tighter limit, found on 16 Dec:** this AWS account allows only 10 Lambda functions to run at the same moment (the default for new accounts).
  - The live check that sends 16 edits to one case at once got 6 HTTP 500s. CloudWatch counted exactly 6 Lambda throttles. No edit was lost, and a re-run passed 76/76.
  - Requests take about 50–60 ms, so 10 at once still covers short bursts. A crowd arriving in the same second would see errors until AWS raises the quota.
  - We asked AWS on 16 Dec for the standard 1,000 (a free Service Quotas request). AWS opened a support case; until it is approved the limit stays at 10. Check before quoting it: `aws lambda get-account-settings`.

**Known hot spot and the next step:**
- Every feed read today queries one DynamoDB partition and filters by time in code. That is fine at demo size, and it is the first thing to change as users grow.
- The feed is the same for every user, so the next steps are:
  1. a sort key or index on `updated_at`, so a sync reads only what changed;
  2. publishing the feed as a snapshot behind CloudFront, so most syncs never reach Lambda.
- The CloudFront resources are already in the template, kept off (`IncludeCloudFront=false`) until a test distribution proves authorised requests work through it.

## 4. Mobility

- **Android app:**
  - Share any SMS, WhatsApp message or link into W.A.P.A.S. to check it (Android share sheet).
  - Open a `upi://` payment link with W.A.P.A.S. to look up the UPI ID before you pay.
  - Get call warnings from the local cache, through Android's call-screening role.
  - The app deliberately does **not** request SMS, call-log, phone or microphone permissions (see the comment in `AndroidManifest.xml`).
  - The device key is kept in the Android Keystore.
- **Phone-first web:**
  - Every screen is tested at 390 px wide in English and Hindi.
  - "Call 1930" is visible in 2.9 s on a simulated slow phone (`07-performance-and-security.md`; simulated, not a field test).
  - An offline emergency card is available.
- **One account everywhere:** start on the web, pair the phone and the browser, and warnings follow you. Family helpers can view a case, never edit it.
- **Languages:** English and Hindi throughout the recovery path and all three apps. Marathi and Kannada are homepage previews only.

## 5. What we do not claim

- No load test, no outside security review, and no evidence yet that people recover more money. The engine shows what the rules say; it never promises a refund.
- W.A.P.A.S. never contacts a bank, blocks a card or files a police report.
- The apps are not on the Play Store or the Chrome Web Store. Both are installed from the GitHub release.
- Bedrock and Polly code paths exist but are off in the deployed function. The core flow never depends on them.

## 6. Three sentences for Q&A

- "Everyone here can tell you to call 1930. W.A.P.A.S. tells you, in rupees and from the RBI paragraph, what waiting one more day costs, and checks the bank's reply against what it had to contain."
- "We don't send your browsing or your calls to the cloud. Your phone and browser carry the network's warnings and check locally, which is why it's private and why it scales with devices, not with clicks."
- "One report never warns anyone. Two separate accounts make it suspicious, three make it high risk, and nobody ever sees who reported."
- "Our Android app can't read your SMS or hear your calls, by design. You share a message into it when you want a check, and before paying you can open the UPI link in W.A.P.A.S. first."
