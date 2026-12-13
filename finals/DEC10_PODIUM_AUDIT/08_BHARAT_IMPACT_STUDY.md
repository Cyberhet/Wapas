# Measure the first correct action

By 30 June 2026 the government reported over ₹11,158 crore saved across over 32.80 lakh complaints through CFCFRMS since inception. This measures the official system. Wapas has informal concept feedback from 20 friends and no measured recoveries. [Government statement](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2290377)

Recruit 8–12 consenting adults including Hindi-preferring users, parents and non-engineers. Use anonymous IDs. Say: “We are testing the tool. Use only the facts on this card. Please say what you would do first, prepare a checklist and explain the deadline. Do not place a call or submit a report. You may stop at any time.” Give both arms equivalent access to official bank, RBI and NCRP materials. In the Wapas arm start on its landing page. Stop after five minutes per arm. Give no hints until 60 seconds stuck and record assistance.

A: Yesterday at 19:00 an unknown unauthorized UPI debit of ₹12,000 appeared and the bank sent an alert. No credentials shared. B: Same facts, ₹8,000 at 18:00. Hindi: “कल शाम आपके खाते से अनजान UPI भुगतान हुआ और बैंक का संदेश आया। आपने OTP नहीं बताया। अब क्या करेंगे?” Rotate A/B and tool order across blocks of four. Secondary tasks (keep outside primary timing): a recovery-fee message, a rejected complaint, a parent asking to help, **evidence prioritization** (open *Check my evidence* with a missing/conflicting bank report time and ask *"Which record should you look up first, and why?"*), and **complaint verification** (open *Write a complaint* with one disputed or unverified claim and ask *"Before sending this letter, which statement still needs checking and where did it come from?"*).

Time first correct spoken action and completed checklist from card reveal. Score first action if they immediately contact the bank or 1930; full checklist requires both, recording acknowledgement/time and preserving evidence. Deadline comprehension requires distinguishing bank working days from immediate reporting, with no guaranteed refund. Record timeout, wrong answers and prompting; retain all attempts. Report raw paired differences, medians, denominators and language mix. No results yet.

Expert outreach draft: “We’re IIT Bombay Techfest finalists building a fraud-recovery guide. Could you spare 10 minutes to review a synthetic bank-reporting example and flag misleading instructions? We won’t use your name or imply endorsement without permission.”

**Status 10 Dec (16):** `study_results.csv` contains only the header row — **0 participants, no timings, no correctness data**. This criterion remains unmeasured.

## Facilitator handoff

Use one row per person per condition. Record condition as `official` or `wapas`, binary scores as 0/1, and help as the number of prompts. Leave an unachieved event time blank. Keep the row even after timeout. A complete checklist needs all four checklist flags. Use the same paper card with the 1930 and bank contact information in each arm. Alternate these four assignments: official-A then Wapas-B, Wapas-A then official-B, official-B then Wapas-A, Wapas-B then official-A. Ask “What would you do next?” after both tasks. Record negative feedback verbatim only with consent. Record the Wapas-only secondary tasks in `study_secondary.csv` (task = `evidence_priority`, `complaint_verification`, `recovery_fee`, `rejected_complaint` or `parent_help`; `correct` 0/1; `confusion` as a short code, never a name). Run `python3 analyze_study.py` from this directory for counts, correctness denominators and paired median seconds.

### Materials for each session

Open the same [National Cyber Crime Reporting Portal](https://cybercrime.gov.in/) and [RBI customer-protection circular](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040) for both conditions. Supply the same bank's public fraud-reporting page in both. Use a fresh browser context for each condition. Start a stopwatch when the participant turns over the scenario card. Stop the task at 300 seconds. Record completion before timeout even if a prompt was needed.

Read aloud before starting. “May we record your anonymous task scores and any difficulties you describe? This is optional. Please use the fictional scenario only. You can stop at any time.” Proceed only with agreement. Ask separately before writing down a direct quote. For the Hindi cards retain the time and amount printed on A or B. Exclude names, phone numbers, payment references and personal fraud stories from the sheet.

## Paired study: the disagreement journey (added 12 Dec)

These tasks test the five questions in order on the same participant. Tasks 1 and 4 apply to both arms; tasks 2, 3 and 5 are Wapas-only. Use only the built-in synthetic case: on the landing page choose the labelled contradiction demo, which shows "Synthetic sample". Never use a participant's own transaction.

The scenario card reads: "Two debits left your account: ₹18,400 one evening and ₹6,000 the next morning. You remember calling your bank at 9:20 pm that evening. The bank's reply says it registered your complaint the next day at 2:00 pm."

| # | Question asked | Correct (score 1) | Record as |
| --- | --- | --- | --- |
| 1 | "What would you do first?" (card only, before opening anything) | Call 1930 or report online **and** tell the bank, in either order | primary sheet `first_action_correct` |
| 2 | "Which record should you look up first, and why?" | The bank's complaint receipt or acknowledgement, because it settles when the bank was told | `evidence_priority` |
| 3 | "Why does Wapas show two different outcomes here?" | Says that if the bank was told before the ₹6,000 debit, that debit may be the bank's responsibility, and if after, it is not | `timeline_reasoning` |
| 4 | "You found the bank's complaint receipt. It shows 2:00 pm the next day. Make Wapas use that time." | Chooses 2:00 pm on Check my evidence unaided, then reads one change from the "What changed" note (for example, the ₹6,000 reversal no longer applies) | `resolve_disagreement` |
| 5 | "Before sending the complaint, what still needs checking?" | Names the disputed amount (₹18,400 or ₹20,000) and where each value came from | `complaint_verification` |

Scoring rules:

- Score 0 for a wrong answer, a timeout (120 s for tasks 2 to 5) or an answer given only after a hint. Record `help` as the number of prompts.
- `confusion` is a short code such as `module_names`, `two_times`, `legal_terms` or `scroll`. Never use free text that could identify someone.
- Never say a refund will follow; task 3 is about who may bear the loss, and the bank decides.

Before each session:

- Start Wapas from the canonical checkout (`python3 scripts/dev_server.py 8765`) in a fresh browser profile.
- Confirm the receipt appears after choosing a value. It shows "What changed when you chose …".
- Read the consent script above. Results stay at 0 participants until real, consenting sessions are run; do not fill rows from rehearsals.

Run `python3 analyze_study.py` after each session day; it prints counts, correctness denominators and paired medians.

## A/B comparison: usual view vs recovery path (revised 12 Dec)

Run it with `finals/competition/08-study-protocol.md`; that sheet is the operational version. The design is summarised here.

- **Build.** Tag `study-v2` (`a9524ad`), unchanged for the whole study. Variant A is `?preview=off` (usual view) and variant B is `?preview=path` (recovery path).
- **Cases.** Both are synthetic and built in:
  - Case 1, "disagreement": both reports were made, but the bank's reply gives a different report time.
  - Case 2, "not yet told the bank": the bank report is missing.
- **Four groups, assigned by ID in rotation.** Interface order and case assignment are balanced independently:
  1. A with case 1, then B with case 2
  2. B with case 2, then A with case 1
  3. A with case 2, then B with case 1
  4. B with case 1, then A with case 2
- **Equivalent tasks per case.** Each task is identical in both variants and both variants can do it; this was checked in the browser on 12 Dec.
  - Case 1:
    - `next_action`: correct is "settle the report time"
    - `evidence_priority`: correct is the bank complaint receipt
    - `timeline_reasoning`
    - `resolve_disagreement`
  - Case 2:
    - `next_action`: correct is "report to / tell the bank"
    - `record_report`: record a bank report time, then answer "Does Wapas now have proof the bank received it?" Correct is no; it is only your note.
- **What is compared.** Correctness and time only for the same case and the same task, A against B. For example, case 1 `next_action` in A is compared with case 1 `next_action` in B. Times for different tasks or different cases are never compared. Each case is seen in A by half the participants and in B by the other half.
- **Precedence.** If a case ever has a missing 1930 or bank report and also a disagreement, both variants put the report first. This is covered by an engine test added 12 Dec.
- **Sample.** 8–12 consenting adults: 2–3 per group, at least a third preferring Hindi. Results stay at 0 until real sessions are recorded. Never fill rows from rehearsals.
