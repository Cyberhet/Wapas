# Directory ownership (reconstruction branch `reconstruct/network`)

| Owner | Directories | Notes |
|---|---|---|
| Lead | `wapas/backend/` (except asset list), `wapas/infra/`, `packages/`, `tests/integration/`, `docs/network/`, repo root files | Only the lead edits the API contract. Only the lead commits. |
| Website agent | `wapas/web/`, `wapas/tests/` (browser journeys), `wapas/scripts/stage_public.py`, asset list in `wapas/backend/public_assets.py` | Existing recovery flow stays the default; command centre is added alongside. |
| Android agent | `apps/android/` | Native Kotlin + Compose. |
| Extension agent | `apps/extension/` | Chromium MV3, TypeScript. |

Shared, read-only for agents: `packages/contracts/NETWORK_API.md`, `packages/contracts/network.json`, `packages/design-tokens/tokens.json`.
Agents report: `STATUS | COMPLETED | TESTS | BLOCKERS | NEXT ACTION`.
