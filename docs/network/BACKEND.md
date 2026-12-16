# W.A.P.A.S. Network backend (/v1)

Contract: `packages/contracts/NETWORK_API.md`. Code: `wapas/backend/network.py` (API, storage, reputation),
`wapas/backend/network_rules.py` (deterministic analysis, normalisation). The application router serves `/v1` on both the local preview and the live API Gateway and Lambda deployment. Recovery endpoints such as `/assess` and `/cases` use the same entry point. [Release status](STATUS.md)

## Storage
- Local preview and tests: in-process memory (lost on restart).
- AWS: `NETWORK_TABLE` (DynamoDB, single table `pk`/`sk`, on-demand, TTL attribute `ttl`) and
  `NETWORK_EVIDENCE_BUCKET` (S3, private, SSE-S3, 366-day backstop lifecycle; evidence keys under `network/`).
  Both are deployed on the Mumbai AWS stack and defined in the [SAM template](../../wapas/infra/template.yaml).
- Item layout: `ACC#<acc>` holds META, DEV#, RPT#, DUP#, IDEM#, INC#, EVD#, ALR#, and ENCREF#; `TOK#<sha256>` maps tokens;
  `PAIR#<code>`; `IND#<type>#<value>` holds report stubs (RPT#), links (LINK#), encounters (ENC#) and STATE;
  `FEED` holds distributable entries.
- Conditional writes (`attribute_not_exists`) make idempotency keys and pairing codes race-safe.

## Security and privacy
- Device tokens: 256-bit random, only SHA-256 stored; revocation deletes the mapping. Pair codes: 8 chars,
  10 minutes, deleted on first use.
- Every authenticated query is keyed by the token's account; other accounts' incidents/evidence/devices/reports
  return 404.
- `/v1` is exempt from the legacy cross-site (`Sec-Fetch-Site`) block because it uses bearer tokens only,
  never cookies, and the browser extension calls it cross-site. The JSON-only body rule still applies.
- Limits: body 64 KiB (evidence 2 MiB decoded, PNG/JPEG/WebP magic bytes checked), message text 5,000 chars,
  20 reports/account/hour, 20 accounts/IP/hour, 20 pair attempts/IP/10 min, 120 analyses/IP/min.
- Analysis endpoints store nothing. OTP-shaped digit runs (4–8 digits) are masked in excerpts.
- Account deletion removes its encounter records using the account-side `ENCREF#` pointers.
- Report notes are private. The feed only carries `suspicious` and above; a single report never
  reaches other users' caches.

## Reputation (deterministic)
Independent accounts in the last 90 days, latest report per account. corroboration = reporters − disputers
(`not_scam`). ≥3 → high_risk; 2 + rule-based high → high_risk; 2 → suspicious; 1 → unverified_report;
otherwise no_known_reports. `verified_malicious` only from `backend/rules/verified_indicators.json`, which
ships empty. A URL report also counts against its domain unless the domain is an official/shortener host.

## Known limitations (honest)
- Rate limits are per Lambda execution environment, not global. API Gateway stage throttling is the backstop.
- Anyone can create accounts, so "independent accounts" resists casual abuse but not a determined Sybil attack.
- Domain = host minus `www.` (no public-suffix list), so `a.example.com` and `b.example.com` are different domains.
- The feed reads the whole `FEED` partition each call. Fine for hackathon scale, not for millions of indicators.
- DynamoDB TTL deletion is asynchronous; the API filters expired evidence and deletes it lazily on read.
- The message rules are a port of `engine/src/scam_check.ts`; a parity test runs both on 12 samples.

## Tests
- `python3 backend/test_network.py` (in `npm test`): in-memory store, through `app.handle_event`.
- From `wapas/`, run `python3 backend/test_network_dynamo.py` to exercise DynamoDB and S3 with moto (`boto3` and `moto` required).
- From the repository root, run `python3 tests/integration/demo_flow.py` for the cross-device API workflow.
