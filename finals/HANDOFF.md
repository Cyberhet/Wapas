# Wapas handoff

Short resume file. History is in `DEVELOPMENT_LOG.md`. No secrets, account IDs or sign-in details here; this repository is public.

**Updated:** 13 December 2026

## Decisions in force (Kirtan, 13 Dec)
- Wapas competes **without Nova or Polly**. Both flags stay 0, CloudFront stays off.
- **No deployment** until the organizers give permission in writing **and** Kirtan approves the actual change set.
- No major features. Freeze 15 Dec, finale 17 Dec.

## State
- **Release candidate:** tag `rc-2026-12-13-final`, on `main`. Verification is at the end of `DEVELOPMENT_LOG.md`.
- **Production:** Round 1 build, untouched.
- **Earlier tags** are unchanged: `round1-production`, `round1-docs`, `pre-main-default`, `rc-2026-12-12`, `rc-2026-12-13`, `study-v1`, `study-v2`.
- **Finale material:** `competition/README.md` is the only index. Everything older is marked superseded.
- **Human study:** 0 participants. Use `study-v2` unchanged.

## Waiting on people
1. Organizers: may we redeploy? Are slides, a second laptop and a recording allowed? Ask in the Techfest portal.
2. Team: confirm roles (`competition/11-team.md`), five timed rehearsals, 8 to 12 study sessions.
3. Kirtan, only if the organizers say yes: create the deployment roles in `AWS_DEPLOY_PLAN.md` section 2, then review the change set. The policies have never been tested against AWS.

## Do not
Deploy, change IAM or billing, use the Paid plan, Organizations, Identity Center, access keys or root credentials in a terminal, enable CloudFront, edit `workspace_holdout.json` or `wapas/submission/`, or move an existing tag.

## Next command
To run the release on a laptop, see `competition/10-offline-contingency.md`.
