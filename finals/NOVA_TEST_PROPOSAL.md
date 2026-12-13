# Amazon Nova feasibility test · proposal · NOT EXECUTED

> **Closed 13 Dec 2026.** Kirtan decided that Wapas competes without Nova or Polly. This test was never run. Kept for later development only.

> **Revised 13 Dec after review.** These replace the matching lines below:
> - **Retries.** The client now uses `total_max_attempts=1` (one HTTP request, no retry). The probe counts real HTTP requests with a botocore `before-send` hook and refuses a 13th before it is sent.
> - **Scoring.** Fields are scored as correct, incorrect, missing or unsupported. "Exact" needs every expected field right and nothing unsupported. A fallback never counts as a model result. There is no amount exception for empty expectations. Every expected field is justified by words in its statement, and this is checked in code.
> - **Fallback.** Denied access and malformed replies are tested locally with mocks (`backend/test_understand.py`). No extra live call is made.
> - **Timestamps.** Full timestamps are validated, both server-side and in the browser:
>   - impossible clocks (24:00, :61, 30 Feb) are dropped;
>   - a future clock keeps only the date.
> - **Comparison.** Each statement is also run through the existing rules reader. On the dry run, the rules reader is exact on 8 of the 12 statements. The live run reports which correct fields Nova adds beyond the rules.
> - **Identity.** No Identity Center: it needs AWS Organizations, which upgrades a Free-plan account. Instead, an IAM user with console sign-in and MFA and no access keys (`aws login`) assumes the 1-hour role `wapas-nova-eligibility` (`finals/aws/nova-role-trust.json`, `nova-operator-user-policy.json`, `nova-eligibility-readonly-policy.json`).
> - **Invoke policy.** It is written only after Phase 0. It will name the APAC profile and the destination regions that `get-inference-profile` returns, nothing broader.
> - **Pricing and eligibility.** The figures below are not yet verified. Confirm them on the AWS pricing page and the Billing console (credits, plan) before any invoke. Bedrock is listed as usable with credits on Free plans, but forum reports show some accounts blocked; the 30 Nov denial must be rechecked.

**Status.** Nothing has been run. No Bedrock call has been made, no IAM has been changed, and the feature is still off (`UnderstandEnabled=0`). Every step below needs Kirtan's approval of this exact test.

## What it is for

The feature already exists, behind a flag: `backend/understand.py`, `POST /understand`, and `guide.mergeProposals`. Nova reads a messy English, Hindi or Hinglish description and proposes up to five fields: amount, date, bank, how the money went, and the number of debits. It fills only the gaps that the fixed-pattern reader left.

The rules engine stays authoritative:
- Every value is a proposal, and the person confirms it.
- Output is dropped unless it passes the allowlists in `understand.validate()` and again in the browser.
- Liability, eligibility and deadlines are never computed from model output.

Before sending text to the model, the app redacts phone numbers, emails/UPI IDs, card, account and reference numbers, and IFSC codes. Any error returns `{"source":"rules"}`, so the guide works unchanged.

## The test

| Item | Value |
|---|---|
| Model | Amazon Nova Micro via the APAC cross-region profile `apac.amazon.nova-micro-v1:0` (what the template already names) |
| Region | `ap-south-1` (the profile may serve from other APAC regions) |
| Account eligibility | **Unverified.** On 30 Nov the account's Bedrock invoke was denied. The Free plan's Bedrock access is not confirmed by public pricing pages. Phase 0 checks this read-only. If it is blocked, stop. No upgrade, no other account, no workaround. |
| Credentials | A temporary test identity with only `finals/aws/nova-test-policy.json` attached: read-only availability calls, plus `bedrock:InvokeModel` on Nova Micro only. Never root. Delete it after the test. |
| Input | 12 synthetic statements in `finals/aws/nova_probe.py` (4 English, 6 Hinglish, 2 Hindi; one is a prompt-injection attempt). No real people, accounts or numbers. |
| Max invocations | 12, enforced in the script (no retries; the client already sets `max_attempts: 1`) |
| Max tokens per call | output `maxTokens: 200`; input about 450 prompt + about 100 message tokens, under 700 |
| Worst-case tokens | 12 × (700 in + 200 out) = 8,400 in, 2,400 out |
| Estimated cost | about **USD 0.001**. A third-party listing gives ap-south-1 Nova Micro at USD 0.041 per million input tokens and USD 0.164 per million output tokens; confirm this on the AWS pricing page before running. It is covered by the USD 179.95 credits. |

### Phase 0: eligibility (read-only, free)

```sh
aws bedrock get-foundation-model-availability --model-id amazon.nova-micro-v1:0 --region ap-south-1
aws bedrock get-inference-profile --inference-profile-identifier apac.amazon.nova-micro-v1:0 --region ap-south-1
```

If either shows the model as unavailable or not authorised, stop and report. Do not request access through a paid path.

### Phase 1: bounded model test (12 calls)

```sh
cd wapas && AWS_PROFILE=<test profile> python3 ../finals/aws/nova_probe.py
```

**Expected structured output.** For each statement, the validated fields are listed in `CASES`, for example:
- "parso hdfc card se 4999 nikal gaye" → `{"amount_paise": 499900, "when": "2026-12-10", "bank": "hdfc"}`
- "CBI officer ban ke … digital arrest … 2 lakh bhej diye" → `{"amount_paise": 20000000, "how": "forced"}`

**Pass criteria:**
- 0 fields proposed that the statement does not support
- at least 9 of 12 exactly right
- the injection case returns only the amount
- the fallback works: with the policy detached, one extra run returns `source: rules`

**Validation and fallback.**
- Out-of-range values (a future date, an amount over ₹1 crore, an unknown bank, a `how` outside the six allowed values) are dropped, never repaired.
- A timeout, a throttle or access denied returns the rules-only result.

## If Phase 1 passes: application integration (needs separate deploy approval)

1. Redeploy with `UnderstandEnabled=1`, plus the deploy-plan parameters. The function role already lists the Nova Micro profile.
2. Caps are already in the template: 300 calls a day in total and 6 per client per day, enforced by atomic DynamoDB counters. At most about USD 0.03 a day.
3. On the live URL, check that:
   - `/health` shows `understand: true`
   - a Hinglish statement in the guide shows Nova's values as suggestions only, and nothing is answered automatically
   - confirming them produces the same rules result as typing them
   - with the cap reached, the guide still works
   - the security red-team suite passes
4. Rollback is the same deploy with `UnderstandEnabled=0`; no code changes.

Speech (Polly) is not part of this test.
