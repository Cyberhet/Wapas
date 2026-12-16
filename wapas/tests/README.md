# Wapas verification

Use [the web setup](../README.md#develop-and-test) to install the dependencies. Run the web and engine commands from `wapas/`.

| What you want to check | Command |
| --- | --- |
| TypeScript recovery engine, Python parity and Network API tests | `npm test` |
| Recovery API | `npm run test:api` |
| Bank reply review | `npm run test:bank-reply` |
| Web recovery in Chromium | `npm run test:browser` |
| Network quick check, account creation, pairing, settings and incidents in Chromium | `python3 tests/network_journey.py` |
| Responsive UI, navigation and visual checks | `npm run test:ui` and `npm run test:visual` |
| SAM template structure | `npm run validate:infra` |
| Full local web, API and engine verification | `npm run verify:all` |

The browser suites need Python Playwright and its Chromium build. The Network journey starts a fresh local server by default. For the cross-device API workflow, run `python3 tests/integration/demo_flow.py` from the **repository root**. That script starts its own backend and reports the pairing, analysis, feed, case handoff and evidence checks together. [Demo guide](../../docs/demo-guide.md#verify-the-cross-device-workflow)

Browser evidence is written under `wapas/artifacts/`. Use the [v2 release status](../../docs/network/STATUS.md) for dated checks on the hosted deployment.
