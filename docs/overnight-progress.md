# Overnight progress (22 Dec 2026)

Tanay asked for the remaining work to continue overnight. Committed on 22 Dec after Tanay's "approve commit", on three local branches: `tanay/demo-notes` (these notes and docs/demo-seed.md, in the main checkout), `tanay/policy` and `draft/laiba-overnight`. Pushed after Tanay's "approve push" and opened as PRs #2 (these notes), #3 (`tanay/policy`) and #4 (`draft/laiba-overnight`, a draft). The rest of the demo data (CHG-7 to CHG-14, the automation rule, DEV) was added on the morning of 22 Dec and is recorded in docs/demo-seed.md. No staging or production deploys. No passwords.

## Demo site (browser pane, site one-atlas-t6a6m)

- [x] Status ids collected (see docs/demo-seed.md)
- [x] CHG space access checked: only Administrators, Service Desk Team and apps can browse; no change needed
- [x] CHG-1 approved, then Implementing (expected COMPLIANT)
- [x] CHG-2 Start anyway → Implementing while pending. JSM then deleted the pending approval, so the engine said INCONCLUSIVE. **Fixed on the site (Tanay's choice, finding 5):** added the "Request approval: Implementing → Authorize" transition, then CHG-2 went back to Authorize, was approved and started again. Now NON_COMPLIANT (GATE_BEFORE_APPROVAL)
- [x] CHG-3 Standard change → Implementing, no approval (expected INCONCLUSIVE)
- [x] CHG-4 approved 20 s before Implementing (expected COMPLIANT: a window counts from the gate)
- [x] CHG-5 left pending in Authorize (pre-flight demo)
- [x] CHG-6 declined
- [x] Keys, times, ids and findings recorded in docs/demo-seed.md
- [x] CHG-1 to CHG-6 run through Bharath's engine with the real site data: every expected verdict matched (finding 7)
- [ ] CHG-7 (automation rule `auto-start`) not built: needs a Jira automation rule; left for a teammate or Tanay
- [ ] DEV-1, DEV-2 in a Jira Software project not created yet

## Tanay's code: worktree `C:\Users\tanay\Desktop\proofline-tanay-policy`, branch `tanay/policy`

Based on Bharath's `origin/feature/brt-engine` (the engine types are there). That branch is now merged into `main` (PR #1) with the same files, so this branch sits on today's `main`. Upstream unset, so a push cannot land on Bharath's branch by mistake. `npm run check` passes (engine 131, UI 13, functions 135 tests).

- [x] `src/policy/validate.ts`: blueprint 7.1 and P1 to P8, with tests
- [x] `src/policy/publish.ts`: version = max + 1, create-once KVS write, one retry, P6 date check, with tests
- [x] `src/policy/recommend.ts` + `siteMetadata.ts`: "Set up recommended policies" reads the site's projects and workflows (as the user) and proposes change-approval and review-before-done policies
- [x] `src/policy/seeds/index.ts`: the three seed policies with the demo site's ids
- [x] Policies screen (`packages/ui/src/policies/`): recommended list, form, published list, "New version"
- [x] Registered in `src/resolvers/index.ts` (one line each)
- [x] Deployed to **development** only, and checked in the browser:
  - Publish works for a Jira admin (`mypermissions` works with `read:jira-work`)
  - **Policy `change-approval-chg` v1 now exists in development storage** (applies from 1 Jan 2026)
  - An earlier "applies from" date is refused with check P6, and nothing is written
- Development currently runs this branch.

## Laiba's code (draft for her review): worktree `C:\Users\tanay\Desktop\proofline-laiba-draft`, branch `draft/laiba-overnight`

Also based on `origin/feature/brt-engine`, upstream unset. `npm run check` passes (functions 87 tests including 20 new; UI 13 including 8 new).

- [x] `src/auth/authorize.ts`: `probeVisibility`, `authorizeUi`, the fail-closed matrix messages (blueprint 9.2); the approvals probe is skipped only when no rule needs approvals (U3)
- [x] `src/auth/jira.ts`: the two asUser probes; only status codes leave the file
- [x] `src/resolvers/investigate.ts`: licensed check, key check, probes, then evidence. Hari's pipeline is an interface (`InvestigatePipeline`); until it lands the answer is "cannot judge it yet"
- [x] Investigate page (`packages/ui/src/investigate/`): key box, result view with plain reasons, evidence links into Jira, "Not judged" list, a labelled sample result
- [x] Issue panel: same resolver, compact view
- [x] Deployed once to development and checked: the Investigate page and the CHG-1 panel both pass the probes and show "cannot judge it yet"; the sample result renders. Development was then redeployed from `tanay/policy`.
- [ ] Not drafted: `investigateSample`, `preflight` (need Bharath's preflight entry point) and `authorizeRovo` (Rovo is Tanay's; probe D results pending)

## Warnings for the team

- **PR #1 (Bharath's engine) was merged into `main` at 02:13 IST on 22 Dec, and it deleted `docs/plan-24h.md`** ("build plan file removed"). CLAUDE.md still points to that file. If the team still needs it, restore it from commit 489cd4e.
- Both overnight branches change `packages/ui/src/styles.css` and `src/resolvers/index.ts`; expect two small merge conflicts, each keeps both sides.
- The stray file `ite provision` in the main checkout is junk from a mistyped command; it is not committed.

## Only Tanay can do

- User B: click Invite in Chrome, then set B's password
- Approve pushes of the three branches (`tanay/demo-notes`, `tanay/policy`, `draft/laiba-overnight`)
- Add Hari and Laiba as Forge contributors after they accept invites; add teammates to the CHG space (Service Desk Team role)
- Rovo probes (Check 2)
- Video, Devpost submit, staging and production deploys
