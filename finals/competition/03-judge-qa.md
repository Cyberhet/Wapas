# 3 · Judge Q&A

Answer in one or two sentences, then stop. If you do not know, say so and say how we would find out. This replaces the 50-question bank from 10 December, which still described Nova, Polly and test failures that have since been fixed.

## Rehearse these first

1. **Why use this after calling 1930?** 1930 can act on the payment. The person still has to show the bank what happened and when. Wapas helps with that second part.
2. **Which fact changes the ₹6,000?** The time the bank first heard from her. The payment left between the two possible times, so the earlier time supports a claim for it and the later one does not. Neither time guarantees the money back.
3. **Where is the AI?** There is none in this product. The same facts must always give the same answer, so tested rules decide. We built an optional reader for typed statements, and it is switched off.
4. **Why not just ask ChatGPT?** It can write a good letter. We add a check that runs the same way every time: it shows which disputed fact changes the claim, and ties each point to the rule and the record behind it.
5. **What is really on AWS?** API Gateway, Lambda and DynamoDB in Mumbai serve the app and save cases, with CloudWatch logs. A private S3 bucket is deployed too, but the app's screens do not upload to it.
6. **Is what we saw live?** Say exactly which build was shown: "live on AWS" only for the live address, "our newer build on this laptop" otherwise.
7. **How many people has it helped?** None that we can claim. Twenty friends liked the idea informally. Give study results only if the sessions have happened, with the real number of people.
8. **Can someone get ₹25,000 back with this?** Not in this case. That rule starts on 1 January 2027. It pays 85% of the net loss up to ₹25,000, once in a lifetime, under conditions.
9. **What if the bank disagrees?** The bank decides. Wapas helps the person ask for the bank's record and its reasons in writing.
10. **Did you build this yourselves?** Each person describes their own work, matching what the Git history shows.
11. **Why did you use two tabs?** They are the same case with two possible answers. One shows which claim no longer applies if the bank's time is right, the other what she can ask for if hers is.
12. **So the product told her to pick the better time?** No. It asks for the bank's receipt, and the letter uses only the time she confirms. If the receipt says 2 pm, the ₹6,000 line is not in the letter.

## Hard questions: the evidence behind each answer

Read the answer aloud. The other columns are for you.

| Judge asks | Answer | Evidence | Never claim | They will ask next |
|---|---|---|---|---|
| Isn't this another fraud-reporting app? | Reporting is step one. We work on what comes after, when the bank's record and yours disagree | `signature_contradiction.py`, the live comparison | That nobody else does this | What exactly changes? Point at the ₹6,000 |
| What is new here? | We compute which disputed fact changes the claim, and show both outcomes before you choose | Same test: the report time changes a route, the ₹18,400 / ₹20,000 amount does not | A patent or a world first | Is it hard-coded for this case? No, the rules engine runs for any case |
| What if the user lies? | We cannot stop a false statement. We label it as their statement, show the conflicting record and tell them to check it before sending. The bank still investigates | Claim cards under the complaint show source and status | That Wapas verifies truth | So what is your check worth? It shows what the claim rests on |
| What if the bank's evidence is incomplete? | The letter can ask for the missing reasons and records, with the rule that requires them | Bank-reply tests, 17 JS and 6 Python | That the bank broke the law | And if they ignore it? The draft for the RBI Ombudsman, after the waiting period |
| Confirmed by the user, or proven? | Confirmed means "she says this is right". Each fact keeps its source. We never call it proof | Source column in **Check my evidence** | Verified evidence | Who verifies? The bank |
| What does the file fingerprint prove? | That the file has not changed since it was added. Not that it is genuine or who made it | SHA-256 in the browser, `workspace.js` | Authenticity, legal admissibility | Could I add a fake? Yes, and the bank would check it |
| She approved the payment herself. Now what? | Approving freely is different from being forced or tricked out of credentials. We say the rule may not cover it, show no amount, and still send her to 1930 | `VOLUNTARY_NOTE` and the coercion case in the engine | That coercion guarantees cover | Who decides it was coercion? The bank classifies it |
| Why trust your reading of the rules? | Each result names the RBI paragraph, and tests fix the expected answers. No lawyer has reviewed it | 327 tests; 26 of 27 holdout cases | Legal approval | Which one fails? WH24, an old file format, kept on purpose |
| Can people actually recover money? | They can ask, with a better record. We have no recoveries to report | Claims register | Any recovery rate | Then what is the impact? The study, with its real number, or none yet |
| How do you avoid lost writes? | The server never drops a save in a race. DynamoDB refuses a write based on an old copy, and the server rereads the case and applies it again. But the app saves the whole case, so if one case is open in two tabs, the later save replaces the other tab's changes | 16 of 16 simultaneous single-field API writes kept, live, 29 November. Two-tab test on the local server, 15 December | That two tabs can edit one case safely | What does the user see? Nothing; the last save wins with no warning. One person edits a case, and helpers can only view |
| What is on AWS, and what stays here? | The rules run in the browser. Only when she saves does the case go to DynamoDB in Mumbai. Screenshots stay on the device | Network tab while saving | That nothing is ever stored | Who can read it? Whoever holds the link token |
| How do helper links work? | One use, valid 15 minutes, then a 30-minute view-only session. She can revoke it | `backend/app.py`, security tests | That the Round 1 site enforces view-only | Can a scammer ask for the link? Yes, so it is view-only and short |
| What happens at 30 days? | The app stops serving the case. DynamoDB deletes it later, usually within days | TTL setting, API test | Instant deletion | Can she delete now? Yes |
| What if you are overloaded? | The new release limits requests and raises an alarm. This account also has a small Lambda limit. The open page keeps working | SAM template | A tested capacity | Then how do you scale? Raise the account limit and load-test first |
| What works without internet? | An open page: comparison, choice and letter. Not saving, and not first load | Rehearsal 3, Wi-Fi off | A full offline app | Why not an installable app? Not built |
| What are the limits? | No user study yet, no legal review, no load test, approximate working-day dates | This folder | | What comes first? The study |

When the new release is live, "in the new release" becomes "live", but only for what the production check confirmed.

## Technical defence

- **Why DynamoDB?** Each case is one record read by its ID. Conditional writes mean no save is dropped in a race: on the live service, 16 of 16 simultaneous single-field writes sent directly to the API were kept. The app itself saves the whole case, so with one case open in two tabs the last save wins, even for different fields.
- **Why run rules in the browser?** The comparison keeps working when the network drops, and nothing is uploaded until the person saves.
- **Then why a second copy in Python?** The server does not trust what a browser sends. Both versions are checked against the same cases.
- **How is a saved case protected?** By a random token. We store only its hash, so a copy of the database would not open any case.
- **Can a family helper change my case?** No. The link works once, expires, can be revoked, and the server refuses edits. That refusal is enforced in the new release.
- **When is data deleted?** Cases expire after 30 days. The app stops serving them then, and DynamoDB can take a few more days to remove the record. The person can delete sooner.
- **How does it scale?** The services scale on demand, but we have not run a load test, so we will not give a number.
- **What does it cost?** The account's total use was about 1.5 US cents in November, covered by credits. We have not measured cost per case.
- **Do all tests pass?** One old frozen check fails on purpose: it expects an earlier version of the saved-case format. We kept it unedited, and a second test confirms that one added field is the only difference.
- **What if AWS is down on stage?** The open page still works, and a copy runs on the laptop.
- **Why no Nova, at an AWS event?** The app does not need a model to decide, and Bedrock was not available to our account. We do not know why, and we did not want to present something we had not run.
- **What would you build next?** Finish the study, then test the letter with a bank grievance team.

## Law and impact

- **Which rules apply today?** RBI's 2017 circular. New directions apply to payments made on or after 1 January 2027. Each payment is judged by its own date.
- **What if she shared her OTP?** She may bear the loss up to the time she reported. Paragraph 7 of the circular supports a claim for loss after the report. The bank still assesses the case.
- **Who has to prove it?** The bank has to prove the customer is liable, under paragraph 12.
- **Is this legal advice?** No. It shows the rule and the facts, and says the bank decides.
- **Are the dates exact?** Working-day dates are marked approximate, because regional bank holidays differ. Check with the branch when a date is close.
- **What about people who cannot read well?** There is a Hindi journey, a listen button that uses the phone's own voice, and a view-only link for family. We have not tested it with non-readers.
- **Who pays for it?** We have not validated that. Our first idea is a free public tool offered through banks or cyber cells, and we have no partner today.
- **Are you better than SatarkAI or PayRakshak?** We have not tested them side by side. Our focus is the disputed time and what it changes in the claim.
- **Could this delay an urgent call?** Call 1930 is on the first screen, before any question.

## Words to avoid

| Do not say | Say |
|---|---|
| "You will get your money back" | "She can ask for it back" |
| "The bank must pay the ₹6,000" | "The earlier report time supports a claim for it" |
| "Wapas recovered ₹6,000" | "The complaint asks the bank to bear the ₹6,000. The bank decides" |
| "AI reads, rules decide" | "Tested rules decide" |
| "The only tool that does this" | "This is what we focus on" |
| "Validated by 20 users" | "Twenty friends liked the idea" |
| "₹22,495 crore lost in 2025", without a source | The figure with its Parliament source, once someone has opened the official reply |
| "It scales to all of India" | "We have not load-tested it" |
