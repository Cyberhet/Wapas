# 6 · AWS architecture

```
Browser ── HTTPS ──> API Gateway ──> Lambda (Python) ──> DynamoDB
rules, letters,       one address     serves the app,      saved cases,
screenshot reading    in Mumbai       checks requests      30-day expiry
                                          │
                                          └──> CloudWatch logs
```

Everything is in `ap-south-1` (Mumbai) and defined in one AWS SAM template, [`wapas/infra/template.yaml`](../../wapas/infra/template.yaml).

| Service | What it does | Status on 13 December |
|---|---|---|
| API Gateway | One HTTPS address for the app and its API | Live |
| Lambda | Serves the app, checks each request, runs a Python copy of the rules | Live |
| DynamoDB | Saved cases. Expire after 30 days; a save based on an old copy is refused | Live |
| CloudWatch logs | Errors and requests | Live |
| S3 | Private bucket, deletes after one day | Deployed and tested through the API. **The app's screens do not upload to it** |
| EventBridge Scheduler, SES | Email reminders | Permission exists. No email has ever been sent |
| Response compression, request limits, alarms, dashboard, SNS | Faster loading and warnings | **In the new release, not deployed** |
| CloudFront, Bedrock, Polly | Optional code paths | **Off.** The new release's function has no Bedrock, Polly or Transcribe permission |

## Why this shape

- **Rules run in the browser.** The comparison and the letter keep working if the network drops, and nothing is sent until the person saves.
- **The server has its own copy.** The TypeScript and Python versions are checked against the same cases.
- **Serverless.** Nothing runs between requests, which suits a Free Tier project. We have not load-tested it.
- **One table.** A case is one record read by its ID, so there is nothing to join.

Deploy and rollback: [`../AWS_DEPLOY_PLAN.md`](../AWS_DEPLOY_PLAN.md). Not executed.
