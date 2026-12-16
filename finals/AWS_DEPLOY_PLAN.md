# Wapas AWS deploy plan · revised 14 December 2026

> **Executed 16 December 2026** with the W.A.P.A.S. Network added, using the account's root access key rather than the section 2 roles (which do not exist in the account). What ran and what was verified: `DEVELOPMENT_LOG.md`, 16 December.

**The organizers have allowed redeployment** (reported by Kirtan, 14 December). Two approvals from Kirtan are still needed, each on its own: the access changes in section 2, then the real change set in section 5. Freeze is 15 December. If it is not deployed and verified by then, we present the Round 1 build that is live today (section 9).

| Item | Value |
|---|---|
| Stack / region / stage | `wapas` / `ap-south-1` / `dev` |
| Live URL (does not change) | `https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/` |
| Live today | `6757d53`, tag `round1-production` |
| Candidate | `rc-2026-12-14`. Its `wapas/` folder is commit `6212bb3`, which passed the full test run |
| Earlier candidates, kept unchanged | `rc-2026-12-13-final` (`261228d`), `rc-2026-12-13`, `rc-2026-12-12` |
| Optional AI | Off. `UnderstandEnabled=0`, `SpeakEnabled=0`, and the function role gets no Bedrock, Polly or Transcribe permission |
| CloudFront | Off. `IncludeCloudFront=false` |

## 1. What the deploy changes

Compared offline by transforming the live and candidate templates with `samtranslator` and the parameters in section 5. `cfn-lint`, `sam validate --lint` and `validate_infra.py` pass.

| Resource | Change |
|---|---|
| `WapasFunction` | New code. New environment variables; AI flags `0` |
| `WapasFunctionRole` | **IAM change, a reduction only:** the live Bedrock and Transcribe permissions are removed. Nothing is added |
| `WapasApi`, `WapasApiStage` | Compression from 1 KB, throttle 20 requests/s with burst 40, metrics |
| `WapasApiDeployment…` | One added, the old one removed. **Expected:** this is how API Gateway publishes the compression setting |
| `OpsDashboard`, 4 alarms, `AlarmTopic`, `AlarmTopicPolicy` | Added |
| `CasesTable`, `EvidenceBucket`, `SchedulerRole` | **Unchanged** |

Stop if the real change set shows anything else, any `Replacement: True`, or a `Remove` other than the old `WapasApiDeployment…`.

**Three defects found and fixed while preparing this plan:**
- Compression would have been configured but never served. API Gateway needs a new deployment for it to take effect ([AWS docs](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-enable-compression.html)), and SAM would have reused the Round 1 one because the routes are identical. The template now sets `AlwaysDeploy: true`.
- The execution-role policy could not read the uploaded code package, so the deploy would have failed and rolled back.
- The execution role could not expand the SAM template. CloudFormation does that as the execution role, [not only as the caller](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/control-access-with-iam.html), so the change set would have been refused. Fixed on 14 December.

## 2. Identities (prepared, not created)

No Identity Center, because it needs AWS Organizations, which would upgrade the Free plan. The existing non-root sign-in is reused, then a one-hour role that requires MFA. No access keys. Root is used only by Kirtan in the console to create these.

| Object | Files in `finals/aws/` | Purpose |
|---|---|---|
| Role `wapas-deployer` (max session 1 h) | `deployer-role-trust.json`, `deployer-policy.json` | Change sets on stack `wapas` only and only through `wapas-cfn-exec`; save and restore the Lambda package |
| Role `wapas-cfn-exec` | `cfn-exec-role-trust.json`, `cfn-exec-role-policy.json` | Used only by CloudFormation; touches only this stack's function, API, role policy, alarms, dashboard and topic |
| Inline policy `assume-wapas-deployer` on `wapas-nova-operator` | `operator-deploy-policy.json` | Lets the existing user assume `wapas-deployer`. It replaces `assume-nova-role` in the cleanup |

Replace `ACCOUNT_ID` and `SAM_ARTIFACT_BUCKET` in the console only; never commit the real values. To find the bucket, open CloudFormation, stack `wapas`, Template, Original, and read the bucket in `CodeUri`.

**Limits to know before approving.**
- These policies have not been tested against AWS. The change-set step is the first real test, and it changes nothing live.
- `wapas-cfn-exec` may rewrite the function role's inline policy, because the deploy needs that. So whoever can deploy can indirectly widen what the function may do. Delete both roles after the finale.
- Once used, CloudFormation keeps `wapas-cfn-exec` attached to the stack, so delete it only after the last stack operation.

## 3. Before the window (Kirtan, in the console)

1. Billing: the plan still says **Free**, and note the credits.
2. Create the objects in section 2.
3. Choose the alarm email. It is typed at deploy time and never committed.

## 4. Prepare and save the rollback

Use one terminal for sections 4 to 8. Every AWS command names the profile and region, so it cannot use any other sign-in on the computer.

```sh
aws login --profile wapas-op --region ap-south-1
aws configure set role_arn "arn:aws:iam::<ACCOUNT_ID>:role/wapas-deployer" --profile wapas-deploy
aws configure set source_profile wapas-op --profile wapas-deploy
aws configure set role_session_name wapas-release --profile wapas-deploy
aws configure set region ap-south-1 --profile wapas-deploy
```

```sh
aw() { aws "$@" --profile wapas-deploy --region ap-south-1; }
RC=rc-2026-12-14
REL="$HOME/wapas-release-$(date +%H%M)"; mkdir -p "$REL/rollback"; cd ~/Hackathons/AWS-IITB
aw sts get-caller-identity --query Arn --output text   # must contain assumed-role/wapas-deployer
aw cloudformation describe-stacks --stack-name wapas --query 'Stacks[0].StackStatus' --output text   # UPDATE_COMPLETE
```

Save and checksum what is live:

```sh
aw cloudformation get-template --stack-name wapas --template-stage Original --query TemplateBody --output text > "$REL/rollback/live-template.yaml"
aw cloudformation describe-stacks --stack-name wapas --query 'Stacks[0].Parameters' > "$REL/rollback/live-parameters.json"
aw lambda get-function-configuration --function-name wapas-dev --query CodeSha256 --output text > "$REL/rollback/live.sha256.b64"
curl -sS -o "$REL/rollback/live.zip" "$(aw lambda get-function --function-name wapas-dev --query Code.Location --output text)"
openssl dgst -sha256 -binary "$REL/rollback/live.zip" | base64 | diff - "$REL/rollback/live.sha256.b64" && echo "PACKAGE OK"
```

Do not continue without `PACKAGE OK`. On 11 December the live hash was `PLPm9V9c0cN0aVSfZYZTGLf5/yy1Qtdi3dfxOTPKT4o=`. A different value means someone changed production: stop. Check that `live-template.yaml` starts with `AWSTemplateFormatVersion` and its `CodeUri` names an S3 object.

## 5. Build and create the change set (changes nothing live)

```sh
git archive "$RC" wapas | tar x -C "$REL" && cd "$REL/wapas"
npm ci && npm run verify:all     # skip only if this exact tag already passed; the log has the result
npm run build:engine && npm run stage:public && npm run validate:infra
~/Library/Python/3.14/bin/sam build --template infra/template.yaml --build-dir "$REL/build"
test -f "$REL/build/WapasFunction/public/index.html" && echo "WEB APP IN PACKAGE"
aw cloudformation package --template-file "$REL/build/template.yaml" --s3-bucket <SAM_ARTIFACT_BUCKET> --s3-prefix wapas --output-template-file "$REL/packaged.yaml"
```

Do not continue without `WEB APP IN PACKAGE`. The staged web files are not in git, so a build without `stage:public` would publish an API with no site.

```sh
aw cloudformation create-change-set --stack-name wapas --change-set-name "$RC" --change-set-type UPDATE \
  --template-body "file://$REL/packaged.yaml" --capabilities CAPABILITY_IAM \
  --role-arn "arn:aws:iam::<ACCOUNT_ID>:role/wapas-cfn-exec" \
  --parameters ParameterKey=Stage,ParameterValue=dev ParameterKey=SesSender,UsePreviousValue=true \
    ParameterKey=IncludeCloudFront,ParameterValue=false ParameterKey=UnderstandEnabled,ParameterValue=0 \
    ParameterKey=SpeakEnabled,ParameterValue=0 "ParameterKey=AlarmEmail,ParameterValue=<operator email>"
aw cloudformation wait change-set-create-complete --stack-name wapas --change-set-name "$RC"
aw cloudformation describe-change-set --stack-name wapas --change-set-name "$RC" \
  --query 'Changes[].ResourceChange.[Action,LogicalResourceId,Replacement]' --output table
```

Compare with section 1. **Kirtan gives the final yes here, on the real change set.** To walk away: `aw cloudformation delete-change-set --stack-name wapas --change-set-name "$RC"`.

## 6. Deploy

```sh
aw cloudformation execute-change-set --stack-name wapas --change-set-name "$RC"
aw cloudformation wait stack-update-complete --stack-name wapas && echo DEPLOYED
aw logs put-retention-policy --log-group-name /aws/lambda/wapas-dev --retention-in-days 14
```

If an update step fails, CloudFormation restores the previous state by itself. See why with `aw cloudformation describe-stack-events --stack-name wapas --max-items 20`.

## 7. Verify production

```sh
BASE=https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev
curl -s $BASE/health                                              # "understand": false, "speak": false
curl -s $BASE/guide.js | shasum -a 256; shasum -a 256 web/guide.js   # same hash
curl -s -o /dev/null -D - -H 'accept-encoding: gzip' $BASE/styles.css | grep -i content-encoding   # gzip
python3 scripts/verify_live.py --base $BASE --report "$REL/live_aws_report.json"
python3 tests/live_features.py --base $BASE --report "$REL/live_features_report.json" --shots "$REL/shots"
python3 ~/Hackathons/AWS-IITB/finals/perf/measure_first_load.py $BASE/ 3
aw iam get-role-policy --role-name "$(aw cloudformation describe-stack-resources --stack-name wapas --logical-resource-id WapasFunctionRole --query 'StackResources[0].PhysicalResourceId' --output text)" --policy-name WapasFunctionRolePolicy2 --query 'PolicyDocument.Statement[].Action'   # no bedrock, polly or transcribe
```

The two live scripts create synthetic cases in production and are safe to rerun.

Then by hand:
1. Run the stage demo once on a phone over mobile data, in English and Hindi. ₹6,000 must appear with the earlier report time and disappear with the later one.
2. Save a case, reopen it, open the helper link, then delete the case. The deleted case must not reopen.
3. Click the link in the AWS subscription email, then test delivery: `aw cloudwatch set-alarm-state --alarm-name wapas-dev-lambda-errors --state-value ALARM --state-reason "delivery test"`. The email must arrive.

**Roll back if** the site, save and reopen, or the ₹6,000 comparison fails and the cause is not obvious within 10 minutes.

## 8. Roll back

The API calls the unqualified function, which is `$LATEST`. Publishing a Lambda version changes nothing for visitors. Both rollbacks below change what visitors get, and neither touches the table or the bucket.

**A. Code only, about a minute.** Use this first:

```sh
aw lambda update-function-code --function-name wapas-dev --zip-file "fileb://$REL/rollback/live.zip" --query CodeSha256
aw lambda wait function-updated --function-name wapas-dev
curl -s $BASE/guide.js | shasum -a 256     # Round 1: a68fa04d21fc5b52e4f6561196c1444dbdf39a5bd1b92a50ebde0d6b8e387700
```

**B. Whole stack,** if the API or permissions are the problem. Same change-set flow, with the saved template:

```sh
aw cloudformation create-change-set --stack-name wapas --change-set-name rollback-round1 --change-set-type UPDATE \
  --template-body "file://$REL/rollback/live-template.yaml" --capabilities CAPABILITY_IAM \
  --role-arn "arn:aws:iam::<ACCOUNT_ID>:role/wapas-cfn-exec" \
  --parameters ParameterKey=Stage,UsePreviousValue=true ParameterKey=SesSender,UsePreviousValue=true ParameterKey=IncludeCloudFront,ParameterValue=false
```

Review it, execute it, then run **A** as well, because CloudFormation does not notice code changed outside it. Never delete the stack, table or bucket.

## 9. If it is not deployed by the freeze

Nothing is deployed. The live Round 1 build already shows the ₹6,000 comparison, case save and the helper view. Demo from it, and describe anything newer as "built and tested, not deployed". The candidate runs on the laptop as a labelled local build (`finals/competition/10-offline-contingency.md`).

## 10. Cost

Expected: cents at most, covered by credits. Four alarms, one dashboard and the alarm emails are inside the always-free allowances recorded on 11 December. No Bedrock, Polly or Transcribe call is possible. No plan upgrade is needed, and none may be made.
