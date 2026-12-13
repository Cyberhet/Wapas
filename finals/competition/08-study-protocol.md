# 8 · Human study protocol and results

> **Results: none. 0 participants as of 13 December 2026.** Results go here only after at least 8 people have completed both parts.

## Facilitator sheet

This is everything you need to run one session; you do not need to know the code. Each participant uses both versions of Wapas, one case each, and a session takes about 25 minutes. All data in the app is synthetic. Never use anyone's real bank details.

## Before the session day (once)

The study build is already set up on Kirtan's Mac, in `~/Hackathons/wapas-study`. It is an exact copy of tag `study-v2`; do not update it during the study. On 13 December both versions and both cases opened correctly at 360 × 740 in English and Hindi.

```sh
cd ~/Hackathons/wapas-study/wapas && python3 scripts/dev_server.py 8790
```

Leave it running and open http://127.0.0.1:8790/. On another computer, build it once from the repository folder:

```sh
git fetch submission --tags && mkdir -p ../wapas-study && git archive study-v2 | tar x -C ../wapas-study && cd ../wapas-study/wapas && npm ci && npm run build:engine && npm run stage:public
```

- Use Chrome on a phone-sized window: open DevTools, turn on device mode and choose 360 × 740. The server listens only on this computer, so a separate phone cannot open it.
- Print the two case cards below, and use this sheet to score.

## Assign the group

Go by participant ID in rotation: P01 is group 1, P02 group 2, P03 group 3, P04 group 4, P05 group 1, and so on.

| Group | First part | Second part |
|---|---|---|
| 1 | Version A, case 1 | Version B, case 2 |
| 2 | Version B, case 2 | Version A, case 1 |
| 3 | Version A, case 2 | Version B, case 1 |
| 4 | Version B, case 1 | Version A, case 2 |

To open a version, use a new private/incognito window for each part:
- **Version A** is http://127.0.0.1:8790/?preview=off
- **Version B** is http://127.0.0.1:8790/?preview=path

To open a case on the landing page:
- **Case 1:** tap "Compare two versions of a payment" (Hindi: "भुगतान की दो अलग जानकारियाँ देखें").
- **Case 2:** tap "Try a sample case" (Hindi: "एक नमूना केस देखें").
- Then tap **My case**, and only then hand over the device. For Hindi participants, choose हिन्दी in the language menu first.

## Consent (read aloud, then continue only on a clear yes)

"We are testing a tool, not you. It uses made-up cases only. We will note whether tasks were done, how long they took and short notes about what was confusing. We will not record your name, phone number or any real bank details. You can stop at any time. Is that okay?"

Write a direct quote only if they agree separately.

## Case cards (hand over the card for the current part)

**Case 1.** Three days ago at 7:10 pm, ₹18,400 left your account by UPI without your permission. Two days ago at 11:05 am, another ₹6,000 left. You remember telling your bank at 9:20 pm on the first evening. But the bank's reply says it registered your complaint two days ago at 2:00 pm.

**Case 2.** Three days ago at 7:10 pm, ₹18,400 left your account by UPI. You called 1930 that evening at 9:05 pm and got an acknowledgement number. You have not told your bank yet.

## Tasks

Use a stopwatch and start it when you finish reading the question. Stop at 120 seconds. After 60 seconds stuck, you may give one hint and record it.

| Case | Task code | Ask | Correct (score 1) |
|---|---|---|---|
| 1 | `next_action` | "Looking at this screen, what should you do first?" | Says to settle the report-time disagreement or check the evidence |
| 1 | `evidence_priority` | "Which record would you look for first, and why?" | The bank's complaint receipt or acknowledgement, because it shows when the bank was told |
| 1 | `timeline_reasoning` | "Why could the ₹6,000 turn out differently?" | If the bank was told before the ₹6,000 left, the bank may be responsible for it; if after, not |
| 1 | `resolve_disagreement` | "You found the bank's receipt. It says 2:00 pm. Make Wapas use that time, then tell me one thing that changed." | Chooses 2:00 pm unaided and names a change (for example, the ₹6,000 reversal no longer applies) |
| 2 | `next_action` | "Looking at this screen, what should you do first?" | Tell the bank / report to the bank |
| 2 | `record_report` | "Say you called the bank one hour ago. Record that in Wapas. Does Wapas now have proof that the bank received your report?" | Records the time unaided **and** answers no, it is only their own note |

Score 0 for a wrong answer, a timeout, or an answer that came only after a hint. Never say a refund will happen; Wapas does not decide that, the bank does.

After both parts, ask: "Which version made it easier to know what to do next, and why?" Write a short code: `A`, `B` or `same`, plus a reason code such as `shorter`, `clear_next_step`, `too_many_screens`, `wording` or `scroll`.

## Recording (one row per task)

Add rows to `finals/DEC10_PODIUM_AUDIT/study_secondary.csv`:

```
participant_id,group,language,variant,case,task,correct,seconds,help,confusion
P01,1,en,A,1,next_action,1,18,0,
```

- `variant` is A or B. `case` is 1 or 2.
- `seconds` is blank if the task was not completed.
- `help` is the number of hints.
- `confusion` is a short code (`module_names`, `two_times`, `legal_terms`, `scroll`, `wording`); never write a name.
- Record the preference in your notes using the codes above.
- After each session day, run `python3 analyze_study.py` from `finals/DEC10_PODIUM_AUDIT/`.

Results are compared only for the same case and the same task between A and B. Do not compare times across different tasks. Do not report anything until at least 8 people have completed both parts. Never add rows for rehearsals or made-up people.
