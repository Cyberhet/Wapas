# Release runbook — final submission build

> **Superseded.** This describes the Round 1 release. For any new deployment use `finals/AWS_DEPLOY_PLAN.md`.

**Status: executed and verified 30 Nov 2026.** Commit `6757d535e39544243c43b3e3aecafc22f44a478a` is live. The existing `wapas` stack was updated in place; the URL, table, bucket and stored data were preserved. Live API verification passed 56/56 and live browser features passed 16/16.

| Item | Value |
|---|---|
| Stack / region / stage | `wapas` / `ap-south-1` / `dev` |
| Public URL (unchanged) | `https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/` |
| Currently live commit | `6757d535e39544243c43b3e3aecafc22f44a478a` |
| Release candidate | deployed and verified |
| Rollback target | `1725a71` (known-good live build) |
| Tooling on this Mac | AWS CLI 2.36.47; SAM CLI 1.174.1 at `~/Library/Python/3.14/bin/sam` |
| Blocker | none; AWS Free Tier/credit gate verified before deployment |

## Why this architecture (and nothing more)

| Service | Purpose | Why it fits a free consumer app |
|---|---|---|
| API Gateway (REST, stage `dev`) | One HTTPS URL for the app and the JSON API | No server to run; pay per request |
| Lambda (Python 3.12, one function) | Same router as local: static allowlist + case API + deterministic engine | Scales to zero; the engine also runs in the browser, so most work never reaches Lambda |
| DynamoDB (on-demand, TTL `expires_at`) | Saved cases, with compare-and-set writes for concurrent edits | No idle cost; 30-day TTL deletes cases automatically |
| S3 (private, SSE, 1-day lifecycle) | Optional uploaded evidence | Evidence auto-deletes after a day; public access blocked |
| IAM | Function role scoped to its own table, bucket and optional AI actions | Least privilege |
| CloudWatch | Lambda logs and errors | Default, no extra service |

Not used, stated honestly: Bedrock (invoke denied for this account), Transcribe (subscription required), CloudFront (account verification required), SES (no verified sender). Each has a working fallback: manual entry with on-device OCR, typed Hindi intake, the API Gateway URL, and `.ics` reminders.

## Exact commands (run only after approval)

```sh
cd /Users/kirtan/.paradev/worktrees/AWS-IITB/accurate-intelligence-90f6f708/wapas
export PATH="$HOME/Library/Python/3.14/bin:$PATH" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 SAM_CLI_TELEMETRY=0

# 0. Owner signs in, then confirm account and current stack state (read-only)
aws login
aws sts get-caller-identity --query Account --output text
aws cloudformation describe-stacks --stack-name wapas --query 'Stacks[0].[StackStatus,LastUpdatedTime]' --output text

# 1. Local preflight on the exact release commit (must be clean and green)
git status --short | grep -v '^?? .playwright-mcp'      # expect nothing
npm run verify:all

# 2. Build and package (uploads the artifact to the existing SAM bucket only)
TMP="$(mktemp -d /tmp/wapas-release.XXXXXX)"
sam build --template infra/template.yaml --build-dir "$TMP/build"
sam package --template-file "$TMP/build/template.yaml" --output-template-file "$TMP/packaged.yaml" \
  --s3-bucket <SAM_ARTIFACT_BUCKET> --region ap-south-1

# 3. Deploy in place, same parameters
sam deploy --template-file "$TMP/packaged.yaml" --stack-name wapas --capabilities CAPABILITY_IAM \
  --parameter-overrides Stage=dev SesSender=no-reply@wapas.invalid IncludeCloudFront=false \
  --region ap-south-1 --no-fail-on-empty-changeset

# 4. Production smoke (every allowlisted asset, auth, helper, deletion, guide, real concurrent writes)
python3 scripts/verify_live.py --base https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev \
  --report artifacts/live_aws_report.json
python3 tests/live_features.py --base https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/
```

Expected: `verify_live.py` reports every check passing, including `guided_recovery_deployed` and `concurrent_patches_no_lost_update`. Locally against the dev server it reports 55/56; the one miss, `stage_base_href`, only exists behind API Gateway.

## Manual production checks (record results in `artifacts/deploy/`)

1. Phone browser: "I lost 10k yesterday bro help me." → "Do this now: Report to 1930" before any question; finish the guide; Hindi toggle.
2. "See a conflict change the plan" → the report-time conflict shows "₹6,000" versus "no …"; resolve it; the history shows "no longer applies".
3. Save the case, reopen it in a new tab, delete it, and confirm a 404.
4. Helper link: read-only helper cannot edit; revoke; the old link fails.
5. Upload a synthetic screenshot and run on-device OCR; confirm the extracted fields are only proposals.

## Rollback (no data deletion)

If any smoke check fails on auth, isolation, data safety, or the stage URL:
```sh
git worktree add /tmp/wapas-rollback 1725a71   # separate checkout; current tree untouched
cd /tmp/wapas-rollback/wapas && npm run build:engine && npm run stage:public
# repeat steps 2–3 from this directory, then step 4
```
Never delete or replace the stack, table or bucket.

## Cost and abuse controls already in the stack

- On-demand DynamoDB and per-request Lambda/API Gateway: no idle cost at hackathon traffic.
- AI caps in the template (`AI_DAILY_CAP=20`, `AI_PER_CASE_CAP=3`), enforced with atomic DynamoDB counters, apply even though AI is currently denied.
- 3 MB body cap in Lambda and locally; uploads limited to 2 MB and image/audio MIME types.
- Case TTL of 30 days; evidence lifecycle of 1 day.
- The account's 10-execution concurrency limit is left unreserved, so no reserved concurrency is set.
- The Free Plan and sufficient credits were verified before the completed deployment. This is a point-in-time gate, not a spending guarantee.
