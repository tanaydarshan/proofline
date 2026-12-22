# ProofLine

ProofLine proves every Jira change followed its approval policy: before work starts, after it ships, and across a whole quarter. It works for changes made by people and by AI agents. It is a Forge app for Jira, Jira Service Management and Rovo, built for Atlassian Codegeist 2026.

## Repository layout

| Path | What | Owner |
|---|---|---|
| `packages/engine` | Pure TypeScript engine: timeline, policy versions, verdicts | Bharath |
| `src/retrieval`, `src/storage` | Jira reads and `@forge/kvs` storage | Hari |
| `src/auth`, `src/resolvers` | `probeVisibility`, fail-closed messages, UI resolvers | Laiba |
| `src/policy`, `src/rovo` | Policy service, Rovo agent actions | Tanay |
| `packages/ui` | Custom UI: Investigate, Audit, Policies screens and the issue panel | Laiba, Hari (audit) |
| `manifest.yml` | Forge modules and scopes | Tanay only |
| `docs/` | Blueprint, judge guide, demo seed, probes, status | All |

## First-time setup

Needs Node.js 22 and the Forge CLI (`npm install -g @forge/cli`). Forge CLI 16 needs Node 22.23.4 or newer; on an older Node 22, install `@forge/cli@14`.

```sh
npm install          # also turns on the commit-message hook
npm run check        # purity, typecheck, lint, tests, build
```

Log in to Forge yourself in your own terminal (`forge login`) with your own API token. Never paste a token into a chat or a file.

**Once, Tanay only:** `forge register` writes the real app id into `manifest.yml`. Commit that change, then add the others as contributors in the Developer Console so they can deploy.

## Deploy to your own environment

```sh
npm run build                                   # Forge deploys the built UI and engine
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

After the first install, `forge deploy` is enough. Use `forge tunnel` for fast function changes and `forge logs -e development` to read logs. Only Tanay deploys to `staging` and `production`.

## Rules

See `CLAUDE.md`. The short version: the engine stays pure, missing evidence is never a violation, visibility is checked as the user before any read, scopes stay at three, and commit messages carry no attribution.

## Try it

- **Watch:** the [demo video](https://youtu.be/-emep1-AvQk) (3 and a half minutes).
- **Install and test:** Part 1 of [`docs/judge-guide.md`](docs/judge-guide.md) has the installation link and steps that take about 10 minutes.
- **What was built and when:** [`docs/status.md`](docs/status.md).
