# AWS release readiness · final proposal · 12 December 2026

> **Superseded for execution by `finals/AWS_DEPLOY_PLAN.md`.** That file has the exact commands, the alarm topic, least-privilege policies and the corrected rollback. Publishing a Lambda version is not a rollback, because the API targets `$LATEST`. The optional AI and Identity Center steps below are dropped: Nova and Polly stay off, and Identity Center would upgrade the Free plan.

Nothing here has been applied. No deployment, resource, IAM, budget or plan change is authorised. Organizer approval for a post-submission redeploy is still unresolved; ask the organizers before step 3.

Evidence base: the Sprint 02 read-only inspection in `DEVELOPMENT_LOG.md` (11 Dec) and an unauthenticated `GET /dev/health` on 12 Dec returning `{"ok": true, "engine": "1.0.0", "packs": "2026-11-28.1"}`. No AWS API call was made with the root credentials for this proposal. Production still serves the Round 1 build.

## 1. Split: required core vs optional AI

| Layer | Services | Needed for the demo | Status |
|---|---|---|---|
| Core (deterministic engine, cases, evidence) | API Gateway, Lambda `wapas-dev`, DynamoDB, private S3, CloudWatch Logs | Yes | Operational (Round 1 code) |
| Reminders | EventBridge Scheduler, SES | Optional | Deployed; SES sender state unverified |
| Optional AI: statement gap-filling | Bedrock Nova Micro/Lite via APAC profile | No | `NOT_AUTHORIZED` at account level. Keep `UnderstandEnabled=0` |
| Optional AI: read-aloud | Polly `SynthesizeSpeech` | No | Role lacks permission. Keep `SpeakEnabled=0`; browser voice fallback exists |
| CDN | CloudFront | No | Blocked by account verification. Keep `IncludeCloudFront=false` |

The recovery engine never depends on the AI layer. Do not claim Bedrock or Polly works until an authorised end-to-end call succeeds and is recorded.

## 2. Least-privilege identities

Deployer (replaces root for all future work): IAM Identity Center user with MFA and a short session. Permissions limited to `cloudformation:*` on `stack/wapas/*` and the SAM managed stack, `s3:PutObject/GetObject` on the SAM artifact bucket, `lambda:UpdateFunctionCode/UpdateFunctionConfiguration/GetFunction` on `wapas-dev`, `apigateway:GET/POST/PATCH` on the `wapas-dev` API, and `iam:PassRole` restricted to the two stack roles with `iam:PassedToService` = `lambda.amazonaws.com` / `scheduler.amazonaws.com`. Reads only for logs, metrics and budgets. No `iam:*User*`, no billing writes. After creating it, stop using root keys and delete root access keys.

Runtime role (`WapasFunction`), tightening `infra/template.yaml:106-131`:
- Replace `DynamoDBCrudPolicy` with `dynamodb:GetItem/PutItem/UpdateItem/DeleteItem` on the table ARN (the backend calls only these: `backend/app.py:88,132,284,544`).
- Replace `S3CrudPolicy` with `s3:PutObject/GetObject/DeleteObject` on `EvidenceBucket/*` (presigned post, read, delete: `backend/app.py:233`, `backend/extract.py:65,91`). This drops bucket ACL and lifecycle writes the app never uses.
- Keep the Bedrock statement scoped to the two Nova profiles and models, and `polly:SynthesizeSpeech` (Polly has no resource-level scoping for synthesis). Both stay inert while their flags are `0`.
- Keep Scheduler, Transcribe and PassRole statements as they are (already name-scoped).
## 3. Final release proposal (each step needs your approval; nothing is applied)

Prepared in `wapas/infra/template.yaml` (checked by `scripts/validate_infra.py`, not deployed):

- **Compression:** `MinimumCompressionSize: 1024` on `WapasApi`.
- **Alarms:** four CloudWatch alarms over 5 minutes. They fire on any Lambda error, any Lambda throttle, any API 5XX, and 50 or more API 4XX. The stage throttle returns 429, so a 4XX surge is the abuse signal. This uses four of the free tier's ten alarms. They notify through a stack-owned topic when `AlarmEmail` is given at deploy time. The budget topic's policy cannot accept CloudWatch.

The rest of the template is unchanged: Lambda `wapas-dev`, DynamoDB, the private S3 evidence bucket, the dashboard, Scheduler and SES. Keep `IncludeCloudFront=false`, `UnderstandEnabled=0` and `SpeakEnabled=0`.

Steps, in order:

1. **Budget notifications** (console, no stack change): subscribe one operator email to the existing USD 5 budget SNS topic, which has zero subscribers. Alarms use their own topic (`AlarmEmail`, step 4).
2. **Log retention** (one CLI call, outside the stack): set `/aws/lambda/wapas-dev` to 14 days. It is not in the template because the log group already exists, and declaring it would make the stack update fail.
3. **Least-privilege deployer:** create it as in section 2 and stop using root. The runtime-role tightening in section 2 is an IAM change and needs its own yes; the release works without it.
4. **Redeploy:** the approved `main` commit goes into the same stack with the runbook (`wapas/docs/RELEASE_RUNBOOK.md` steps 0–4). Parameters: `IncludeCloudFront=false UnderstandEnabled=0 SpeakEnabled=0 AlarmEmail=<operator email>`. Before deploying, download the live code package; that is the fast rollback. The Round 1 build stays tagged `round1-production`.
5. **Optional AI eligibility** (only if time allows): request Nova Micro access in ap-south-1 and grant Polly. Then run one synthetic call each and record the response ID before turning a flag on. Until then the app uses rules and the browser voice.

**Compression evidence.** Measured locally on 12 Dec with `finals/perf/measure_first_load.py`. Profile: Chromium at 360×740, 400 ms round trip, 400 kbit/s each way, CPU slowed 4×, empty cache, median of 3. Compression was simulated with `WAPAS_GZIP=1 python3 scripts/dev_server.py`. These are local simulation results, not production measurements.

| | Today (uncompressed) | With compression |
|---|---|---|
| Bytes transferred | 1,097 KB | 275 KB |
| First paint | 22.9 s | 4.0 s |
| Page loaded | 23.5 s | 7.1 s |
| Guide open and ready to type | 24.6 s | 7.3 s |

Nothing paints, Call 1930 included, until the stylesheet arrives. That is why first paint tracks the stylesheet.

**Cost.** Core traffic costs pennies against USD 179.95 of credits on the active Free plan, which runs until 18 Mar 2027. The four alarms are inside the free tier. No plan change is needed, and none may be made.

## 4. Post-deployment verification and rollback

Verify, in this order:
1. Run `python3 scripts/verify_live.py --base https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev` (runbook step 4).
2. `curl -sI -H 'accept-encoding: gzip' <base>/styles.css` shows `content-encoding: gzip`.
3. Rerun `measure_first_load.py` against the stage URL and record the result next to the table above.
4. In a browser, check the signature case: with the earlier bank-report time the ₹6,000 debit is post-report, and with the later time it is not.
5. In the console, the alarms show `OK` or `INSUFFICIENT_DATA` and the dashboard has traffic.

Rollback:
- **Code:** run `aws lambda update-function-code` with the package saved before the deploy, which replaces `$LATEST`, the version that receives traffic. Or follow the runbook section "Rollback", which redeploys the previous commit into the same stack without deleting data.
- **Configuration:** redeploy without `MinimumCompressionSize`.
- **Alarms:** deleting the alarms is harmless.
