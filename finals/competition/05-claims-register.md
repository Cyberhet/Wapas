# 5 · Verified claims register

14 December 2026.

What we may say to judges, checked against the code, the test run and the live site. If a claim is not here, do not make it. This replaces the claims in `../FINALS_PLAYBOOK.md` and the 10 December documents.

## Safe to say

| Claim | Evidence | Where it is true |
|---|---|---|
| The earlier report time supports a claim for the ₹6,000 and the later one does not. This is not a finding that the bank is liable | `tests/signature_contradiction.py`; rerun in a browser on 13 Dec | Live and new release |
| Wapas separates a disagreement that changes the outcome from one that does not | Same test: ₹18,400 / ₹20,000 changes no route | Live and new release |
| After a choice, it lists what changed and rebuilds the complaint | `workspace_journey.py` | New release only |
| The rules engine decides; no AI does | `engine/src`, Python copy in `backend/engine.py`, shared fixtures | Live and new release |
| Runs on API Gateway, Lambda and DynamoDB in Mumbai, with CloudWatch logs | Live 200 responses on 13 Dec; AWS inspection 11 Dec | Live |
| No save is dropped in a race. Not claimed: two tabs editing one case. The app sends the whole case, so the last save wins | 16 of 16 concurrent single-field API writes kept, live, 29 Nov; two-tab test on the local server, 15 Dec | Live |
| Cases are removed automatically after 30 days | DynamoDB TTL enabled, inspected 11 Dec. AWS may take some days to remove expired items | Live |
| English and Hindi for the whole recovery journey | Journey tests in both languages | Live and new release |
| Screenshots are read on the device and not uploaded | Tesseract.js in the browser; `app.js`, `workspace.js` | Live and new release |
| Family help is view-only, one-time link, revocable | API tests, security tests | View-only is enforced in the new release. The live build also asks for read scope |
| Call 1930 appears in 2.9 s on a slow connection, down from 22.9 s | Local simulation: 400 ms delay, 50 KB/s, slow phone processor, compression on | New release only. Say "simulated" |

**RBI rules, read on rbi.org.in on 13 December.**
- 2017 circular, commercial banks: where the customer was negligent, they bear the loss until they report, and the bank bears loss after that (para 7). The bank must prove customer liability (para 12). Shadow credit within 10 working days (para 9). Resolution within 90 days at most (para 10). [RBI](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040&Mode=0)
- New directions apply to transactions **on or after 1 January 2027**. Compensation is 85% of net loss or ₹25,000, whichever is less, for a gross loss up to ₹50,000, once in a lifetime, if reported to 1930 or the portal and to the bank within five calendar days. [RBI](https://www.rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=13543)
- Always say "from 1 January". The demo case is from December, so the 2027 rules do not apply to it.

## Say only with the limit attached

| Claim | Limit |
|---|---|
| S3 | A private evidence bucket is deployed and passed live API checks. **The app's screens do not upload to it**; they keep only file fingerprints |
| Reminders | Calendar file download works. Email reminders were never sent |
| Scam checker | 31 of 36 messages right on one written test set, since used for fixes. Not a real-world accuracy figure |
| Screenshot reading | 59 of 60 fields on 10 made-up screenshots |
| 20 friends | Informal positive reaction to the concept. Not a study |
| Loss figures | About ₹22,495 crore reported lost in 2025, repeated by several outlets quoting Parliament. We could not open the official reply. Find it or leave the number out |

## Do not say

| Old claim | Why |
|---|---|
| "Amazon Nova reads it", "AI reads, rules decide" | Bedrock never completed one successful call on our account. Off, with no permission in the new release |
| "Polly speaks" | Never called. The Listen button uses the browser's own voice |
| "By voice" as a headline | It is the browser's speech feature, untested on the venue device, and may send audio to the browser maker |
| "We tested with N people" | **0 participants so far.** Say nothing until 8 people complete both parts |
| "Costs under ₹1 per case" | Never measured per case |
| "Only Wapas does this", "every other finalist" | We cannot see other finalists' work |
| "₹25,000 back if you report today" | Conditional, and not in force until 1 January |
| "Wapas recovers money", "handles national scale" | No recoveries, no load test |
| Alarms, dashboard, compression, view-only enforcement "live" | Only after the new release is deployed and checked |
| "5-day clock" as the product's identity | It describes 2027 rules, not the case we show |

## Fixed in the product because of this audit

The "Tell us what happened" screen offered a tick box, "let Amazon Nova on AWS read this statement", even with Nova switched off. It is now hidden unless the server reports it is on, with a test for both states. **The Round 1 live site does not have this box.**
