# Wapas handoff

Short resume file. History is in `DEVELOPMENT_LOG.md`. No secrets, account IDs or sign-in details here; this repository is public.

**Updated:** 14 December 2026

## Decisions in force (Kirtan, 13 and 14 Dec)
- Wapas competes **without Nova or Polly**. Both flags stay 0, CloudFront stays off.
- **The organizers have allowed redeployment** (Kirtan, 14 Dec). Keep their written reply privately.
- Deployment preparation is authorized. Two approvals stay separate: the IAM changes, then the **actual** change set.
- No major features. Freeze 15 Dec, finale 17 Dec.

## State
- **Release candidate:** tag `rc-2026-12-14`, application commit `6212bb3`, fully verified, **not deployed**. It is `rc-2026-12-13-final` (`261228d`) with three small fixes found in the 14 December audit. See the end of `DEVELOPMENT_LOG.md`.
- **Deployment:** package builds and answers locally. No AWS role exists yet, no change set exists, and the live package is not saved yet.
- **Presentation:** `wapas-presentation-v2.pdf` on the GitHub release. The first `wapas-presentation.pdf` is superseded.
- **Production:** Round 1 build, untouched.
- **All earlier tags** are unchanged.
- **Human study:** 0 participants. Use `study-v2` unchanged.
- **Temporary Nova test access:** removal is approved and not yet done. Do it in the same administrator console sign-in as the deployment roles. Nothing in the app, the stack or the deploy plan uses it.

## Waiting on people
1. Kirtan: approve and sign in for the IAM changes in `AWS_DEPLOY_PLAN.md` section 2. **Next step after that:** sections 4 and 5, save the live package and create the change set.
2. Organizers: are slides, a second laptop and a recording allowed? Redeployment permission does not cover these.
3. Team: confirm roles (`competition/11-team.md`, briefs in `competition/13-team-briefs.md`), five timed rehearsals, 8 to 12 study sessions. Dates are in `competition/12-day-checklist.md`.

## Do not
Execute a change set or change IAM without Kirtan's explicit approval, change billing, use the Paid plan, Organizations, Identity Center, access keys or root credentials in a terminal, enable CloudFront, edit `workspace_holdout.json` or `wapas/submission/`, or move an existing tag.

## Launch commands (Kirtan's Mac)
Demo (`rc-2026-12-13-final`), then open http://127.0.0.1:8765/:
```sh
cd ~/Hackathons/wapas-demo/wapas && python3 scripts/dev_server.py 8765
```
Study, then open http://127.0.0.1:8790/?preview=off (version A) or http://127.0.0.1:8790/?preview=path (version B):
```sh
cd ~/Hackathons/wapas-study/wapas && python3 scripts/dev_server.py 8790
```
Both opened correctly on 13 December. Stop either with Ctrl+C. For another computer, see `competition/10-offline-contingency.md` and `competition/08-study-protocol.md`.
