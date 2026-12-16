# Wapas — final competition submission kit

> **Archive.** This is the earlier recovery-only submission. See the [v2 product README](../../README.md) for the current Android, Chrome, web, and Network experience.

Project: **Wapas**  
Team: **CaffeineComplete**  
Competition: **Campus to Cloud Hackathon — AWS × Techfest, IIT Bombay**  
Authorised submitter: **Kirtan**  
Live URL: <https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/>

At this checkpoint the deployment ran `6757d535e39544243c43b3e3aecafc22f44a478a`; this documentation/evidence checkpoint changes no application functionality.

## Documents

| # | Deliverable | File |
|---|---|---|
| 1 | Archived repository README | [`08_REPOSITORY_README.md`](final-package/08_REPOSITORY_README.md) |
| 2 | Clean repository structure and reproducible setup | [`11_REPOSITORY_STRUCTURE_AND_SETUP.md`](11_REPOSITORY_STRUCTURE_AND_SETUP.md) (also in README) |
| 3 | Final idea brief | [`01_IDEA_BRIEF.md`](01_IDEA_BRIEF.md) |
| 4 | Bharat Impact | [`02_BHARAT_IMPACT.md`](02_BHARAT_IMPACT.md) |
| 5 | Technical innovation | [`03_TECHNICAL_INNOVATION.md`](03_TECHNICAL_INNOVATION.md) |
| 6 | AWS build summary | [`04_AWS_BUILD_SUMMARY.md`](04_AWS_BUILD_SUMMARY.md) |
| 7 | Actual architecture diagram | [`05_ARCHITECTURE.md`](05_ARCHITECTURE.md) |
| 8 | Verified benchmarks and limitations | [`06_BENCHMARKS_AND_LIMITATIONS.md`](06_BENCHMARKS_AND_LIMITATIONS.md) |
| 9 | Three-minute demo script with exact scenes | [`07_THREE_MINUTE_DEMO_SCRIPT.md`](07_THREE_MINUTE_DEMO_SCRIPT.md) |
| 10 | Beginner-friendly explanation | [`08_BEGINNER_EXPLANATION.md`](08_BEGINNER_EXPLANATION.md) |
| 11 | 50 challenging judge Q&As | [`09_JUDGE_Q_AND_A.md`](09_JUDGE_Q_AND_A.md) |
| 12 | Final submission checklist | [`10_FINAL_SUBMISSION_CHECKLIST.md`](10_FINAL_SUBMISSION_CHECKLIST.md) |
| 13 | Rubric-to-evidence matrix | [`13_RUBRIC_TO_EVIDENCE.md`](13_RUBRIC_TO_EVIDENCE.md) |
| 14 | Shot-by-shot recording guide | [`14_RECORDING_GUIDE.md`](14_RECORDING_GUIDE.md) |
| 15 | Alternatives comparison | [`15_COMPARISON.md`](15_COMPARISON.md) |
| 16 | Repository submission instructions | [`16_REPOSITORY_SUBMISSION.md`](16_REPOSITORY_SUBMISSION.md) |
| 17 | Adversarial judge review | [`17_ADVERSARIAL_REVIEW.md`](17_ADVERSARIAL_REVIEW.md) |
| 18 | Final requirements and team handoff | [`18_FINAL_HANDOFF.md`](18_FINAL_HANDOFF.md) |

## Authoritative evidence used

- [`../artifacts/local_verification.txt`](../artifacts/local_verification.txt) — final local `verify:all` run after workspace, simplicity and motion work (local only; not deployed)
- [`../artifacts/deploy/2026-11-30-production-verification.json`](../artifacts/deploy/2026-11-30-production-verification.json) — deployed commit, stack status, latency and verification summary
- [`../artifacts/sanity/cache_free_sanity.json`](../artifacts/sanity/cache_free_sanity.json) — final cache-free production sanity, 25/25
- [`../artifacts/live_aws_report.json`](../artifacts/live_aws_report.json) — 56/56 live API/static/security and concurrency checks
- [`../artifacts/live_features_report.json`](../artifacts/live_features_report.json) — 16/16 live feature checks, OCR and typed intake
- [`../docs/AWS_READINESS.md`](../docs/AWS_READINESS.md) — live architecture, blockers, cost gates and deployment commands
- [`../docs/ENGINE_CONTRACT.md`](../docs/ENGINE_CONTRACT.md) — normative rule interpretation
- [`../eval/README.md`](../eval/README.md), [`../eval/benchmarks/A_B_C_D.md`](../eval/benchmarks/A_B_C_D.md), [`../eval/benchmarks/COMPONENT_ABLATION.md`](../eval/benchmarks/COMPONENT_ABLATION.md) — evaluation scope and limits
- [`../artifacts/aws_integration_attempts.json`](../artifacts/aws_integration_attempts.json) — CloudFront, Bedrock, Transcribe and SES evidence
- [`../docs/SUBMISSION.md`](../docs/SUBMISSION.md) — team and administrative gates

No statement in this kit should be read as a real-world accuracy claim, structured user-feedback result, pilot result, or executed AWS-model benchmark. The only human-feedback claim is the informal qualitative concept validation recorded in [`../docs/HUMAN_FEEDBACK.md`](../docs/HUMAN_FEEDBACK.md).
