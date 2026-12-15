# Wapas handoff

Short resume file. History is in `DEVELOPMENT_LOG.md`. No secrets, account IDs or sign-in details here; this repository is public.

**Updated:** 15 December 2026, 15:45 IST

## Decisions in force (Kirtan, 13 and 14 Dec)
- Wapas competes **without Nova or Polly**. Both flags stay 0, CloudFront stays off.
- **The organizers have allowed redeployment** (Kirtan, 14 Dec). Keep their written reply privately.
- Deployment preparation is authorized. Two approvals stay separate: the IAM changes, then the **actual** change set.
- No major features. Freeze 15 Dec, finale 17 Dec.

## State
- **Selected release:** tag `rc-2026-12-14` (`13e9da0`), app tree identical to `6212bb3`. Re-verified on 15 Dec on a clean `git archive`: `verify:all` exit 0, 228+17 JS, Python and API tests pass, journeys 84/24/68 with 0 issues, 2,490 visual assertions, holdout 27/28 (only WH24), security 19/19, signature contradiction OK. Not deployed.
- **Git:** branch `release/2026-12-14` holds the tag plus documentation fixes, including the corrected two-tab claim (`4120674`). Publishing the branch, PR, merge and tag is authorized by Kirtan (15 Dec brief).
- **Two tabs:** the app sends the whole case on each save. With one case open in two tabs, the last save wins even for different fields (reproduced locally on 15 Dec). The server never drops a save in a race. No code change before the finale.
- **Deployment:** no AWS role exists yet, no change set, live package not saved. The CLI login for `wapas-op` had expired on 15 Dec.
- **Production:** Round 1 build, untouched.
- **Human study:** 0 participants (results CSV has only its header on 15 Dec).
- **Temporary Nova test access:** removal approved, not done. Bundled into the IAM approval request of 15 Dec.

## Waiting on people
1. Kirtan: approve the IAM changes (request sent 15 Dec, scope in `AWS_DEPLOY_PLAN.md` section 2 and the private approval file), create them in the console, then run `aws login --profile wapas-op`. **Next step after that:** sections 4 and 5, save the live package and create the change set.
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
