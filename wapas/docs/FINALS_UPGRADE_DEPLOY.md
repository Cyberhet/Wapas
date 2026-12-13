# Finals upgrade: what changed and how to deploy it

> **History only.** Deploy with `finals/AWS_DEPLOY_PLAN.md`. Nova and Polly are off and are not part of the competition build.

Branch `finals-upgrade` on top of the verified submission (`e229332`). Everything is additive. The deterministic engine's decisions are unchanged, and the AI reader stays off until you switch it on.

## What changed

| Area | Change | Why it matters for the rubric |
|---|---|---|
| Guide reader (`engine/src/guide.ts`) | Reads more of what people really type: an amount before "kat gaye / debited / got debited", Hindi `कल`/`आज` (this was a bug: `\b` doesn't work with Devanagari), "15 Dec" with no year, "hacked", "maine nahi kiya", "invested 90000". New **hints** for the bank (SBI, HDFC…), how it happened ("OTP nahi diya", "shared OTP", "scanned a QR", "debited twice") and the number of debits ("do baar", "twice"). Hints only highlight a reply; they never answer for the person | De-risks the live "judge types anything" challenge. On a 16-input judge-style sweep, 9 inputs now read more than before |
| Optional AI reader (`backend/understand.py`, `POST /understand`) | Amazon Bedrock (**Amazon Nova Micro**, APAC inference profile) fills only the gaps the rules left. Output is validated against allowlists on the server and again in the browser (`guide.mergeProposals`). The browser never overrides a rule-read value, and the person confirms every value. Daily cap (DynamoDB atomic counter). Any failure falls back to the rules | Turns "AI does no visible work" into **"AI reads, rules decide"**: a visible AWS-native AI step that cannot invent a right |
| Voice in | 🎙 **Speak** button (Hindi `hi-IN` / English `en-IN`) using the browser's speech recognition. The text stays editable | Bharat Impact: people who can't type comfortably can just speak |
| Voice out (`backend/speak.py`, `POST /speak`) | 🔊 **Listen** reads "Do this now" aloud with **Amazon Polly** (Kajal neural, Hindi or Indian English; falls back to Aditi standard), behind a daily cap. With Polly off, the browser's own voice is used | Low-literacy accessibility, plus a second visible AWS AI service. Polly is on the AWS **Free plan** list; Transcribe and Textract are Paid-plan only, which is why voice *input* uses the browser |
| WhatsApp | **Send my plan on WhatsApp**: amount, next step and top dates, with no case token. Helper link: **Share (WhatsApp, SMS…)** uses the phone's share sheet, so the one-time link never goes into a web request's query string | India-native follow-through and the helper story |
| Infra (`infra/template.yaml`) | Bedrock model IDs moved to the APAC cross-Region inference profiles (`apac.amazon.nova-lite-v1:0`, `apac.amazon.nova-micro-v1:0`), with IAM to match. `polly:SynthesizeSpeech` added. New parameters `UnderstandEnabled` and `SpeakEnabled` (both default `0`) | **Likely cause of the earlier "Bedrock denied"**: the old IAM only allowed the bare `amazon.nova-lite-v1:0` model ARN in ap-south-1. Per the Bedrock Region table, Nova Micro, Lite and Pro are served in Mumbai **only** through the APAC geo cross-Region profile. Unverified until you run step 1 below. One more open question: the Free plan doc says "cross-region features" are not supported, but other Campus to Cloud teams report Nova Lite working from ap-south-1 |
| RBI 4(15A) coercion rule (`engine/src/index.ts`, `backend/engine.py`, guide) | New fact `customerAction` (`shared_credentials` / `coerced` / `voluntary`). For 2027 customer-fault cases the compensation pathway now carries a 4(15A) condition. A freely approved payment shows **no** compensation amount and says the bank classifies it (76K). New guide reply "I was threatened or forced (fake police, 'digital arrest')" with a reader hint. Frozen fixtures untouched; new suites in both languages | Correctness: the old engine promised 76T money to every customer-fault case. Innovation: only tool that models coercion under the 2027 rules |
| Privacy | Phone numbers, UPI IDs, emails, card/account numbers and IFSC codes are masked **before** the statement goes to Bedrock (`understand.redact`) | The APAC inference profile may process text outside Mumbai; identifiers never leave |
| Abuse | API Gateway stage throttle (20 req/s, burst 40) | One client can't burn the Bedrock/Polly daily caps or Lambda concurrency |
| Observability | `OpsDashboard` CloudWatch dashboard (API count/4xx/5xx/latency, Lambda errors/throttles/duration, DynamoDB rejected stale writes) and a `DashboardUrl` output | Something real to show for "Working AWS Build" |
| Timed user test | `#study` timer in the guide (local only) + `docs/USER_TEST_KIT.md` | Makes the Bharat Impact evidence cheap to collect |
| What waiting costs (`waitingCost`, `moneyBack` in `engine/src/workspace.ts`; card on the recovery home) | The same facts are assessed once per day for the next 10 days, moving only the report dates that are still missing. Consecutive days with the same outcome are grouped, each with its paragraph. With no alert time known, the 2017 clock is assumed to start when the money left (strictest) and the card says so | Innovation: turns "report within the window" into rupees and dates per case |
| Bank-reply rule check (`auditBankReply` in `engine/src/bank_reply.ts`, `audit` in `backend/bank_reply.py`) | Checks on time (76Q / 2017 para 10), reasons (76S), evidence for a customer-fault finding (76K / 2017 para 12), and the 76Q duty to explain compensation in eligible customer-liability cases. Under the 2017 rules today, the workspace also shows the 2027 checks as a labelled what-if. TS == Python parity on all bank-reply fixtures | The money moment: a fault finding that hides up to ₹25,000 of compensation |
| Compensation application (`buildDraft("compensation")`) | Annex II(1) structure in order, amount in figures and Indian-system words (`rupeesInWords`), UCIC and signature blanks, NCRP number filled, notes on 76T(2) funding, 76T(3) recalculation, 76T(4)–(5). English and Hindi. Offered only when the compensation pathway can still pay (no failed condition, not a freely approved payment); otherwise a 2027 what-if from the reply check | Ends the journey in RBI's prescribed form |
| Fix: early "bank is silent" | The silence check compared today with the customer's report-to-bank deadline as well as the bank's. It now uses only the bank's own deadline (76Q 45 days / 2017 para 10). BR02 and BR10 corrected with a dated note; BR14–BR17 added; the API test now checks both sides of the deadline | Stops premature Ombudsman advice |
| Design review (Kirtan, 8 Dec) | Restrained system appended to `web/styles.css`: no decorative gradients, radii 8/14/20 px, one pill (landing CTA), charcoal as the only brand accent, coral/red only for risk, flat surfaces, one status grammar (ok / gap / what-if box). Landing hero copy now leads with what waiting costs; the decorative example bento is replaced by a live calculator. Sticky-header offset (`scroll-margin-top`) on workspace and guide headings | Reads as a tool, not a template; the differentiator is the hero |
| Landing calculator (`renderCalc`, `calcResult` in `web/guide.js`) | Amount, when, how and a 2027-rules tab → `waitingCost` in the browser. Paragraph numbers appear only when "Which RBI rules?" is opened, so the landing stays in plain words | First thing judges see is the unique part |
| 1930 call sheet (`callSheetHtml`) | On the "Report to 1930" step: opening line, amount, day, bank, what happened (from confirmed answers or the person's own words), what to keep ready, ask for the acknowledgement number; read-aloud | The first call is where people freeze |
| Reply gaps in letters (`buildDraft` rejection/reasons) | The letter lists what the bank's reply left out with the rule for each, including the 76Q compensation amount | Audit → action in one click |
| Security | `_authorize` no longer throws a 500 when someone requests an internal counter record as a case. It now returns 401 | Hardening |

Tests: 188 engine tests (incl. 4(15A), guide, waiting-cost, compensation-form and reply-check suites), 6 bank-reply suites with TS == Python parity on 17 fixtures, 59 API tests, 4 new Python 4(15A) parity tests, 18 backend AI/voice tests in `backend/test_understand.py` (validation, prompt injection, fallback, daily caps, counter isolation, Polly voice fallback), and Python/TypeScript parity unchanged.

## Deploy (account owner, about 15 minutes)

```sh
cd wapas
export AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1
aws sts get-caller-identity

# 1. Does Bedrock answer in this account? (one tiny call, a fraction of a cent)
aws bedrock-runtime converse --model-id apac.amazon.nova-micro-v1:0 \
  --messages '[{"role":"user","content":[{"text":"Reply with OK"}]}]' \
  --inference-config '{"maxTokens":5}' --query 'output.message.content[0].text'
```

- **"OK"** → deploy with `UnderstandEnabled=1`.
- Polly check: `aws polly synthesize-speech --voice-id Kajal --engine neural --language-code hi-IN --output-format mp3 --text "1930 पर कॉल करें" /tmp/t.mp3`. If it works, add `SpeakEnabled=1`.
- **AccessDenied / not authorized for this account plan** → deploy with `UnderstandEnabled=0`. Everything else in this upgrade still works. Ask in the Techfest **Doubt** section whether a Paid-plan account (with credits) still counts as "Free Tier" for rule 6. Don't upgrade the plan without that answer.

```sh
# 2. Verify, build, deploy (same parameters as docs/RELEASE_RUNBOOK.md, plus UnderstandEnabled)
npm run verify:all
TMP="$(mktemp -d /tmp/wapas-release.XXXXXX)"
sam build --template infra/template.yaml --build-dir "$TMP/build"
sam package --template-file "$TMP/build/template.yaml" --output-template-file "$TMP/packaged.yaml" \
  --s3-bucket <SAM_ARTIFACT_BUCKET> --region ap-south-1
sam deploy --template-file "$TMP/packaged.yaml" --stack-name wapas --capabilities CAPABILITY_IAM \
  --parameter-overrides Stage=dev SesSender=no-reply@wapas.invalid IncludeCloudFront=false UnderstandEnabled=1 SpeakEnabled=1 \
  --region ap-south-1 --no-fail-on-empty-changeset

# 3. Smoke
BASE=https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev
curl -s $BASE/health                       # expect "understand": true, "speak": true
aws cloudformation describe-stacks --stack-name wapas --query "Stacks[0].Outputs[?OutputKey=='DashboardUrl'].OutputValue" --output text
curl -s -X POST $BASE/understand -H 'content-type: application/json' \
  -d '{"text":"barah hazaar le gaya, Punjab National Bank, maine code bata diya","asOf":"2026-12-17T10:00:00+05:30"}'
python3 scripts/verify_live.py --base $BASE --report artifacts/live_aws_report.json
python3 tests/live_features.py --base $BASE/
```

Expected `/understand` reply: `{"source":"bedrock", ..., "fields":{"amount_paise":1200000,"bank":"pnb","how":"shared_otp"}}`.

## Cost guard

Nova Micro costs a fraction of a paisa per statement at about 300 input and 60 output tokens. `UNDERSTAND_DAILY_CAP=300` bounds a bad day to a few rupees. The reader is only called when the rules left a gap.

Polly: `SPEAK_DAILY_CAP=300` statements of at most 400 characters is at most about 120k characters a day, which fits inside Polly's free monthly allowance on a quiet day.

## Rollback

Redeploy with `UnderstandEnabled=0 SpeakEnabled=0` to turn off the AWS AI steps instantly (no code change). A full rollback to `e229332` follows `docs/RELEASE_RUNBOOK.md`.
