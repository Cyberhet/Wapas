#!/usr/bin/env python3
"""Corroborate the demo phishing link from two separate demo accounts.

CONTROLLED DEMONSTRATION DATA. A single report is never shared to other devices
(see NETWORK_API.md, feed thresholds). For the live demo the phone files the first
report; this script plays "two other people on the network" so the link crosses the
sharing threshold and reaches the extension's feed. Every report it files says
CONTROLLED DEMONSTRATION DATA in its note, and it only uses the reserved
`.example` test domain from packages/contracts/network.json.

Usage: python3 tests/integration/demo_seed.py http://127.0.0.1:8765
       python3 tests/integration/demo_seed.py <base> --remove   (after the demo)

The two demo accounts' tokens are kept in ~/.wapas-demo-seed.json (outside the repo) so that
--remove can delete exactly those accounts; deleting them withdraws their reports, and the demo
link leaves the shared feed. Run --remove after every demo against a deployed stack.
"""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEMO = json.loads((ROOT / "packages/contracts/network.json").read_text())["demo"]


def call(base: str, method: str, path: str, body: dict | None = None, token: str | None = None) -> dict:
    req = urllib.request.Request(base.rstrip("/") + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
        req.add_header("Idempotency-Key", str(uuid.uuid4()))
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read() or b"{}")


SEED_FILE = Path.home() / ".wapas-demo-seed.json"


def main() -> int:
    args = sys.argv[1:]
    if len(args) not in (1, 2) or (len(args) == 2 and args[1] != "--remove"):
        print("\n".join(l.strip() for l in __doc__.splitlines() if l.strip().startswith("Usage") or "--remove   (" in l))
        return 2
    base = args[0].rstrip("/")
    saved = json.loads(SEED_FILE.read_text()) if SEED_FILE.exists() else {}
    if len(args) == 2:
        tokens = saved.get(base, [])
        for token in tokens:
            try:
                call(base, "DELETE", "/v1/account", token=token)
            except urllib.error.HTTPError as err:
                if err.code != 401:  # 401: already gone
                    raise
        saved.pop(base, None)
        SEED_FILE.write_text(json.dumps(saved))
        look = call(base, "GET", "/v1/indicators/lookup?type=domain&value=" + DEMO["phish_domain"])
        print(f"removed {len(tokens)} demo accounts; {DEMO['phish_domain']}: {look['status']}")
        return 0
    assert DEMO["phish_domain"].endswith(".example"), "demo data must use a reserved test domain"
    for i in (1, 2):
        acct = call(base, "POST", "/v1/accounts", {"device": {"platform": "web", "label": f"DEMO other user {i}"}})
        saved.setdefault(base, []).append(acct["device_token"])
        SEED_FILE.write_text(json.dumps(saved))
        SEED_FILE.chmod(0o600)
        call(base, "POST", "/v1/reports", {
            "indicator": {"type": "url", "value": DEMO["phish_url"]}, "category": "phishing",
            "source_platform": "web", "note": "CONTROLLED DEMONSTRATION DATA"}, token=acct["device_token"])
    look = call(base, "GET", "/v1/indicators/lookup?type=domain&value=" + DEMO["phish_domain"])
    print(f"{DEMO['phish_domain']}: {look['status']} ({look['independent_reporters']} separate accounts)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
