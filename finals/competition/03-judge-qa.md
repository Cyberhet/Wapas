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

## Technical defence

- **Why DynamoDB?** Each case is one record read by its ID. It refuses a save based on an old copy, so two open tabs cannot silently overwrite each other. On the live service, 16 of 16 simultaneous edits were kept.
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
