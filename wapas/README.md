# Wapas web and API

This directory serves the v2 homepage, web recovery workspace, and Network dashboard. It also contains the API used by the Android app and Chrome extension. [Product overview](../README.md)

## Run the web and Network apps

From this directory, use Python 3.11 or newer:

```sh
python3 scripts/stage_public.py
python3 scripts/dev_server.py 8765
```

| Local route | What to try |
| --- | --- |
| [`/`](http://127.0.0.1:8765/) | Run the four-step homepage tour or start a recovery case. |
| [`/#recover`](http://127.0.0.1:8765/#recover) | Find official reporting options and begin the recovery flow. |
| [`/network`](http://127.0.0.1:8765/network) | Check a message, look up reports, and pair your devices. |
| [`/health`](http://127.0.0.1:8765/health) | Check that the API is running. |

The dev server uses the same application handler as Lambda and defaults to in-memory storage on loopback. Start it again to clear local cases, accounts, and reports. Re-run staging after frontend changes. The public asset list controls which files the server serves. [Public assets](backend/public_assets.py)

## What goes into a recovery case

Start with an English, Hindi, or common Hinglish description or fill in the form. Confirm or correct any suggested facts before they are used. Screenshot OCR runs in the browser. The engine applies the rule pack for each transaction date and can compare both sides of a disputed fact. The workspace uses the result to show next actions, missing evidence, deadlines, and a draft complaint. [Guided recovery](docs/GUIDED_RECOVERY.md) · [Engine contract](docs/ENGINE_CONTRACT.md)

## Develop and test

From this directory, use Node.js 24 and Python:

```sh
npm ci
npm run typecheck
npm test
npm run build:engine
npm run stage:public
```

For browser tests:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright requests pyyaml boto3
python -m playwright install chromium
npm run test:browser
python3 tests/network_journey.py
```

Run the cross-device API demo from the repository root with `python3 tests/integration/demo_flow.py`. [Test index](tests/README.md) · [Network backend](../docs/network/BACKEND.md) · [Current release status](../docs/network/STATUS.md)

The earlier competition evidence is in the [submission archive](submission/README.md).
