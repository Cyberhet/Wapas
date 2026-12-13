# Wapas handoff

Short resume file. History is in `DEVELOPMENT_LOG.md`. No secrets, account IDs or sign-in details here; this repository is public.

**Updated:** 13 December 2026

## Decisions in force (Kirtan, 13 Dec)
- Wapas competes **without Nova or Polly**. Both flags stay 0, CloudFront stays off.
- **No deployment** until the organizers give permission in writing **and** Kirtan approves the actual change set.
- No major features. Freeze 15 Dec, finale 17 Dec.

## State
- **Final application release:** tag `rc-2026-12-13-final` (`261228d`), verified and published, **not deployed**. Verification is at the end of `DEVELOPMENT_LOG.md`. Development is finished.
- **Documents:** `main` is newer than the tag for `finals/` only. Use `competition/` from `main`. It has the corrected ₹6,000 wording and the day-by-day plan.
- **Presentation:** `wapas-presentation-v2.pdf` on the GitHub release. The first `wapas-presentation.pdf` is superseded.
- **Production:** Round 1 build, untouched.
- **All earlier tags** are unchanged.
- **Human study:** 0 participants. Use `study-v2` unchanged.
- **Temporary Nova test access:** removal is approved and not yet done. It needs Kirtan signed in to the AWS console as administrator. Nothing in the app, the stack or the deploy plan uses it.

## Waiting on people
1. Organizers: may we redeploy? Are slides, a second laptop and a recording allowed? Ask in the Techfest portal.
2. Team: confirm roles (`competition/11-team.md`), five timed rehearsals, 8 to 12 study sessions. Dates are in `competition/12-day-checklist.md`.
3. Kirtan, only if the organizers say yes: create the deployment roles in `AWS_DEPLOY_PLAN.md` section 2, then review the change set. The policies have never been tested against AWS.

## Do not
Deploy, change IAM or billing, use the Paid plan, Organizations, Identity Center, access keys or root credentials in a terminal, enable CloudFront, edit `workspace_holdout.json` or `wapas/submission/`, or move an existing tag.

## Launch commands (Kirtan's Mac)
Final demo, then open http://127.0.0.1:8765/:
```sh
cd ~/Hackathons/wapas-demo/wapas && python3 scripts/dev_server.py 8765
```
Study, then open http://127.0.0.1:8790/?preview=off (version A) or http://127.0.0.1:8790/?preview=path (version B):
```sh
cd ~/Hackathons/wapas-study/wapas && python3 scripts/dev_server.py 8790
```
Both opened correctly on 13 December. Stop either with Ctrl+C. For another computer, see `competition/10-offline-contingency.md` and `competition/08-study-protocol.md`.
