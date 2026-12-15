# 7 · Performance and security evidence

Our own tests, run on a clean copy of the release. They show that the software follows its written rules. They do not show that people recover money.

## Tests

| Check | Result |
|---|---|
| Rule, bank-reply and API tests | 327 of 327 |
| Holdout cases, answers written from the rules | 26 of 27. WH24 expects an older saved-case format and is kept unedited; a separate test confirms one added field is the only difference |
| Security checks | 19 of 19 |
| Disputed-time example, `signature_contradiction.py` | Pass |
| Browser journeys, English and Hindi, phone and desktop | 0 issues |
| Live checks of the Round 1 site, 29 November | 56 of 56 |

The run for the exact release commit is recorded at the end of [`../DEVELOPMENT_LOG.md`](../DEVELOPMENT_LOG.md).

## Performance

| Measure | Result | Limit |
|---|---|---|
| Call 1930 visible on first load | 2.9 s, down from 22.9 s | **Simulated**: slow phone, 400 ms delay, 50 KB/s, compression on. New release only |
| Simultaneous single-field API writes to one case, live | 16 of 16 kept | 29 November, Round 1 site |
| Load or scale | Not tested | Give no number |

**Compression is not live yet.** The template sets it and forces the API deployment it needs, as [AWS requires](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-enable-compression.html), and `validate_infra.py` fails if either setting is removed. Only a real deployment can prove it. The first check after one is `content-encoding: gzip` on the live address.

## Security

| Risk | Control | Checked by |
|---|---|---|
| Someone guesses a case | Random token; only its hash is stored | API and security tests |
| Family helper changes the case | Link works once, expires, can be revoked, and the server refuses edits | Security tests. Enforced by the server in the new release |
| Malicious text in a message or file | Shown as text, never run | Injection and script tests |
| Oversized or wrong files | Refused | API tests |
| Two saves collide | The write based on an old copy is refused, then reapplied to the latest one, so no save is dropped. The app sends the whole case, so with two tabs open the last save wins, even for different fields | Live API check; two-tab test on the local server, 15 Dec |
| Secrets in the repository | None found | `gitleaks` over all commits, 13 December |
| Too much AWS permission | Unused AI permissions removed from the new release | `validate_infra.py` |

No outside security review has been done.
