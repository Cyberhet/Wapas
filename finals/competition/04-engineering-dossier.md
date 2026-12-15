# 4 · Engineering dossier

Wapas helps someone who has lost money to UPI or card fraud work out which facts decide their claim, and prepares the complaint from facts they have confirmed. Tested rules make every decision. No AI model is part of the product we are presenting.

## The problem and the idea

After the call to 1930, a person still has to show the bank what happened and when. Their memory, an SMS and the bank's reply often disagree, and some of those disagreements change what they can ask for.

Our example is made up. Two payments leave Riya's account: ₹18,400 in the evening and ₹6,000 at 11:05 the next morning. Riya remembers telling the bank at 21:20 that evening. The bank's reply says 14:00 the next day.

- If 21:20 is right, the ₹6,000 left after the report. RBI's 2017 circular, paragraph 7(i), then supports a claim that the bank should bear that loss. The bank still decides.
- If 14:00 is right, that claim falls away and two bank deadlines move.
- A disagreement about the first amount (₹18,400 or ₹20,000) changes neither, so Wapas marks it as something to correct in the letter, not as a risk to the claim.

Wapas shows both outcomes, asks for the record that would settle it, and lets the person choose. The complaint is then rebuilt from the chosen facts, and anything still in dispute is listed as "to be confirmed".

## How it works on AWS

The rules run in the browser, so a comparison and a letter need no network once the page is open. AWS serves the app and keeps the cases people choose to save. Everything runs in Mumbai (ap-south-1), described in one AWS SAM template.

| Part | What it does | Status on 13 December |
|---|---|---|
| Amazon API Gateway | One HTTPS address for the app and its API | Live |
| AWS Lambda | Serves the app, checks each request, runs a Python copy of the rules | Live |
| Amazon DynamoDB | Saved cases, set to expire after 30 days; refuses a save based on an old copy | Live |
| Amazon S3 | Private evidence bucket, deletes after one day | Deployed and tested through the API; the app's screens do not upload to it |
| Amazon CloudWatch | Logs | Live |
| CloudWatch alarms and dashboard, Amazon SNS | Warn the team about errors and throttling | In the new release, not deployed |
| EventBridge Scheduler, Amazon SES | Email reminders | Permission exists; no email has been sent |

The live site is the Round 1 build. The new release adds the "what changed" note, letter points linked to their source, a faster first load, response compression, and view-only family access enforced by the server.

## Design choices

- The outcome can be replayed. The same facts always give the same result, which a language model cannot guarantee.
- Two copies of the rules, one set of cases. The TypeScript and Python versions are checked against shared test cases.
- Least privilege. The new release removes the function's unused Bedrock and Transcribe permissions.

## Evidence

These are our own tests, run on 13 December on a clean copy of the new release. They show that the software does what the written rules say. They do not show that people recover money.

| Check | Result |
|---|---|
| Rule, bank-reply and API tests | 327 of 327 pass |
| Holdout cases, with answers written from the rules | 26 of 27 pass; the other expects an older saved-case format |
| Security checks, including forged links, injected text and edits by a helper | 19 of 19 pass |
| Full journey in a real browser, English and Hindi, phone and desktop | No issues |
| Disputed-time example | The ₹6,000 claim appears with one time and not the other; the amount dispute changes nothing |
| Simultaneous single-field API writes on the live service, 29 November | 16 of 16 kept. Two tabs of the app: last save wins |
| First view on a simulated slow phone connection | 2.9 seconds, down from 22.9 |

The saved-case format gained one field after the holdout set was frozen. We left the old answer in place, and a separate test confirms that this field is the only difference.

## Limits

- No measured impact yet. Twenty friends reacted well to the idea, informally. A study with 8 to 12 people is prepared and has 0 participants so far.
- No recoveries. Wapas has not recovered money and does not promise to. The bank decides.
- No load test. We have not measured behaviour at scale or the cost per case.
- Holidays are approximate. Working-day dates do not cover every regional bank holiday, and the app labels them approximate.
- Commercial banks first. The rule references are mapped most fully for commercial banks.
- Two languages. The recovery journey is in English and Hindi. Marathi and Kannada are homepage previews only.

## Sources

- RBI circular on customer liability, 6 July 2017, paragraphs 6, 7, 9, 10 and 12
- RBI directions for commercial banks, effective 1 January 2027, paragraphs 76K, 76Q, 76S and 76T. They do not apply to the December example.
- [RBI 2017 circular](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040&Mode=0) · [RBI directions effective 1 January 2027](https://www.rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=13543)
- [Source code](https://github.com/ThatKJ/Wapas) · [Live app](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/)
