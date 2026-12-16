# Caffeine · Wapas · 11 December 2026

GitHub default main is 5a269674. Both open PRs now target main. Remote backup tags round1-production (6757d535), round1-docs (e229332), pre-main-default (5a269674) were created atomically with main. No GitHub Actions workflows found. Local main now tracks submission/main at the same revision. The original empty commit 759465d is preserved on local-initial-checkpoint and the original workspace retains its untracked competition PDF.

PR 1 merged. PR 2 head 44f0b06. PR 3 head 41a7d26. Local integration b52824d has 11 uncommitted files, including product and backend changes. The accurate-intelligence worktree retains the audit and untracked submission assets. finale/caffeine-dec10 has additional uncommitted changes. Original stash preserved.

Local candidate finale/recovered-product is based on remote main. Reused the existing localized draft and evidence fixes from the integration worktree. Changes touch engine/src/workspace.ts, engine/test/workspace.test.ts, web/workspace.js, web/guide.js, generated engine JS and tests/workspace_journey.py under wapas. Candidate now shows transaction IDs beside conditional routes and avoids totaling overlapping routes. The browser showed the 6,000-rupee post-report route for the earlier timestamp and its absence for the later one. The checklist records what the user marked and asks for bank confirmation.

Workspace unit tests 29/29. Candidate workspace browser journey 59 checks, zero issues. Local dev server on 127.0.0.1:8765, health OK with optional speech and understanding disabled. PR 3 consent defect observed in the combined checkout: checked input disappears synchronously before consent is read. Combined verify:all stopped at ui_audit.py:97. Separate real backend 320px browser probe persisted all four languages. Investigate the static audit discrepancy before joint integration. Test logs in /tmp/wapas-{pr2,pair,product}-recovery.log.

AWS CLI explicitly reports expired login. User runs aws login --profile default. No deployment authorized. Study materials and header-only results sheet in accurate-intelligence worktree under finals/DEC10_PODIUM_AUDIT. Team collects 8–12 paired observations. Merge, substantial innovation and deployment require separate approval.

## Innovation decisions for approval

1. Prioritize the next evidence request. The existing comparison ranks contradictions already in the file. A person with missing facts also needs to know which record to request first. Replay supported alternatives through the deterministic engine and rank by changes to route, deadline and affected debit. Show plausible branches with no invented probabilities. Medium scope, Bharat Impact and Innovation. Test with paired missing-fact fixtures and measure the first correct document selected. Keep account identifiers local.
2. Produce a complaint with traceable claims. Existing draft labels now read naturally, but a recipient still has to reconstruct the origin of a statement. Attach local evidence references, confirmation state and applicable rule paragraph to each material sentence. Medium scope, Working Build and Innovation. Treat pasted evidence as quoted data, omit secrets, distinguish user claims from bank confirmations. Check every exported sentence against fixtures with absent, conflicting and superseded facts.
3. Add a conditional multi-debit action map. Existing cards compare an alternative; they do not show one coherent next action across multiple debits with shared prerequisites. Group transactions by confirmed chronology, link the document that resolves each fork, then recompute affected actions after confirmation. Medium to large scope, Innovation and Demo. Avoid double counting and silently mixing regimes. Validate with reordering, same-time and partial-reversal fixtures and ask participants to explain both branches.

Public comparators in the December 10 benchmark include PayRakshak (1930 guidance) and SatarkAI (first-hour help and screenshot complaint preparation). Competitive superiority and actual finalist identities have not been measured. No new feature authorized.

Solo PR 2 and PR 3 passed engine/API, typecheck, browser journey and UI audit. Both stopped in visual_regression.py:240 waiting for the sample receipt button. PR 2 repeated the same timeout. A separate PR 2 run passed workspace 55, simplicity 33, guide 60, bank-call and evaluation. Combined UI audit passed on a later diagnostic rerun; two earlier failures make the static gate intermittent. Do not attribute the timeout to one teammate without a controlled baseline comparison. PR 3 OCR loader SHA-384 matches the pinned CDN file. AWS documents AllViewer/AllViewerExceptHostHeader for uncached Authorization forwarding; the proposed origin policy individually allowlists Authorization. _client_budget_key prioritizes a viewer header over the API Gateway identity and preserves IPv6 ports. Existing API tests cover current read-only tokens. Direct authorization checks returned 200 for current helper reads, 403 for current helper writes and 401 for legacy write/missing-scope sessions. Local Chromium with the proposed CSP header completed OCR on the synthetic receipt. CloudFront deployment remains unverified.

Production /dev/health replied OK. Production workspace.js byte-matches the Round 1 tag, differs from remote main. No authenticated AWS resource or billing inventory obtained. Study kit and sheet copied into this candidate; running analyze_study.py returned 0 participants and 0 observations.

Final local verification on 11 Dec. npm run verify:all exited 0 on the product branch (194 JS engine tests, 12 Python engine tests, 17 JS and 6 Python bank-reply tests, 61 API tests, typecheck, browser/UI audits, 2,490 visual assertions, 59 workspace checks, 33 simplicity targets, 60 guide checks, bank call and evaluation). An earlier run had two assertions tied to the old route name; updated them to the new wording while retaining the conditional branch and history checks. An intermediate run timed out entering intake in the UI audit. The last report-time instruction was staged while the successful full suite was in progress; the final staged assets separately passed the 59-check workspace journey and a localhost Chromium confirmation flow with zero console/page errors. The dated compensation paragraph follows RBI commercial-bank directions 76T (notification 13543). Test runs regenerated tracked artifacts locally. No candidate commit or push. Next actions: stabilize the static PR browser gates, resolve PR 3 review items with its author, run paired study, authenticate AWS. Request approval for a new innovation only after choosing scope.

## Sprint 02 · AWS read-only inspection · 11 December 2026

Default profile, Mumbai, with billing and global service metadata in their respective endpoints. Supersedes the expired-login entry. No resource, permission, billing or production-data changes. No Bedrock runtime or Polly synthesis calls.

- CloudFormation wapas UPDATE_COMPLETE, last updated 30 Nov 09:39 UTC. Lambda wapas-dev Active, Python 3.12, 512 MB, 25 seconds. Only $LATEST, no aliases; code SHA-256 (base64) PLPm9V9c0cN0aVSfZYZTGLf5/yy1Qtdi3dfxOTPKT4o=. API Gateway EDGE REST dev deployment wiipl9; public ANY / and /{proxy+}, Lambda proxy to wapas-dev, no stage cache or tracing. Live /dev/health returned OK, engine 1.0.0, packs 2026-11-28.1.
- DynamoDB ACTIVE on-demand case_id table; expires_at TTL enabled, PITR disabled. Default encryption at rest (no custom SSE description). 157 read and 155 write capacity units in the 25 Nov–11 Dec window. S3 evidence bucket: all four public-access blocks, owner-only ACL, no bucket policy, AES256 default encryption, enabled one-day expiration for all keys.
- Function role has BasicExecutionRole logging, table CRUD, bucket CRUD including ACL/lifecycle, SES, Transcribe, Scheduler, PassRole and only the local Nova Lite foundation-model ARN. No Polly permission or APAC profile resource. Scheduler role can invoke wapas-dev. Candidate and deployment share core handler/resource shape; candidate flags, Micro/profile permissions, Polly and dashboard require an infrastructure update. No change set executed.
- CloudWatch Lambda logs present, 251323 stored bytes, no explicit retention. Lambda 150 invocations, zero Errors/Throttles for 4–11 Dec. No matching Wapas metric alarms or dashboard found. No production log messages or case records read.
- Active FREE account plan expires 18 March 2027; remaining credit USD 179.954445. Account-wide gross unblended usage USD 0.0155555004 in November and USD 0.0006508642 in December to inspection; credits offset both to rounding, tax zero. Not project-specific; current month provisional. Monthly USD 5 budget has ACTUAL >80% SNS notification, state OK. SNS topic has 0 confirmed and 0 pending subscriptions; there is no subscribed recipient.
- Nova Micro and Lite: AVAILABLE entitlement and region, ACTIVE APAC profiles, NOT_AUTHORIZED on both foundation-model availability responses. One account-level invocation metric and one client error on Nov 28, without model or application dimensions. No successful Wapas inference verified. Polly lists Aditi and Kajal for Hindi including additional languages. Available metrics show DescribeVoices, no synthesis evidence. Production health exposes no understand/speak flags. No paid invocation needed for this inspection.
- CloudFront has zero distributions. Stack IncludeCloudFront=false. CloudTrail recorded Wapas validation failure and then account verification AccessDenied on Nov 29. Current listing access does not establish creation eligibility. AWS Support confirmation is the read-only path to resolving that uncertainty.
- Subsequent development: use short-lived Identity Center developer access with MFA, scoped Wapas metadata reads for CloudFormation, Lambda, API Gateway, DynamoDB, S3 and monitoring. Separate billing observer if required. Exclude case/log contents, IAM mutation, production writes and deployment. If optional invocation is later approved, use a dedicated test role, exact model/profile resources and synthetic inputs. Keep PassRole restricted to the required role and service; remove runtime ACL/lifecycle privileges if unused. No IAM changes applied.

### Decision-critical evidence in the local candidate

Evidence now compares earlier and later hypothetical times for missing bank report, NCRP report and per-debit alert records. The existing assess and compareAssessments functions identify which routes and deadlines change. The evidence screen recommends the record affecting the most routes, then the most deadlines, and displays the transaction reference for an alert. English/Hindi copy asks users to report immediately. Scenario values never enter confirmed facts, drafts, persistent storage or AWS. This is a sensitivity check at two endpoints; other evidence fields and intermediate thresholds are outside this increment.

Regression fixtures cover a missing report across two debits, immutable input, and disappearance after confirmation. Browser fixture covers a missing alert and its transaction-specific deadline. Increased the shared static browser test server listen backlog from 5 to 128 after reproducing the intake timeout; the real local backend already uses 128. No browser assertions removed. No human study has yet measured the ranking's usefulness.

## Sprint 03 · Claim-level evidence traceability and PR preservation · 12 December 2026

Preserved Sprint 02 work on `finale/recovered-product` in `daabeb9` (product fixes, `prioritizeEvidence`, test server backlog) and `8f90a12` (`DEVELOPMENT_LOG.md` and paired study kit), excluding unrelated regenerated artifacts.

- Implemented claim-level evidence traceability (`ClaimRecord`, `traceFieldSpecs`, `buildFactClaims`) across `complaint`, `reasons`, `rejection`, `ombudsman`, and `compensation` drafts in `wapas/engine/src/workspace.ts` (compiled to `wapas/web/engine/workspace.js`), integrated inline under `#claimTraceability` in `wapas/web/workspace.js` and `wapas/web/styles.css`.
- Tracks underlying fact, transaction reference(s), supporting sources, provenance, superseded sources, confirmation status (`user_confirmed`, `reported_unverified`, `extracted_awaiting_confirmation`, `disputed`, `missing_evidence`, `conditional_assessment`), unresolved conflicts, applicable verified RBI citation, statement kind (`factual`, `conditional`, `remedy`), why it appears, and correction guidance in English and Hindi. Never claims file hashes prove document authenticity and clears stale manual draft edits when facts change or contradictions are resolved while preserving `model.history`.
- Verified after final edits: `tsc -p engine --noEmit`, 213/213 Node tests (`workspace.test.ts` includes multi-debit, all six states, non-hardcoded timestamps/amounts, superseded evidence, EN/HI, and truthful file-hash limit), 12/12 Python engine tests, 6/6 Python bank-reply tests, 61/61 Python API tests, `validate_infra.py`, `evaluate_local.py`, `simplicity_acceptance.py` (33/33), `workspace_journey.py` (69/69 including read-only helper inspection and Hindi UI), `browser_journey.py` (0 issues), `ui_audit.py` (0 issues), `visual_regression.py` (2,490 assertions, 0 issues), `guide_journey.py` (60/60), and `bank_call_journey.py`.
- Refreshed and reviewed PR #2 (`44f0b06`) and PR #3 (`41a7d26`) on GitHub without modifying teammate branches or merging into `main`: commented on PR #2 asking Aryan to isolate/fix intermittent browser failures (`visual_regression.py:240` `#loadSynthetic` timeout and combined language persistence); requested changes on PR #3 for the consent checkbox rerender race (`web/guide.js:743-745`), spoofable quota header priority and IPv6 port preservation (`backend/app.py:321-330`), and `ApiOriginRequestPolicy` `Authorization` allowlist (`infra/template.yaml:221`).

## Sprint 04 · PR #4 correctness fixes and multi-debit action map · 12 December 2026

- **Custom draft preservation & exact line comparison:** `resolveContradiction` and `recordChange` (`wapas/engine/src/workspace.ts`) and `commit` (`wapas/web/workspace.js`) no longer discard `model.drafts`. `draftMeta` (`baseSig`, `outdated`, `changedReason`, `updatedAt`) preserves user-edited text and flags it outdated when facts change; `compareDraftLines` and `#apCompareBox` allow comparing edited wording against the updated generated draft or rebuilding without semantic guessing. `#claimTraceability` is labelled as traceability for generated key facts and requests (`#apEditedTraceNotice` + per-card edit-change warnings).
- **Provenance & prioritization:** `traceFieldSpecs` requires accepted candidates to match the current fact value (`sameValue`), records stable `recordRefs` (`fact:*`, `candidate:*`, `evidence:*`, `txn:*`, `ack:*`, `bank_reply#*`), distinguishes documentary corroboration from `user_confirmed_only`, and explicitly states documents are not independently authenticated. `prioritizeEvidence` probes bounded rule checkpoints (`occurredAt` ± 1m, 3/5/7/10-day windows) alongside material contradictions (`hypothetical: true` on missing-fact probes) and flags `urgentReportingFirst` when bank/1930 reports are missing.
- **WH24 holdout schema analysis:** Investigated `WH24` in `wapas/engine/test/fixtures/workspace_holdout.json` (frozen at `7311f94`). Confirmed the extra `customerAction` key in `toStored` is an intentional schema addition from `5a26967` (`types.ts:47`, `FACT_KEYS` in `workspace.ts`), not a regression. Original holdout fixture preserved untouched; current 12-key schema verified separately in `workspace.test.ts`.
- **Multi-transaction conditional action mapping:** Implemented `buildConditionalActionMap` (`wapas/engine/src/workspace.ts`) reusing `investigate()`, `assess()`, `buildStrategy()`, `findContradictions()`, `prioritizeEvidence()`, and `compareAssessments()`. Maps per-debit `relationToBankReport` (`before_report`, `at_report`, `after_report`, `unreported`, `disputed_report`), alert status, applicable pathways/actions/deadlines, and disputed/hypothetical forks; preserves duplicate flags without double-counting, never sums mutually exclusive pathways, separates current law from 2027 simulations, and explicitly discloses `unattributedPartialRecovery`, `mixedRegimes`, and `singleAccountReportModel` limitations inside `#txConditionalMap` (*My payments*) and `#stConditionalMap` (*What to do next*, plain-language).
- **AWS readiness proposal (read-only, unapplied):** Least-privilege IAM needed on the deployed Round 1 `wapas-dev` role matches `wapas/infra/template.yaml:112-122` (`bedrock:InvokeModel` scoped to `apac.amazon.nova-lite-v1:0`, `apac.amazon.nova-micro-v1:0` inference profiles and `amazon.nova-{lite,micro}-v1:0` foundation models + `polly:SynthesizeSpeech` with `Action` scoped to synthesis only); note account-level Bedrock `NOT_AUTHORIZED` / Free-plan restrictions may still block inference until verified. Proposed monitoring: subscribe an operator endpoint to the existing `$5` budget SNS topic, set CloudWatch log retention (e.g. 14 days on `/aws/lambda/wapas-dev`), and add Lambda Errors/Throttles/5XX alarms without enabling paid upgrades.
- **Verification after final CSS fix (`styles.css` 320px wrapping):** `tsc -p engine --noEmit`, 216/216 Node tests, 26/27 holdout tests (`WH24` preserved for `customerAction`), 12/12 Python engine tests, 6/6 bank-reply tests, 61/61 API tests, `validate_infra.py`, `evaluate_local.py`, `simplicity_acceptance.py` (33/33), `workspace_journey.py` (77/77), `browser_journey.py` (0 issues), `ui_audit.py` (0 issues), `visual_regression.py` (2,490 assertions, 0 issues), `guide_journey.py` (60/60), and `bank_call_journey.py` passed. Updated `finals/DEC10_PODIUM_AUDIT/08_BHARAT_IMPACT_STUDY.md` with secondary tasks for evidence prioritization and complaint verification; `study_results.csv` remains at 0 participants.

## Sprint 05 · Multi-debit correctness, WH24 compatibility, guide urgency · 12 December 2026

**Recovered state.** On takeover the branch matched `submission/finale/recovered-product` at `4d79f58`. The only uncommitted source change was a partial edit to `wapas/engine/src/workspace.ts` (+102/−47: `txnActionIds`/`sharedActionIds`, `isAggregate`/`coveredTxnCount`, `probePoints` reuse, outcome de-duplication, `regimeScope`, `hasFutureDatedTxn`). It typechecked and passed 34/34 workspace tests. Saved as a patch in the session scratchpad before building on it. `web/workspace.js` had no changes. All other dirty files were regenerated test artifacts (screenshots, JSON reports, `.ics`), left uncommitted as in earlier sprints. No reset, stash or worktree change.

**Commits on `finale/recovered-product`.**
- `df9ad79` fix(workspace): reporting-window deadlines attach only to the debit the engine anchors them on (`windowAnchors` mirrors `buildR2017`/`buildR2027`: earliest alert date, else earliest debit date); after-report clocks and shared anchors move to `caseDeadlines`. Case-wide actions listed once (`caseActionIds`, computed from contradiction scope instead of the earlier regex); debit cards show only transaction-specific steps. Routes covering several debits render as "₹X total across N payments". Missing-evidence branches now probe each real deadline's last minute and the minute after, plus ±1 minute around each debit, and collapse consecutive equal outcomes to the latest time (a decision boundary). Possible near-duplicates (same amount within 2 minutes, own reference) are no longer dropped from forks or post-report lists. Future-dated payments get a limitation note. `restoreModel` drops unknown `customerAction` labels rather than carrying them. Removed dead `ask_waiver` per-debit code (bank-waiver pathways are `guidance`, which `investigate` filters out).
- WH24: new `engine/test/workspace_holdout_compat.test.ts` re-checks every WH24 storage expectation and asserts the only stored-key difference from the frozen fixture is `customerAction`. Fixture untouched; the strict holdout still reports WH24 as the one failure (by design). `customerAction` round-trip, null and unknown-label behaviour tested separately in `workspace.test.ts`. New script `npm run test:holdout`.
- `03f8169` fix(guide): found in the browser review below.
- `5810bba` docs: `finals/AWS_RELEASE_READINESS.md`; `study_secondary.csv` plus analyzer support for the Wapas-only secondary tasks.

**Browser review (localhost, synthetic case "₹12,000 by UPI yesterday 7pm, no OTP shared").** Highest-impact weaknesses:
1. After answering "Not yet" to both 1930 and bank, *Do this now* showed only 1930. Under the 2017 rules the bank report window drives liability. Fixed: bank report shown beside 1930 with its date, marked approximate.
2. The call sheet showed ₹12,000 and 11 Dec while the plan said "Still needed: the amount and when it happened". Fixed: values read from the user's words are asked for confirmation instead.
3. "Yesterday at 7pm" yields a date but not the time, so the user retypes it. Not fixed: date-only reading is a deliberate guard (`guide.ts:96`); the guide asks for the time explicitly.

**Verification.** See the results block below for the exact SHA tested.

**Open items.** PR #4 awaits your merge approval. PR #2 (`44f0b06`) and PR #3 (`41a7d26`) unchanged since 11 Dec; PR #3 still has changes requested. AWS: proposal only, nothing applied, no AWS API calls made this sprint. Study: 0 participants. Next executable action: approve and merge PR #4, then run the paired study on the merged commit.

### Sprint 05 verification results

Isolated `git archive` export of `5810bba` (same code as the pushed head; later commits touch only docs), node_modules symlinked, 12 Dec: `npm run verify:all` exit 0. Node 202/202 (engine, workspace incl. WH24 compat, privacy, guide, scam), Python engine 12/12, bank reply 17/17 JS + 6/6 Python, API 61/61, build and stage, `validate_infra`, typecheck, browser journey 0 issues, UI audit 0 issues, visual 2,490 assertions 0 issues, workspace journey 79 checks 0 issues, simplicity 33/33, guide journey 64 checks 0 issues, bank-call passed, evaluation written. `npm run test:holdout`: 27/28, the only failure the frozen WH24 (expected; compat test passes). `tests/signature_contradiction.py`: OK. `df9ad79` alone also passed the full `verify:all` in isolation.

### Consolidation (Phase 00)

See `finals/CONSOLIDATION_MANIFEST.md` for the inventory, backups and proposed merge order. Added root `CLAUDE.md`. Active team-name references corrected to **Caffeine** (`README.md`, `wapas/README.md`); historical Round 1 files under `wapas/submission/` and `research/` keep "CaffeineComplete" deliberately. Local branch `integration/candidate-2026-12-12` (not pushed) = PR #4 + PR #3 + PR #2 merged + PR #3 review-fix commit `9e2ee66`.

### Integration candidate (local only, not pushed) · 12 Dec

`integration/candidate-2026-12-12` at `c2cb74b`: PR #4 code (`5810bba`) + merge PR #3 `41a7d26` + merge PR #2 `44f0b06` + `9e2ee66` PR #3 review fixes (consent read before re-render, quota key prefers API Gateway source IP, IPv4/[IPv6] port stripping; from checkpoint `d41f3fa`) + `c2cb74b` test-only switch of two Hindi checks to PR #2's language `<select>`. No textual merge conflicts. First isolated run of `9e2ee66` failed one workspace check (old toggle click); after `c2cb74b`, isolated `verify:all` exit 0: Node 202/202, Python engine 12/12, bank reply 17+6, API 64/64 (3 new quota tests), browser/UI 0 issues, visual 2,490 ×2 runs 0 issues (the earlier PR #2 receipt timeout did not reproduce in two runs), workspace 79, simplicity 33/33, guide 64, bank call passed; holdout 27/28 (WH24 expected); signature OK. Still open on PR #3: CloudFront `Authorization` forwarding in `infra/template.yaml`. Marathi/Kannada remain homepage previews.

Next executable action: Kirtan approves (1) merging PR #4, (2) pushing the PR #3 review fixes for Het, (3) merging PR #3 and PR #2 after rebasing on the new main; then fast-forward `~/Hackathons/AWS-IITB` to `main` and run the dev server from there.

## Consolidation complete · 12 December 2026

Canonical checkout `~/Hackathons/AWS-IITB` on `main` `de8fc2d` (PR #4 `437d836`, then PR #5 merging PR #3 + review fixes and PR #2). Details and backups in `CONSOLIDATION_MANIFEST.md`.

Verification of the merged tree (identical to `4cac550`, which differs from the fully verified `3efdd5b` only in `tests/security_redteam.py`): isolated `verify:all` exit 0 (Node 202/202, Python engine 12/12, bank reply 17+6, API 64/64, browser/UI 0 issues, visual 2,490 ×2 runs 0 issues, workspace 79, simplicity 33/33, guide 64, bank call passed); holdout 27/28 with WH24 the documented frozen failure and the WH24 compat test passing; signature contradiction OK; security red-team 19/19 against a dev server built from the same tree. Browser rechecks on the integrated build: en/hi/mr/kn each persist across reload with no page errors; `/understand` is requested only when the consent box is ticked (health stubbed to enable it).

Red-team note: the first red-team run looked like 10/16 because it pointed at an older dev server on 8765. With the correct server, 2 checks failed because they assumed helpers could edit; PR #3 made helpers view-only on purpose, so those checks now assert the stricter rule.

Local app: `cd wapas && npm ci && npm run build:engine && npm run stage:public && python3 scripts/dev_server.py 8765` → http://127.0.0.1:8765/.

Next executable action: browser-based product evaluation (Phase 02), starting with the first-minute flow and the conflicting-timestamp journey.

## Phase 02 evaluation, first pass · 12 December 2026 (branch `feat/guide-clock-time`)

I tested in the browser as a victim on a 360 px phone, starting from the guided entry.

**Fixed**
- The emergency note said "these two steps protect your rights" while showing only 1930 and the online report. Under the RBI 2017 circular, liability depends on telling the bank, so the note now names the bank too (English and Hindi).
- Wapas dropped the time of day the person wrote, even an explicit one ("10 December at 2:30 pm"), and then asked them to type the date and time again. Now a single clock time next to the date is proposed with the date, and the person still confirms it. A time written right after "reported", two candidate times, or a time later than now keeps the date only. Covered by a new test in `guide.test.ts`.
- After someone answers "Yes, I reported it", the field was labelled only "Date and time". It now asks "When did you report it?" in English and Hindi.

**Proposed, not done**
- First load is about 1.1 MB uncompressed, measured at about 23 s on slow 3G. API Gateway compression is a one-line template change, added as step 4 of `AWS_RELEASE_READINESS.md`. It needs the approved redeploy.
- The 1930 card shows two audio buttons, "Read it to me" and "Listen". These should merge into one.
- Hindi time words such as "dopahar 2 baje" are not read as a time yet.

## PR 7 merged, audio control, first-load measurements · 12 December 2026

**PR 7 merged as `dbe1964`, head `39ce546`.** A clock time becomes the payment time only when all of these hold:
- It sits right next to a date phrase that resolves to the proposed date.
- Its clause is not about another event, such as a refund, an SMS, a call or the report.
- No other clock time appears outside such clauses.

Otherwise Wapas keeps the date only and asks for the time. Nine regression tests cover the review's statements and more. The copy now says "immediately" instead of "today" (English and Hindi). `verify:all` passed on an isolated export, with Node 204/204. Holdout is 27/28, with WH24 the documented failure. Signature contradiction is OK.

**Audio.** The 1930 card had two buttons, "Read it to me" and "Listen". It now has one control, "Read this step aloud", which reads the call script too when one is shown. Pressing it again stops it, and `aria-pressed` reflects the state.

**First load.** The script is `finals/perf/measure_first_load.py` and the profile is in `AWS_RELEASE_READINESS.md` step 4.

| | Today | With compression (simulated with `WAPAS_GZIP=1`) |
|---|---|---|
| Transferred | 1,097 KB | 275 KB |
| First paint | 22.9 s | 4.0 s |
| Guide ready | 24.6 s | 7.3 s |

Other things I tried:
- `fetchpriority="low"` on the app script made no difference (22.87 s).
- Deferring the scam, shelf, stage and hero scripts would save about 75 KB.
- At landing, about 196 KB of the workspace code goes unused. Deferring it needs the guide split from `workspace.js` (it imports `continueFromGuide`, `actionTitle` and `actionDesc`). That is proposed as a follow-up, not done.
- Minifying the CSS saves about 15% raw, but only about 12 KB once gzipped.

## Unified journey, step 1: the "what changed" note · 12 December 2026 (PR 9)

The design for review is the Claude Doc "Wapas recovery path: unified journey design" (https://claude.ai/artifact/2vWVo7dK67hUUDs54dpY89). It proposes five stages on My case. Step 1 needs no navigation change, so it shipped first.

**What the note does.** After someone chooses between two disputed values on Check my evidence, a short note shows what that choice changed. It is built only from engine output, comparing before and after:
- routes that now apply or no longer apply, with the payment and amount
- dates that appear or move
- how many complaint points were rebuilt
- that an edited letter is kept

A dispute that changes nothing says so. English and Hindi are covered. The workspace journey now runs 83 checks.

**Study kit.** `DEC10_PODIUM_AUDIT/08_BHARAT_IMPACT_STUDY.md` gained a five-task paired protocol: emergency action, evidence priority, timeline reasoning, resolving a disagreement, and complaint verification. It runs on the labelled synthetic case. `analyze_study.py` accepts the new task codes. There are 0 participants so far.

**Premium review.** Checked in the browser at 360 px and 1440 px, in English and Hindi:
- no horizontal overflow
- checkbox targets are 22 px, but each sits inside a full-width label
- 11 px text appears only in the decorative sample receipt

Not yet fixed:
- On desktop the emergency pill sits on top of the illustration and competes with it.
- The workspace screens are 3,600 to 4,200 px tall on a phone. The recovery path design addresses this.

**Competitors.** CaseSaathi (DEV post, 28 Nov) drafts complaints with AI narratives and template fields and sends generic follow-up reminders. Its post does not mention RBI liability rules, 2017 versus 2027 regimes, per-payment outcomes or conflicting evidence. Uniqueness beyond these two public sources is not claimed. UPI Sahayak's page could not be read (HTTP 403).

## Pre-freeze batch · 12 December 2026 (PRs 10 and 11)

**PR 10, release configuration (not deployed).**
- The template adds compression (`MinimumCompressionSize: 1024`) and four free-tier CloudWatch alarms: Lambda errors, Lambda throttles, API 5XX and API 4XX surge. They notify only through the optional `AlarmTopicArn`.
- `validate_infra.py` fails if compression is removed.
- `AWS_RELEASE_READINESS.md` is the final proposal: budget email, 14-day log retention (a CLI call, because the log group exists outside the stack), deployer, redeploy with a published Lambda version, optional AI checks, post-deploy checks and rollback.
- `sam validate` has not been run because SAM is not installed on this machine.

**PR 11, recovery path (preview) and reporting log.**
- **Turning it on.** `?preview=path` turns the path on, and `?preview=off` or the in-page link turns it off. The usual My case view stays the default.
- **The five stages:**
  1. Stay protected
  2. Check the facts
  3. Settle what changes your outcome
  4. Your complaint
  5. What happens next

  Status comes from confirmed facts, the engine and what the person marked done (`pathStages` in `web/workspace.js`). The current stage opens in the top card, and the others fold away.
- **Measured at 320–360 px:** the screen is 800–1,500 px tall, compared with 3,840 px for the usual overview.
- **Reporting log** (`logReport`, `reportChronology` in `engine/src/workspace.ts`). It records:
  - opened, tried and got through: notes only, never facts
  - a stated report time: fills an empty fact with provenance `report_log`, or becomes an open candidate, so a differing time shows up as a disagreement
  - an official reference: a 14-digit 1930 acknowledgement fills the number

  Device timestamps are labelled as the person's notes and never as proof of receipt. The log is stored in the case (`ws.reportLog`), validated on restore, and older cases still load.
- **Tests:** 5 engine tests (`engine/test/report_log.test.ts`) and 16 browser checks (`tests/recovery_path.py`, part of `verify:all`).
- **Landing.** On screens 741 px and wider, the emergency pill now sits above the headline in the copy column instead of on the illustration. It overlaps no copy at 800, 1,024 or 1,440 px.
- **Study.** The A/B protocol (usual view vs recovery path on equivalent synthetic cases) is in `DEC10_PODIUM_AUDIT/08_BHARAT_IMPACT_STUDY.md`. The tag `study-v2` pins both variants. There are 0 participants.

**Lazy loading.** Not done, deliberately. Deferring the workspace and guide modules would save about 75 KB uncompressed (about 7%) and would need the guide/workspace import split. Compression saves 822 KB with one template line. The emergency controls are in the HTML, so they appear as soon as the stylesheet does. A further step would be inlining the critical CSS for the emergency pill; that is a follow-up, not needed for the freeze.

## Release readiness · 12–13 December 2026 (PR 13, tag rc-2026-12-12)

**Reporting log correctness.** Eight checks were run in engine scripts and the browser. Three defects were reproduced and fixed:
- `logReport` accepted a future time, an unparseable string and a time before the first debit as the confirmed bank report time.
- The usual view's "record time" accepted a typed future time.
- Repeating the confirmed time added duplicate candidates.

`reportTimeIssue()` now guards both entry points with an English/Hindi reason.

These checks held with no change:
- Opening, trying or getting through never sets a fact.
- User times carry provenance `report_log` and are shown as "not yet backed by a document". Complaint claims say "Reported, not yet verified".
- Repeats never count as corroboration.
- The log survives save, reload and resume, and is deleted with the case.
- Helpers have no log controls.
- The log is not included in exports. The acknowledgement number is exported as before.

`tests/recovery_path.py` has 24 checks. A new engine test confirms a missing 1930 report outranks a disagreement.

**AWS (offline, no AWS calls).**
- `cfn-lint 1.58.0` reported no findings, and `sam validate --lint` (SAM CLI 1.175.0, credentials disabled) passed.
- A `samtranslator` diff against the live `round1-production` template shows additions only: dashboard, 4 alarms, and an alarm topic with its policy. Nothing is removed or replaced. One IAM inline-policy update (Polly, Nova profiles) is flagged for approval.
- The budget topic cannot accept CloudWatch, so the template now creates its own `wapas-dev-alarms` topic, which publishes only for this account.
- The API integration targets the function's unqualified ARN (`$LATEST`). Rollback is therefore `update-function-code` with the pre-deploy package, or a full redeploy of `round1-production`. A published version alone serves no traffic; the earlier proposal was corrected.
- Exact commands and least-privilege policies: `finals/AWS_DEPLOY_PLAN.md` and `finals/aws/`.

**Study.** Four groups balance interface order and case independently. Scoring is per case and per task. `finals/competition/08-study-protocol.md` is the one-page guide. `study-v2` is unchanged; it predates the report-time guard, which does not affect the scripted tasks.

**Browser review** at 320 and 360 px, English and Hindi, both cases: no overflow, no untranslated keys, no page errors. Resume after refresh works. A save failure shows "Could not save. Your work is still here."

**Release candidate `c35ba95`**, on an isolated export:

| Check | Result |
|---|---|
| `verify:all` | exit 0 |
| Node | 212/212 |
| Python | 12 |
| Bank reply | 17 + 6 |
| API | 64/64 |
| Infra | OK, 19 resources |
| Browser and UI | 0 issues |
| Visual | 2,490 assertions, 0 issues |
| Workspace | 83 |
| Recovery path | 24 |
| Simplicity | 33/33 |
| Guide | 64 |
| Bank call | passed |

Separately:
- Historical holdout 27/28, with WH24 the documented failure.
- WH24 compatibility test 1/1.
- Signature contradiction OK.
- Security red-team 19/19 against a dev server built from the same export.

## Product-excellence sprint · 13 December 2026 (PR 14, main `a7bd8a2`)

The fallback is `rc-2026-12-12`. `study-v2` is unchanged.

**Adaptive guidance.** `engine/test/guidance_matrix.test.ts` fixes the first action for 11 situations:

| Situation | First action |
|---|---|
| Fresh debit | 1930 |
| Bank not told | Bank |
| 1930 not told | 1930 |
| Multiple debits, both reported | Find the bank alert |
| Acknowledgement missing | Record the ack |
| Conflicting bank times | Settle the time |
| Partial recovery | Ask for the balance |
| Rejection | Ask for reasons |
| Deadline running | Find the bank alert (nothing is due yet) |
| Overdue | Chase the bank |
| Unknown facts | 1930 |

A missing report always leads. No change to the engine was needed.

**Language.** Twelve synthetic English, Hindi and Hinglish statements were tested. Three misreads were fixed in `guide.ts`; all of them are proposals only:
- "never shared OTP" was read as *shared OTP*
- "खारिज" was missed as a rejection
- "parso" / "परसों" / "day before yesterday" were read as yesterday

Left as they are (conservative; the user is asked):
- "10 ya 15 hazar" proposes 15,000
- "3 debits of 9999" offers ₹3 as a choice
- "click kiya link" gives no "how"
- bare amounts without ₹ or k are not proposed

**First minute.**
- Call 1930 and the online report link are visible with JavaScript off.
- The API sends `no-store`, and there is no service worker, so case data is never cached.
- There is no offline emergency page; it would need a service worker, which is proposed below and not built.

**Performance** at 360 px, 400 ms RTT, 50 KB/s, 4× CPU, gzip, median of 3, on `d784c16`:

| Measure | Result |
|---|---|
| Transfer | 284 KB |
| First paint | 4.10 s |
| Load | 7.33 s |
| Guide ready | 7.57 s |

Adding `modulepreload` for all 12 modules made first paint 6.77 s and guide ready 8.24 s, because the preloads compete with `styles.css`. It was reverted. The real cost is `styles.css`: 368 KB raw, 68 KB gzip, and render-blocking.

## Final performance and correctness sprint · 13 December 2026 (PR 16, tag `rc-2026-12-13`)

**Correctness (each problem reproduced before fixing).**
- **Negated OTP.** "I never shared OTP but transferred the money myself" and "I paid the scammer voluntarily without sharing OTP" were read as *without me*. A denied OTP now only rules out *shared OTP*:
  - an explicit self-payment proposes *paid myself*;
  - threats propose *forced*;
  - "without my permission" or "someone debited" proposes *without me*;
  - a denied OTP alone, or both payment and unauthorised signals together, proposes nothing, so the guide asks.
  - Older tests that expected "OTP nahi diya" to mean *without me* were changed.
- **Overdue complaint.** With the bank's 90-day deadline passed and no reply, the first action was "Wait for the bank's decision", marked urgent. This was wrong. Escalation to the RBI Ombudsman (already eligible, with its draft enabled) now leads, and the wait becomes "deadline passed". The matrix test now expects `ombudsman`.
- **Amounts.**
  - "3 debits of 9999" no longer offers ₹3.
  - "10 ya 15 hazar" offers both ₹10,000 and ₹15,000 to choose from.

**Stylesheet.** `styles.css` + `press.css` (390 KB) were split in original rule order, using a browser match against the landing as served:
- `styles.css` holds every rule that can match the landing (185 KB, 35 KB gzip) and is the only stylesheet that blocks rendering.
- `rest.css` (207 KB, 40 KB gzip) loads from the end of `<body>`. It blocks nothing painted before it; module scripts wait for it, so no script-rendered content is ever unstyled.
- `tests/critical_css.py` (in `verify:all`) proves at 320/360/768/1440 px, scripts off, that the landing is pixel-identical with `styles.css` alone and with both, and that Call 1930 and the online report link are visible and tappable from the critical styles.
- The i18n pass no longer rewrites unchanged text, which had repainted the page and pushed LCP to script time.
- No new dependency. The CSP is unchanged: no inline script, and the card's inline style is already allowed.

| Same profile, gzip, median of 5 | `d784c16` | `034f30d` |
|---|---|---|
| Bytes before first paint | 131 KB | **48 KB** |
| Call 1930 painted (usable: plain `tel:` link, not covered) | 4.10 s | **2.94 s** |
| First Contentful Paint | 4.10 s | **2.94 s** |
| Largest Contentful Paint | 7.28 s | **2.94 s** |
| Layout shift | 0 | 0 |
| Guide ready | 7.99 s | 8.31 s (+0.3 s) |
| Total bytes | 284 KB | 285 KB |

- The 2.5 s target was not reached. What remains is HTML (12 KB) plus critical CSS (35 KB) over a 400 ms RTT, 50 KB/s link.
- Guide readiness is 0.3 s later, because scripts wait for `rest.css`.
- Rejected after measurement:
  - `modulepreload` (first paint 6.8 s)
  - `preload` of `rest.css` (first paint 3.3 s)

**Offline emergency card.** `web/emergency.html` is a static English/Hindi card with no scripts and nothing personal. It is linked with `download` from the footer, which is visible without scripts, and from the emergency panel. No service worker.

**Amazon Nova.** `finals/NOVA_TEST_PROPOSAL.md`, `finals/aws/nova_probe.py` and `finals/aws/nova-test-policy.json` are prepared. Nothing has been invoked.

**Verified on an isolated export of `034f30d`:**

| Check | Result |
|---|---|
| `verify:all` | exit 0 |
| Node | 227/227 |
| API | 64/64 |
| Visual | 2,490 assertions, 0 issues |
| Recovery path | 24 |
| Critical CSS | 0 issues |
| Guide | 64 |
| Workspace | 83 |
| Historical holdout | 27/28 (WH24 documented) |
| WH24 compatibility | 1/1 |
| Signature contradiction | OK |
| Security red-team | 19/19 |
| Mobile review, 320/360 px EN/HI | no overflow, no raw keys, no errors |

## Nova eligibility check, Phase 0 · 13 December 2026 (read-only, nothing invoked)

- Signed in without root or access keys, through a one-hour read-only role that requires MFA.
- **Result: not eligible right now.** Nova Micro shows agreement, entitlement and region `AVAILABLE` but `authorizationStatus: NOT_AUTHORIZED`. Nova Lite, Nova Pro and Titan Embed v2 return the same. The APAC profile is `ACTIVE`.
- The evidence points to the account, not IAM; AWS does not document the reason.
- Nova stays off (`UnderstandEnabled=0`).

**Final decision (Kirtan, 13 Dec):** Wapas competes without Nova or Polly. The eligibility check is closed, nothing was invoked, and AWS has not stated the cause. Exact results: agreement, entitlement and region `AVAILABLE`, `authorizationStatus: NOT_AUTHORIZED` for Nova Micro, Lite, Pro and Titan Embed v2; APAC Nova Micro profile `ACTIVE`, routing to ap-south-1, ap-southeast-1, ap-southeast-2, ap-northeast-1, ap-northeast-2 and ap-northeast-3; the MFA-gated one-hour role worked as designed.

## Final release preparation · 13 December 2026 (branch `release/final-2026-12-13`)

Nothing was deployed. Candidate tag: `rc-2026-12-13-final`.

**Changes to the candidate (on top of `99c109e`)**
- Bedrock and Polly permissions exist only when their flags are 1; Transcribe and Nova Lite permissions removed. `validate_infra.py` enforces this.
- `AlwaysDeploy: true`, so the compression setting reaches the live stage. Without it SAM reuses the Round 1 API deployment and gzip stays off.
- The "let Amazon Nova read this" tick box is hidden unless `/health` reports the reader is on.
- `tests/critical_css.py` starts its own server. It needed one already running on 8765, so `verify:all` failed on a clean machine.
- `tests/live_features.py` no longer crashes when screenshots are saved outside the repo, which is how the deploy plan runs it.

**First verification**, on a clean export of `99c109e` plus those changes (the committed release was run again, see the next section):

| Check | Result |
|---|---|
| `npm run verify:all` | exit 0 |
| Node / bank reply (JS, Python) / Python engine / API | 228 / 17, 6 / 12 / 64, all pass |
| Browser journey, UI audit, critical CSS | 0 issues |
| Visual regression | 2,490 assertions, 0 issues |
| Workspace / recovery path / guide | 83 / 24 / 68 checks, 0 issues |
| Simplicity | 33/33 |
| Holdout | 27/28 tests: 26 of the 27 frozen cases plus the WH24 compatibility test. Publicly, say "26 of 27" |
| Signature contradiction | pass |
| Security red-team | 19/19 |
| `verify_live.py` on the local server | 63/64. The one failure checks the `/dev/` base path, which only exists behind API Gateway; the packaged Lambda returns it correctly |
| `live_features.py` on the local server | 16/16, after the crash fix (the fix was made after the main run, and only this script was rerun) |
| `cfn-lint`, `sam validate --lint`, `sam build` | pass |
| Packaged Lambda, called directly | `/`, `/health`, assets 200; source file 404; `understand` and `speak` false; both AI routes return the fallback |

**Demo rehearsal by script:** the ₹6,000 comparison works on the candidate and on the live Round 1 site, with no page errors. Differences are listed in `competition/01-demo-script.md`.

**Not verified:** the deployment policies against real AWS, the venue device and projector, and everything that needs people. Study: 0 participants.

**Finale package.** `competition/README.md` is the only index for the finale. Older finals documents are marked superseded.
- The demo script changed after a skeptical review. It used to end with the ₹6,000 claim being lost. It now shows the loss first, then the same case with the bank's receipt, ending on the complaint that asks for the ₹6,000. Checked in a browser on the candidate and, read-only, on the live Round 1 site.
- The sample case moves with the calendar, so on 17 December it shows 14 and 15 December. The script says times, not dates.

**Compression, what is and is not proven.** AWS requires a new API deployment after compression is enabled on an existing API ([docs](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-enable-compression.html)), which `AlwaysDeploy` forces; `validate_infra.py` fails without it. The packaged Lambda returns text bodies unencoded, which is what the gateway compresses. The header on the real gateway can only be checked after a deployment; that check is in `AWS_DEPLOY_PLAN.md` section 7.

## Release verification · commit `a030659` · 13 December 2026

Run on a clean `git archive` of the commit. Later commits in the release change only `finals/`, so `wapas/` in the tag is identical.

| Check | Result |
|---|---|
| `npm run verify:all` | exit 0 |
| Rule, bank-reply (JS, Python), Python engine and API tests | 228, 17, 6, 12, 64. All 327 pass |
| Workspace, recovery path and guide journeys | 83, 24, 68 checks, 0 issues |
| Visual regression, UI audit, browser journey, critical CSS | 0 issues (2,490 visual assertions) |
| Holdout | 26 of 27 cases, plus the compatibility test. Only WH24 fails, as documented |
| Signature contradiction; security red-team | pass; 19/19 |
| `live_features.py` on the local server | 16/16 |
| `verify_live.py` on the local server | 63/64. Only `stage_base_href` fails, which needs API Gateway's `/dev/` path |
| `sam build` and the packaged Lambda called directly | pass; AI routes return the fallback |
| `gitleaks` over all history and the new files | nothing found |

**Demo ending.** Save, refresh, **Resume my case**: the case is read back from the server with `GET /cases/…`. Checked on the release and on a local copy of the Round 1 build, not yet on the live site.

## Release audit and candidate `rc-2026-12-14` · 14 December 2026

**Why a new candidate.** Kirtan asked for an audit of `rc-2026-12-13-final` at 320, 360, 390, 768, 1280 and 1440 pixels, in English and Hindi, with screenshots and axe-core 4.10.2 (WCAG A and AA rules). No horizontal overflow and no page errors. Three defects were reproduced and fixed in commit `6212bb3`:

| Defect | Fix |
|---|---|
| The Hindi complaint listed its deadlines in English | The letter now uses the Hindi labels the rest of the app already had. New check in `workspace_journey.py` |
| Secondary text on the green landing sections was 4.22:1 and the active menu number 1.53:1. AA needs 4.5:1 | Darker text |
| The evidence table could not be scrolled by keyboard on a phone width | The table area can take focus and has a name |

After the fix, axe reported no violations on the landing, evidence and complaint screens at all six widths in both languages. This covers automated rules only. It is not a full accessibility audit, and no one using a screen reader has tested it.

**Verification**, on a clean `git archive` of `6212bb3`:

| Check | Result |
|---|---|
| `npm run verify:all` | exit 0 |
| Rule, bank-reply and API tests | 327 of 327 |
| Workspace, recovery path, guide journeys | 84, 24, 68 checks, 0 issues |
| Visual regression, UI audit, browser journey, critical CSS | 0 issues (2,490 visual assertions) |
| Holdout | 26 of 27 plus the compatibility test. Only WH24 fails, as documented |
| Signature contradiction; security red-team | pass; 19/19 |
| `live_features.py`, `verify_live.py` on the local server | 16/16; 63/64. Only `stage_base_href` fails, which needs API Gateway's `/dev/` path |
| `sam build` and the packaged Lambda called directly | pass; AI routes return the fallback |

**Deployment policies.** Reviewed line by line and with a policy linter. The execution role lacked permission to expand the SAM template, and the deployer could not read the dashboard, alarm topic, table settings or plan balance needed for verification. Both fixed. Still never used on AWS. Nothing was deployed and no IAM object was created.

## Release selection · 15 December 2026

**Selected: `rc-2026-12-14`.** It is `rc-2026-12-13-final` plus three reproduced fixes. English output is unchanged; nothing else in `wapas/` differs.

Re-run on a clean `git archive` of `13e9da0`: `verify:all` exit 0 (228 rule tests, 17 bank-reply tests, Python engine and API tests, browser, UI, 2,490 visual assertions, journeys 84/24/68, critical CSS, eval); holdout 27 of 28 with only WH24 failing as documented; `security_redteam.py` 19/19; `signature_contradiction.py` OK. `gitleaks` over the release commits: nothing found.

**Two tabs, corrected.** `workspace.js` `persist()` sends the whole case (`toStored`) on every save, and the server's PATCH merges top-level fields. A local test (one case, two tabs editing different fields) kept only the later tab's edit. The 29 November live result (16 of 16) covered single-field API writes. Claims in `competition/03`, `04`, `05` and `07` now say this. No code change.

## 15 December 2026 · W.A.P.A.S. Network reconstruction (branch `reconstruct/network`)

Requested in the project thread: website + Android app + browser extension on one backend. Backup branch `backup/pre-network-2026-12-15` = main `b760202`. Existing recovery app stays the default home; the command centre is a new page (`/network.html`). New `/v1` API in `backend/network.py` (contract `packages/contracts/NETWORK_API.md`), extension in `apps/extension`, Android in `apps/android`. Status and test counts: `docs/network/STATUS.md`. Not deployed, not merged. Note: this conflicts with the 15 Dec freeze in `HANDOFF.md`; merging needs Kirtan's decision.

## 16 December 2026 · W.A.P.A.S. Network deployed to AWS

Approved by Kirtan (relayed in the session) at each step: the deploy, the reviewed change set, then the clean-up and fix redeploy. Stack `wapas`, ap-south-1, stage `dev`, same URL; `IncludeCloudFront=false`, `UnderstandEnabled=0`, `SpeakEnabled=0`, `AlarmEmail` empty (alarms without email). Credentials: the account's root access key, set with `aws configure` on the release Mac; the least-privilege roles in `AWS_DEPLOY_PLAN.md` section 2 do not exist in the account, and the stack has never had a service role. **Delete that root access key after the finale.**

**Before.** Live code hash matched the 11 Dec record (`PLPm9V9…`), so production was unchanged since Round 1. Rollback saved outside the repo (live template, parameters, code zip, checksum OK).

**Gate on clean exports.** `git archive` of `wapas` and `packages` (the Network test reads `packages/contracts/network.json`). `8f28034` and `dadfebc`: `verify:all` exit 0 (229 engine, 64 API, 39 Network backend, 2,490 visual assertions, journeys 0 issues); holdout 27/28 (WH24 only); signature contradiction OK; red-team 19/19.

**Change set `network-20261216-1219`.** Adds NetworkTable, NetworkEvidenceBucket, 4 alarms, dashboard, new API deployment; function code, environment and role (Bedrock/Transcribe removed; Network table and `network/*` objects added); compression and throttle. CasesTable, EvidenceBucket and SchedulerRole changed in metadata only (no SAM CLI on this Mac, so `aws cloudformation package` drops SAM's `SamResourceId`). No replacements; the only removal was the old API deployment.

**Found in live verification.**
- Test scripts: `wait_for_function` evaluates strings, which the stage's CSP (no `unsafe-eval`) blocks; replaced by a `page.evaluate` poll. This Mac's python.org Python needs `SSL_CERT_FILE=/etc/ssl/cert.pem` for HTTPS.
- Real bug: a late privacy reload overwrote unsaved choices, so Save stored the defaults while showing "saved". Fixed in `web/network.js`; the journey now reproduces it (fails without the fix). Deployed as code-only change set `privacy-fix-20261216-1235`.
- Two failed journey runs left two test accounts whose reports put the reserved demo domain `sbi-kyc-update.example` in the live feed as suspicious. Removed with the app's own `delete_account` (approved); the feed now sends `remove` for it and a fresh device gets an empty feed. Network table holds no accounts.

**After.** `verify_live.py` 68/68, `live_features.py` 16/16, `network_journey.py` 16/16, health shows AI off, gzip on, live `guide.js`/`network.js` hashes equal the build, function role has no Bedrock, Polly or Transcribe. Log retention 14 days.

**Clients.** Android: `assembleDebug -Pwapas.apiBaseUrl=<live base>` connects ("Connected · engine 1.0.0") and live lookups work on the emulator. Extension: `WAPAS_DEFAULT_API=<live base> npm run build` sets the default server; live lookups work. Default builds still use the local server.

**Rollback.** Code: `aws lambda update-function-code` with the saved zip. Full template rollback would delete NetworkTable; do not use it unless the Network is withdrawn.

## 16 December 2026 (afternoon) · App downloads, one look, edit conflicts fixed

Approved by Kirtan and Ishan (relayed in the session). Two code-only change sets on stack `wapas`: `app-downloads-20261216-1307` (commit `ba8fe59`) and `look-and-backoff-20261216-1320` (`02a5fd3`). Rollback code zips saved outside the repo before each.

- **Downloads.** GitHub release `apps-2026-12-16` (not marked latest): `WAPAS-android-0.6.0.apk` (release build, live server default, HTTPS-only), `wapas-extension-0.2.0.zip` (live server default), `SHA256SUMS.txt`. The Network page has a "Get the apps" card (sign-in view and dashboard); the home page top bar links to it (`network.html#apps`). The APK (43 MB) is over the Lambda response limit, hence GitHub. English and Hindi.
- **One look.** `network.css` now uses the recovery site's print-desk palette and type and no longer switches to a navy/purple dark theme. Signed out, account-only tabs say so and point to Check.
- **Edit conflicts.** On AWS, 16 simultaneous PATCHes to one case got 3 to 5 409s (nothing lost) because retries were immediate. Retries now back off with full jitter (15 ms doubling to 200 ms, 8 tries). Live API went from 67/68 to 68/68 on three consecutive runs.

**Gate on `02a5fd3` (clean export).** `verify:all` exit 0 (229 engine, 65 API, 39 Network, 2,490 visual assertions, journeys 0 issues), Network journey 16/16, holdout 27/28 (WH24 only), signature contradiction OK, red-team 19/19.

**Live after deploy.** `verify_live.py` 68/68 ×3, `live_features.py` 16/16, `network_journey.py` 16/16, `demo_flow.py --base` 26/26 with all test accounts and cases deleted; served `network.*` and `app.js` hashes equal the build. Network table holds no accounts.

**Third change set `encounter-deletion-20261216-1332` (`fd7b8ee`).** Found by scanning the table after the live demo flow: an encounter row (`IND#… / ENC#<account>`) outlived account deletion, and a later escalation then wrote alerts under the deleted account. Encounters now carry an account-side pointer (`ENCREF#`) that `delete_account` follows, and escalation alerts skip accounts without `META`. Gate on `fd7b8ee`: `verify:all` exit 0, `test_network` 40/40 (the new test fails without the fix), journey 16/16, holdout 27/28 (WH24), red-team 19/19, demo flow 26/26. After deploy: the 4 orphan rows from earlier test runs (all on the reserved demo domain, no live accounts) were deleted; live API 68/68 ×2, features 16/16, journey 16/16, demo flow 26/26, and the table then held 0 orphan rows and 0 accounts.


## 16 December 2026 · Demo Day handoff and Android saved list

- Rehearsed the deployed stack over HTTP. `demo_flow.py --base` passed 26/26 and confirmed deletion of 4/4 rehearsal accounts and 1/1 recovery case. The same local flow passed 26/26. The live public lookup returned zero current reporters for the reserved demo domain after the run. A signed-out browser check on the Network page rated the synthetic KYC message High, showed rule-based reasons and masked the link query. The homepage and both download links loaded.
- The local stage-seed rehearsal showed `suspicious` at two reports for the reserved domain. Removing those two accounts returned the domain to `no_known_reports`. The demo guide now seeds before the stage slot, uses the phone report for the third account, and includes cleanup for both Network and recovery data, an offline fallback and judge answers. Stage seeding and cleanup are tied to the actual demo slot.
- Android now clears the saved warning list and cursor after unlink or token revocation. Relinking starts a full sync. An older app's unlinked snapshot is ignored, and an in-flight response cannot restore the list after unlink. The screen explains the change in English and Hindi. Android core passed 50/50 against a real local server and `assembleRelease` succeeded. The build uses a local test signing key. The published demo APK remains the stage build.
- The first live API verification aborted when a supplied upload-fixture path was missing. Two synthetic recovery cases from that attempt remained. Their tokens were held only in the stopped process. The verifier now reads the fixture before making requests and retries deletion of any cases the verification flow did not remove. A local injected request failure confirmed cleanup of both synthetic cases. The retry against AWS passed 68/68 including both case deletions. The earlier two cases still need authorized cleanup or expiration under the configured 30-day case TTL.
- Clean baseline export `e79c946` passed 229 engine, 12 Python parity, 65 API, 40 Network and 23 bank-reply tests, infrastructure checks and typecheck. Holdout was 27/28, with only WH24 failing as documented. Signature contradiction passed. Defensive API subset passed 11/11 from the fix export. Extension unit tests passed 26/26 and manifest validation passed.
- The full browser gate, live browser suites and extension e2e stopped at Chromium launch in this macOS session. The emulator exited before boot and no physical phone was connected. There is no timed phone-to-extension UI rehearsal result for this session.
- Post-finale, Kirtan needs to approve the scoped deployer and alarm changes. Review the CloudFormation policy and Network addendum against the current stack before using it. Confirm the replacement deployer's access before removing the root access key. Set the alarm destination through the approved change set and have the recipient confirm the subscription. Store submissions still need the authorized Play signing setup, a physical-device smoke test and the Chrome Web Store publisher account.

## 16 December 2026 · Follow-up live site and extension verification

- The live API passed 68/68 again. The live cross-product rehearsal passed 26/26, with 4/4 accounts and 1/1 recovery case removed. The public recovery browser UI recalculated after switching rule periods, opened the sample recovery workspace, classified and recorded the sample bank reply, extracted the amount and reference from synthetic evidence, and switched the workspace to Hindi. Both published downloads matched their release checksums.
- Ran the exact published extension service-worker bundle against the AWS API with a test harness supplying Chrome's storage, messaging and rule APIs. Pairing, feed sync, reporting, high-risk assessment, banner decisions and redirect-rule construction, warning alerts and deduplication, pause and resume, tab-scoped override cleanup, and recovery with two evidence items worked. Explicit unlink reproduced a defect. The linked account disappeared, but the cached redirect rule remained active. This was not a test of Chrome's rendering or enforcement.
- Fixed the extension candidate to clear saved warnings and redirect rules at unlink, including when a feed sync is already running. An unpaired or rejected session no longer retains shared warnings. Added an assertion to the browser e2e suite that refills the cache before unlinking and checks the feed and rules afterward. Candidate typecheck, 26/26 unit tests, manifest check and packaging passed. The candidate worker passed all seven live smoke steps, including unlink. All 3/3 synthetic test accounts were removed on both runs and public lookup returned to zero reporters. The candidate is on the draft PR. Published Chrome release bytes are unchanged.

## 16 December 2026 · Light homepage redesign and interactive product demo

- Rebuilt the main hero around Android, Chrome and web recovery previews. The first two tabs run only the labelled sample inputs through the existing Wapas rules API, and the third opens the real synthetic recovery workspace. The page links directly to the released clients and to device pairing. The homepage preserves the emergency controls, existing recovery entry points, evidence receipt, calculator and bank-call tools. Opening or editing the sample no longer creates or replaces the recovery draft.
- Matched the Network dashboard, extension popup and Android home to the light website. The extension foregrounds current-site protection, and Android surfaces its sample check, lookup and emergency entry ahead of account setup. Both client candidates target the existing AWS endpoint. Android was signed using the same sideload certificate as the published APK.
- Manual browser checks covered Android High, Chrome Potential risk, sample-case entry, keyboard tab navigation, English and Hindi output, 320px/360px/390px bounds, the emergency phone link and all three download/pairing destinations. Local API demo flow passed 26/26. The automated browser gate remains blocked by Chromium launch on this machine. Android passed 50/50 and assembled the release APK. The extension passed 26/26, typecheck and manifest validation. Its packaged worker passed the live AWS smoke with an in-flight sync during unlink and removed 3/3 synthetic accounts. Chrome rendering and physical Android still need device tests.
- The AWS stack was `UPDATE_COMPLETE` on read-only inspection. Downloaded and checksum-verified the current Lambda zip as the rollback point. The redesign and rebuilt client packages are candidates. Merge, AWS packaging and verified publication are pending Kirtan's approvals.
- Independent Sol review identified two regressions. Restored desktop workspace access to Privacy and restored translated Marathi and Kannada category, intro and demo link in the homepage previews. Verified all three in the browser. Clean-export non-browser verification and typecheck passed, with the documented WH24 as the only strict holdout failure (27/28); signature contradiction check passed.
- Reworked the signed-out Network page around an account-free quick check, with a labelled synthetic sample and direct paths to lookup, pairing and the homepage demo. The browser now shows `/network` while preserving query parameters and fragments from existing `network.html` bookmarks. The redesigned homepage and Network were opened at `http://localhost:8765/` and `http://localhost:8765/network`. The mobile result fits without horizontal scrolling. Local demo API flow passed 26/26, Network 40/40 and recovery API 65/65. The clean and legacy addresses also returned the expected document and base path in simulated AWS stage requests.

## 16 December 2026 (evening) · Finale polish across web, Network, extension and Android

Branch `feat/finale-polish`, built on `codex/wapas-demo-day` (PR 24) without changing its commits.

- **Homepage.** New hero with a looping product preview. The interactive demo is now four guided steps (Android SMS check, Network reports, Chrome warning page, web dashboard). It runs the real `/v1/analyze/message` and `/v1/analyze/url` rule checks and never calls the report endpoint; the Network step is a local simulation and is labelled as such. Autoplay, keyboard tabs, reduced motion, English and Hindi.
- **Start recovery.** The first step lists the three reports to make (1930, bank, cybercrime.gov.in) with in-memory ticks and a progress ring. `./#recover` opens it from any page, including the Network header and footer, which used to reload the homepage.
- **Recovery screens.** `web/flow.css` loads after `rest.css` and never styles `#screen-act`. It covers the header, an animated progress rail, step headings, cards, choice tiles, the upload area, the workspace and a staggered entrance on each screen. The header matches the content width, as `visual_regression` requires.
- **Network page.** Same primary navigation as the homepage. Large headings, rounded cards, an animated tab indicator, a risk-score meter (`data-meter`, so `data-level` stays unique to the badge) and one card per warning sign. Header targets stay at 48px.
- **Emergency card.** New layout, same words. Still static, script-free and bilingual.
- **Chrome extension.** CSS only (`static/ui.css`): an alarm stripe, a pulsing warning badge, a dark address bar, reason cards, pill buttons and a live protection dot.
- **Android.** The home receipt hero became an ink status card with a pulsing shield and three stat tiles. Buttons are pills, cards rounder, and the bottom bar uses ink and lime. Existing strings only.
- **Fixes to PR 24 behaviour.**
  - Drafts are now skipped only for the one-click demo cases, so a case typed with sample values survives a refresh again.
  - The bank-call test returns from the Privacy screen through a link that is still in the top nav.
  - The homepage has a visible one-click demo link.

Verification on an isolated `git archive` export of `6f848f0` (wapas + packages):
- `verify:all` exits 0: engine 229/0, Python engine 12, Network 40, bank reply 17+6, API 65, browser 0 issues, UI audit 0 issues, visual 2,470/0, workspace 84, path 24, critical CSS 0 issues, simplicity 33/33, guide 68, bank-call passed.
- Holdout 27/28 (WH24 only). Signature contradiction OK. Network journey 16/16. Security red-team 19/19 against a dev server from the same tree.
- Extension: 26 unit tests, manifest check (en and hi), typecheck, and 14/14 end-to-end steps against a local backend.
- Android: unit tests pass; debug and release APKs build. Home and Check were checked on the `cp34` emulator, where the rule check returned a real result.

Not done: nothing is deployed or published. The release APK falls back to the debug signing key because no release keystore is configured, as before.

## 16 December 2026 (evening) · Finale polish deployed to AWS

Deployed `feat/finale-polish` (PR 25, not merged) on the user's instruction. Stack `wapas`, ap-south-1, stage `dev`, parameters unchanged (`UsePreviousValue`). A rollback zip was saved and checksum-verified before each step, and both change sets changed only the function code and the API deployment, with no replacements.

- **Change set `finale-polish-20261216-1803` (`c041c95`).** Live API 73/73, features 16/16 and demo flow 26/26. The live Network journey failed at step 1: after a quick check the address became `/dev/#check`. Codex's `a96c3a0` adds `<base href="/dev/">` to the Network page, so every bare `#hash` link and `pushState("#…")` resolved to the stage root. The tabs, Get the apps, the skip link and the incident buttons all opened the homepage. Local runs serve no base tag, so no test caught it before AWS.
- **Fixes.**
  - `6f5da06`: `pushState` keeps the page path.
  - `4ac053d`: a delegated click handler sets the hash on the Network page for in-page links, leaving earlier handlers in charge.
  - Both were reproduced and verified locally by injecting a base tag.
- **Gate on `4ac053d`** (clean export): `verify:all` 0, holdout 27/28 (WH24), signature OK, Network journey 16/16, red-team 19/19.
- **Change set `finale-links-20261216-1815` (`4ac053d`).**
  - The served JS, CSS and emergency card match the build. The HTML differs only by the injected base tag.
  - Live: API 73/73, features 16/16, Network journey 16/16, demo flow 26/26 (4/4 accounts and 1/1 case deleted).
  - Navigation: 19/19 at 1440 and 390 wide.
  - Product demo autoplay in English and Hindi: two analyze calls, no page errors.

**Not done:** the GitHub release `apps-2026-12-16` still serves the earlier APK and extension builds.

## 16 December 2026 (night) · Pages rebuilt and the extension redesigned (branch `feat/finale-pages`, not pushed)

- **Web (`da3d5b0`).**
  - How it works is now a five-step interactive story.
  - Get the apps is one shared section on the homepage and the Network page.
  - The Network page has an animated explainer of how reports become warnings.
  - Everything is in English and Hindi. The Network journey passes 16/16.
- **Extension 0.3.0.**
  - New look: an animated shield popup with tabs, a full-screen warning page and a settings page.
  - Link X-ray: an offline hover check that catches text/destination mismatches and shows the real site.
  - Check a message: a popup tab that calls `POST /v1/analyze/message`.
  - Right-click "Check with W.A.P.A.S.": adds the `contextMenus` permission.
  - Golden-hour timer: a toolbar badge plus the 1930, bank, cybercrime.gov.in and evidence steps.
  - Counters kept on the device only.
  - An English/Hindi switch that works without restarting Chrome.
  - New ink-and-lime icons.
- **Extension checks.**
  - Unit tests 29/29; manifest OK (5 permissions, 109 keys in en and hi); typecheck clean.
  - End-to-end 20/20 against a local backend, 6 of them new.
  - The production build was checked against the live stage.
- **Gate fix (`dda8e77`).** The browser journey caught that the How it works rebuild had dropped the established "How to build your case" wording. It is back as a caption, in English and Hindi.
- **Gate on `dda8e77`** (clean `git archive` export of wapas + packages):
  - `verify:all` exits 0: browser 0 issues, UI audit 0, visual 2,470/0, workspace 84, path 24, critical CSS 0, simplicity 33/33, guide 68, bank-call passed.
  - Holdout 27/28 (WH24 only). Signature check OK. Network journey 16/16. Security red-team 19/19 against a local dev server.
- **Judge brief:** `finals/competition/14-what-makes-wapas-different.md` covers the X-factor, scalability (with a calculated ceiling, not a load test, and the feed hot spot named) and mobility. Every claim points to code.
- **Not done.**
  - Not deployed. The GitHub release still serves extension 0.2.0, and the website's Get the apps card still says v0.2.0 · 37 KB.

## 16 December 2026 (late) · PR 28, deploy, release, Lambda quota

- **PR:** https://github.com/ThatKJ/Wapas/pull/28 (`feat/finale-pages`, with `main` merged in; one README conflict kept both sides).
- **Extension install:** people opened the ZIP without extracting it. The download card and release notes now say to extract first (Windows and Mac), with a copy button for `chrome://extensions`. The extension opens a welcome tab on first install (en/hi). Checked by extracting the release ZIP and loading it in Chrome.
- **Release `apps-2026-12-16`:** `wapas-extension-0.3.0.zip` (102,650 bytes, SHA-256 `2168d81e…`) built from `08e6001`; 0.2.0 kept for old links.
- **AWS deploy** of `08e6001` from a clean export. Rollback package saved and its checksum verified. The change set only modified the function, API and stage and swapped the API deployment; nothing was replaced. Live files match the repo.
- **Live checks:** Network journey 16/16. `verify_live.py` 75/76, then 76/76 on a re-run.
  - The failure was 6 HTTP 500s out of 16 simultaneous edits to one case. CloudWatch showed exactly 6 Lambda throttles, and no edit was lost.
  - Cause: the account's Lambda concurrency limit is 10.
- **Quota request:** Lambda concurrent executions, 10 → 1,000 (`L-B99A9384`, ap-south-1). AWS status: CASE_OPENED, pending. Check with `aws lambda get-account-settings`.


## 17 December 2026 (early) · Android 0.6.1 and redeploy (PR 30)

- **Android 0.6.1** (versionCode 7), built from `main`.
  - Lookup shows report categories by name in English and Hindi. In Hindi it no longer shows the server's English explanation.
  - On the emulator against live: installed over 0.6.0 and kept the account. The lookup text was checked in both languages.
- **Release:** `WAPAS-android-0.6.1.apk` (43,039,666 bytes, SHA-256 `38dec9a8…`) added; 0.6.0 kept.
- **AWS redeploy of `245948b`** from a clean export. Rollback package saved and verified. The change set only modified the function, API and stage.
  - Live files match the repo; the only HTML difference is the `/dev/` base tag.
  - The download card links to 0.6.1, and PR 29's hero badge is gone.
  - Live API 76/76, Network journey 16/16.
- **Lambda quota request** (10 → 1,000): status CASE_OPENED, current limit 10.
