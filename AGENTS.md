# AGENTS.md — Aurora 4X Companion Dashboard

Local AI-maintained companion & storytelling dashboard for Aurora 4X (`AuroraDB.db`).

## Architecture (3 Layers)
1. **Sync & Snapshot (`packages/server/src/sync`):** Read `AuroraDB.db` read-only, enforce Fog-of-War, persist turn snapshots and milestone events to `chronicle.db`.
2. **Narrative & Illustration (`packages/server/src/narrative`):** Filter high-signal events, generate grounded in-universe dispatches/illustrations via pluggable providers, cache in `chronicle.db` and `assets/generated/`.
3. **Dashboard UI (`packages/web`):** Diegetic React + Vite + ECharts UI for timelines, dossiers, and news feeds.

## Mandatory Rules
1. **Output Economy:** Keep updates concise. No filler or recapping unchanged code.
2. **Read-Only Game Save:** NEVER open `AuroraDB.db` in read-write mode. Every connection must use SQLite read-only URI mode (`file:<path>?mode=ro` with `{ readOnly: true }`) against a gitignored copy or configured path.
3. **Fog-of-War / No Spoilers:** Every query against `AuroraDB.db` must filter strictly by the player's `RaceID` and surveyed/known intelligence tables. Never expose unsurveyed bodies, hidden minerals, or uncontacted alien races to the UI or AI narrator.
4. **Verify Before Assuming:** Never guess Aurora 4X table or column names. Inspect the live SQLite schema first and document confirmed tables, join keys, and quirks in `SCHEMA_NOTES.md`.
5. **Deterministic Core + Grounded AI:** All DB extraction, Fog-of-War filtering, and snapshot math must have unit tests using synthetic SQLite fixtures. AI narrative prompts must only receive validated, structured JSON facts from our snapshot layer—never raw SQL dumps.
6. **State Hygiene:** Run `node scripts/update_state.mjs` (`pnpm state`) after each completed milestone to keep `STATE.md` accurate.

## Git & GitHub Workflow
- Never commit directly to `main` after initial scaffolding.
- Never stage or commit `*.db`, `*.db-wal`, `*.db-shm`, `*.sqlite*`, `data/`, or `assets/generated/`.
- Use `feat/...`, `fix/...`, or `chore/...` branches and open PRs once hooks, lint, typecheck, and tests pass.
