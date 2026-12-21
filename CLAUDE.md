# ProofLine

A Forge app that proves Jira changes followed their approval policy: before work starts (pre-flight), after it ships (verdict with evidence), and across a project (audit). Built for Atlassian Codegeist 2026.

For today, `docs/plan-24h.md` decides scope and order. `docs/blueprint.md` says how things must behave. Build only the task you are given.

## Layout

- `packages/engine`: pure TypeScript engine. Owner: Bharath.
- `src/`: Forge functions. `src/index.ts` exports every handler named in `manifest.yml`.
  - `src/resolvers/`: Custom UI resolvers (Laiba).
  - `src/retrieval/`, `src/storage/`: Jira reads and `@forge/kvs` storage (Hari).
  - `src/auth/`: `probeVisibility` and fail-closed messages (Laiba).
  - `src/policy/`, `src/rovo/`: policy service and Rovo actions (Tanay).
- `packages/ui`: Custom UI (React and Vite). The audit screen lives in `packages/ui/src/audit/` (Hari).
- `manifest.yml`: only Tanay edits it.

## Rules that never bend

1. `packages/engine` imports nothing from Forge and reads no clock and no network. `npm run purity` fails otherwise.
2. No NON_COMPLIANT unless the evidence read is COMPLETE and stable. Missing evidence gives INCONCLUSIVE.
3. `probeVisibility` runs, as the signed-in user, before any evidence is read.
4. Scopes are exactly `read:jira-work`, `read:servicedesk-request` and `storage:app`. No write or impersonation scopes.
5. Pre-flight results are never stored and never say NON_COMPLIANT.
6. The word "bypass" never appears in the UI or in Rovo answers.
7. Never an empty catch. Never log account ids, names or emails.
8. Never run `forge login`, never ask for or print a token, never write credentials to a file.
9. Never deploy to `staging` or `production` unless Tanay asks for that exact command.
10. Commit messages and files carry no attribution or assistant mentions. The commit-msg hook enforces it.

## Commands

- `npm install`: installs everything and turns on the commit-msg hook.
- `npm run check`: purity, typecheck, lint, tests and build. Run it before every merge.
- `npm run build`: builds the engine and the UI. Run it before `forge deploy`.

## Way of working today

Do the whole task, write and run its tests, then show the test output, `git status` and the diff once. Commit only after "approve commit". Push only after "approve push".
