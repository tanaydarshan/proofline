# ProofLine: 24-hour plan

As of 00:45 IST, Tuesday 22 Dec 2026. Devpost locks at **01:30 IST on Wed 23 Dec** (12:00 pm PT on 22 Dec). That leaves about 25 hours.

Put this file in the repository as `docs/plan-24h.md`. For today it decides **scope and order**. `docs/blueprint.md` still says how things must behave. Where the two disagree, this file wins until the submission is in.

## The pitch

**ProofLine proves every change followed its approval policy: before work starts, after it ships, and across a whole quarter. It works for changes made by people and by AI agents.**

- **Who it is for:** change managers, engineering and SRE leads, and the auditors who test change management for SOX, SOC 2 and ISO 27001.
- **The problem:** every one of those audits asks the same question of a sample of changes: was it approved before work started? Today someone answers by opening each ticket, reading its history and pasting screenshots into a spreadsheet.
- **Why now:** Rovo agents and automation are starting to move work in Jira. Someone has to check that they follow the same rules as people. ProofLine reads Jira's own history, so it judges a change the same way whoever moved it.

## The one goal

A judge installs ProofLine from our link and opens a change request. They see three things. First, the right verdict, with links to the Jira records behind it. Second, a "ready to start?" answer on a request that has not started. Third, an audit of a whole project in one click. They then ask Rovo the same questions. Our video shows all of that in under 5 minutes.

## Step 0: status check (15 minutes, all four)

Before anyone codes, each person says what already exists: repo, site, engine, retrieval, UI, manifest. Tick off anything below that is already done and start on your next unticked task.

## Hard stops (IST)

| When | What must be true | Owner |
|---|---|---|
| Tonight by 02:30 | Repo skeleton and full manifest pushed. Dev site provisioned with CHG-1 to CHG-3 and CHG-9. Engine contract types pushed, including the upgrade fields. | Tanay, Bharath |
| 09:00 | Everyone has deployed the stub app to their own environment. | All |
| 11:00 | Verification tests A1, B1 and D3 done on the real site. | Hari, Laiba |
| 13:00 | **Checkpoint 1.** Engine passes worked examples 1 to 8. Retrieval reads CHG-1 completely. Investigate screen renders a sample result. This decides which upgrades go ahead. | Bharath, Hari, Laiba |
| 16:00 | **Checkpoint 2.** CHG-1 to CHG-3 give the right verdicts end to end on `staging`. | All |
| **19:00** | **Code freeze.** After this, only fixes for a broken install or a wrong verdict. | All |
| 20:00 | Production deployed, installation link and App ID ready, fresh-site install tested. | Tanay, Bharath |
| 22:00 | Video uploaded to YouTube as Public. | Hari, Tanay |
| **23:00** | **Devpost submitted.** You can keep editing until 01:30, so submit first and improve after. | Tanay |

If the team sleeps tonight, start at 08:30 and drop the P2 items. 19:00 and 23:00 do not move.

## How we work today

These rules change, because the full process cannot finish in a day:

- **No review gate after every step.** Give Claude Code one task, let it finish and run the tests, then read the diff once.
- **Merge on green.** Use a branch per task and merge into `main` when your tests and CI pass. Ask anyone for a quick look if they are free within 15 minutes, otherwise merge. For today, set `main`'s protection to require CI only, with no required review.
- **No new process files.** Skip CODEOWNERS and decision records. Keep `poc/results/` to the raw response and pass or fail. `docs/status.md` gets one line per finished task.
- **Manifest in one go.** Tanay writes every module tonight, including the upgrades, so nobody waits on manifest changes later.
- **Upgrades never block the core.** Start an upgrade only after your P0 task for that block is merged.

These rules stay strict, because they are what make the verdicts trustworthy:

- `packages/engine` imports nothing from Forge and reads no clock and no network. CI fails on `@forge` there.
- No NON_COMPLIANT unless the evidence read is COMPLETE and stable. Missing evidence gives INCONCLUSIVE.
- `probeVisibility` runs before any evidence is read.
- Scopes are exactly `read:jira-work`, `read:servicedesk-request` and `storage:app`.
- The word "bypass" never appears in the UI or in Rovo answers.
- Commit messages and files carry no attribution or assistant mentions (team rule; the hook enforces it). Never commit tokens.

## Upgrades for a first-place entry

Each upgrade answers one weakness a judge would otherwise score down.

| Weakness | Fix | Upgrade |
|---|---|---|
| Narrow audience: only JSM change management | Rules that work in any Jira project, not only on JSM approvals | U3 |
| Little wow: a thin Rovo layer | Pre-flight answers, a whole-project audit, and a Rovo agent that answers across many changes | U2, U4, U6 |
| Little use of the "context" theme | Who or what moved the change, linked incidents, and project-wide patterns | U4, U5 |
| Not a new idea | The new story: proof before, after and across, for people and for agents | U1, U2, U5 |

They are listed in the order to build them. Each has a gate: do not start it before then.

### U1. The new story (no code, done in this file)

The pitch above, the video script and the Devpost text all tell it. The demo includes a change that **an automation rule** moved into Implementing without approval, so "who checks the agents?" is shown on screen, not just claimed.

### U2. Pre-flight: "Ready to start?" (P1, Bharath and Laiba, about 2 hours)

Today ProofLine only judges the past. Pre-flight answers before work starts, using the same engine and the same policy.

- **Engine (Bharath):** `preflight(input, gateStatusId, nowMs)` adds a synthetic gate event at `nowMs` (origin `PREFLIGHT`) and runs the normal rule decision. Result `mode` is `PREFLIGHT`. It is **never stored**.
- **Wording:** an approved cycle gives **"Ready to start: CAB approval complete at 10:30"**. A pending cycle gives **"Not ready yet: CAB approval is pending"**. No cycle gives **"Not ready yet: no CAB approval found"**. Pre-flight never says NON_COMPLIANT, because nothing has happened yet.
- **Where it shows (Laiba):** the issue panel shows pre-flight when the request is not in a gated status yet, and the recorded verdict once it is.
- **Rovo:** "Can I start implementing CHG-5?" returns the pre-flight answer (U6).
- **Gate:** after checkpoint 1 at 13:00.

### U3. Required steps in any Jira project (P1, Bharath and Tanay, about 2.5 hours)

This widens the audience from JSM change managers to every Jira team, and gives judges a test that needs no JSM setup.

- **Policy (Tanay):** a rule requires **either** a JSM approval (`approvalName`, as now) **or** an earlier status (`requiredPriorStatusIds`, for example "In Review" before "Done"). Exactly one of the two. Validation rejects a rule with both or neither.
- **Engine (Bharath):** the prior-status rule reuses `lookupAnchor`. FOUND before the gate gives COMPLIANT. NEVER (from a complete changelog with a known initial status) gives NON_COMPLIANT. UNOBSERVABLE gives INCONCLUSIVE. Add three reason codes: `REQUIRED_STEP_BEFORE_GATE`, `REQUIRED_STEP_SKIPPED` and `REQUIRED_STEP_UNOBSERVABLE`, each with plain text in `verdict.ts`.
- **Authorization (Laiba):** the approvals probe runs only when an in-scope rule needs approvals. The issue probe always runs.
- **Recommended policies (Tanay):** also detect software projects with a status like "In Review" or "Code Review" and offer **"Code review before Done"**.
- **Examples it unlocks:** code review before release (software teams), legal review before a contract is signed, finance approval before a purchase goes out (business teams).
- **Gate:** after checkpoint 1. If the engine core is late, ship U3 as a pitch line under "What's next".

### U4. Audit a whole project in one click (P1, Hari, about 2.5 hours)

This replaces the Findings screen and the single "Copy audit evidence" button. It turns ProofLine from a lookup into an audit tool.

- **Audit screen:** pick a project and a date range (default: last 7 days), then press **Check all changes**.
- **How it runs:** a resolver lists the keys the user can see with `asUser()` JQL on `/rest/api/3/search/jql` (the older `/rest/api/3/search` endpoint is being removed). The **screen** then calls `investigate` for each key, 3 at a time, with a progress bar. Each call is its own function run with its own 20-second budget, so no scheduled scan and no timeouts.
- **Summary:** checked, compliant %, number of exceptions, inconclusive grouped by reason, exceptions moved by an app or automation, and exceptions with linked incidents.
- **Table:** one row per request with key, verdict, reason in plain words, gate time, who moved it, linked incidents, and a link.
- **Audit pack:** CSV and Markdown of the table plus each row's evidence links, policy version and hash, and the time checked. Show the text in a box with a copy button. Check early whether the Custom UI frame allows a file download, and use the copy box if it does not.
- **Gate:** start after the `investigate` pipeline works (about 15:00).

### U5. Context around each exception (P1, Hari and Laiba, about 1.5 hours)

- **Who moved it:** keep the changelog entry's author `accountType` in the timeline event. Show **"Moved by a person"** or **"Moved by an app, automation or agent"** on the gate evidence. No names are needed for this.
- **Linked incidents:** read `issuelinks` with the issue. For linked issues of an Incident type, fetch their created time with one `asUser()` JQL search, so hidden incidents never show. Show for example **"INC-12 opened 2 h after this change entered Implementing"**.
- **Gate:** retrieval part with the adapters (morning), UI part with the Investigate screen.

### U6. A Rovo agent that answers across changes (P1, Tanay, about 2 hours)

- `check-change-compliance` (existing) returns the recorded verdict, or the pre-flight answer if the request has not reached a gate yet, plus one plain-language "why" sentence.
- **New `find-change-exceptions`:** for a project and a number of days, it lists visible keys with `asUser()` JQL and reads stored results first. It checks at most 5 unchecked requests within a 15-second budget, then returns counts, up to 10 exceptions with reasons, and the Audit screen link. If it ran out of time, it says so honestly: "Checked 18 of 23. Open the Audit screen to check the rest."
- Both actions are reusable by other agents, so a release or deployment agent can ask ProofLine before it moves a change. Say this in the Rovo bonus write-up.
- **Gate:** link-only tier first. Summary answers only if D1 and D2 pass.

Manifest for the agent and actions. Check every key with `forge lint`:

```yaml
rovo:agent:
  - key: proofline-agent
    name: ProofLine
    description: Checks whether Jira changes followed their approval policy, before and after work starts.
    prompt: >
      You help people and auditors check Jira changes against approval policies.
      For one request, call check-change-compliance with its key. It returns either
      a recorded verdict (the request already entered a gated status) or a pre-flight
      answer (it has not yet). For questions about many requests, call
      find-change-exceptions. Report only what the actions return. Never guess a
      verdict, never name approvers, and never use the word "bypass". Always include
      the ProofLine link the action returns.
    conversationStarters:
      - Is CHG-2 compliant?
      - Can I start implementing CHG-5?
      - Which changes in CHG went live before approval in the last 7 days?
    actions:
      - check-change-compliance
      - find-change-exceptions
action:
  - key: check-change-compliance
    name: Check change compliance
    function: rovo-action
    actionVerb: GET
    description: Returns ProofLine's verdict, or a pre-flight answer, for one Jira work item, with a link.
    inputs:
      issueKey:
        title: Issue key
        type: string
        required: true
        description: The work item key, for example CHG-123.
  - key: find-change-exceptions
    name: Find change exceptions
    function: rovo-exceptions
    actionVerb: GET
    description: Lists work items in a project that did not follow their approval policy, with reasons and a link to the full audit.
    inputs:
      projectKey:
        title: Project key
        type: string
        required: true
        description: The project key, for example CHG.
      days:
        title: Days to look back
        type: integer
        required: false
        description: How many days back to look. Default 7, at most 90.
```

Add a function `rovo-exceptions` with handler `index.rovoExceptions`, next to `resolver` and `rovo-action`.

### U7. Teamwork Graph (P2, only if everything is green at 16:00)

Showing the pull requests and deployments related to a change would be the strongest "context" story. But nobody on the team has used the Teamwork Graph API, a submission can win only one bonus prize, and the Rovo bonus is already our target. Time-box one hour: read the API docs, try one query for objects linked to a work item, and show them as "Related work" if it works. Otherwise put it under "What's next".

## Design fixes from the review

### 1. Let a policy cover past changes (P0)

The blueprint sets a version's `effectiveFromMs` to the publish time and never back-dates it. So a policy published today covers only gates after today. On a judge's site, or any real site, every existing request would come back NOT_APPLICABLE with `NO_POLICY_VERSION_AT_GATE_TIME`. That breaks the audit use case.

- The policy form gets **"Applies to changes from"** (a date, default 1 Jan 2026).
- Store both `publishedAtMs` (server time) and `effectiveFromMs` (the chosen date). A new version's `effectiveFromMs` must not be earlier than the previous version's.
- Each result card shows both: "Policy v1, applies from 1 Jan 2026, published 22 Dec 2026".
- The engine needs no change, because `selectVersion` already uses `effectiveFromMs`. Bharath adds one test.

### 2. Zero setup for judges (P0 and P1)

- **Recommended policies (P0):** a button finds the change project, the Change type and statuses named like "Implementing" and "Awaiting CAB" or "Awaiting approval". With U3 it also finds review statuses in software projects. It pre-fills the form, and one click publishes.
- **Sample-data mode (P1, Bharath):** a clearly labelled "Try with sample data" switch. It runs the **real engine** on bundled, cleaned copies of the demo requests' raw responses, with names and emails replaced. It writes nothing to storage. The real path must still work on the judge's site.
- **A 10-minute judge guide:** install, set up recommended policies, then test one of two paths. Path A uses any Jira Software project: move an issue to Done without In Review and see NON_COMPLIANT. Path B uses JSM: approve a change and move it to Implementing. Pre-flight, the audit screen and Rovo then work on whatever they created.

### 3. Show the verdict on the request itself (P1)

Add a `jira:issueContext` panel. Reuse the same resource and resolver: the app reads `context.moduleKey` to choose the compact view and takes the key from `context.extension.issue.key`. The panel still runs `probeVisibility`. It shows pre-flight before the gate and the verdict after it.

```yaml
jira:issueContext:
  - key: proofline-issue-panel
    title: ProofLine
    resource: main
    resolver:
      function: resolver
```

## Scope

**P0** must ship. **P1** should ship. **P2** only if everything is green at 16:00.

| Item | Priority | Owner |
|---|---|---|
| Engine core: time, timeline, version selection, scope, comparison, approval rule, roll-up | P0 | Bharath |
| Retrieval: issue, approvals, changelog (paged), stability re-read, 20-second budget | P0 | Hari |
| Storage on plain `@forge/kvs` keys (no custom entities) | P0 | Hari |
| Authorization: `probeVisibility` and the fail-closed messages | P0 | Laiba |
| Investigate screen and resolvers | P0 | Laiba |
| "Applies to changes from" date, recommended policies, Policies screen | P0 | Tanay |
| Rovo agent and `check-change-compliance`, link-only tier | P0 | Tanay |
| Production deploy, installation link, App ID, judge guide, video, Devpost | P0 | Tanay, Hari |
| U2 pre-flight | P1 | Bharath, Laiba |
| U3 required steps in any project | P1 | Bharath, Tanay, Laiba |
| U4 audit screen and audit pack | P1 | Hari |
| U5 who moved it, linked incidents | P1 | Hari, Laiba |
| U6 summary answers and `find-change-exceptions` | P1 | Tanay |
| Issue panel | P1 | Laiba |
| Sample-data mode | P1 | Bharath |
| Anchor rule for approvals ("approval after risk assessed") | P2 | Bharath |
| U7 Teamwork Graph spike | P2 | Whoever is free |

**Cut until after the deadline:** scheduled scan, remediation, workflow validator that stops transitions, policy retire, version-history screen, drift records, `supersedes`, engine-version merge rules, policy disagreements, concurrent-publish retry (check P5), issue-security user C, tests A3 to A7, B3, D4, D5, E1 and E2.

## Who does what

Tasks are in order. Tick each one when it is merged.

### Tanay: repo, site, manifest, policy, Rovo, release

Tonight, 00:45 to 02:30:

- [ ] Repo: npm workspaces, `packages/engine`, the Forge app, `packages/ui`; a short `CLAUDE.md`; `.gitignore`; the commit-message hook; one CI job (install, typecheck, test, the `@forge` purity grep, UI build).
- [ ] `forge create` with a Custom UI Jira global page. Write the **final** manifest now: `jira:globalPage`, `jira:issueContext`, the agent and both actions from U6, functions `resolver`, `rovo-action` and `rovo-exceptions`, resource `main`, the three scopes, and no custom entities. Run `forge lint`.
- [ ] Site: `forge site provision` (includes JSM and Rovo Enterprise). Invite the other three as site admins.
- [ ] Demo data, part 1: JSM project CHG with the Change type, an approval on "Awaiting CAB", the demo-only "Start anyway" transition, user A (licensed) and user B (no browse permission on CHG). Create CHG-1, CHG-2, CHG-3 and CHG-9. Write every id into `docs/demo-seed.md`.

09:00 to 12:00:

- [ ] `policy/validate.ts`: checks P1 to P4, P8 as a warning, and the U3 "exactly one of approval or prior status" check.
- [ ] `policy/publish.ts`: next version number, `publishedAtMs` = now, `effectiveFromMs` = the chosen date, hash from the engine's `canonicalJson`.
- [ ] Recommended policies, including "Code review before Done", and the Policies screen: list, recommended-setup button, minimal form with pickers and the date field.

12:00 to 13:00, demo data part 2:

- [ ] An Automation rule that moves a change to Implementing when the label `auto-start` is added. Use it on CHG-6 while its approval is pending. The changelog then shows an app moved it.
- [ ] An Incident linked to CHG-2, opened after CHG-2 entered Implementing.
- [ ] CHG-5 waiting in Awaiting CAB, for pre-flight.
- [ ] 6 to 8 more change requests with a mix of outcomes, so the audit screen has something to show.
- [ ] A Jira Software project DEV with an "In Review" status. Create DEV-1, which goes through review to Done, and DEV-2, which skips review.

13:00 to 16:00:

- [ ] Tests D1 and D2: does the action get a `principal`, and does `asUser()` work inside it?
- [ ] `check-change-compliance`: link-only tier, then the summary tier with pre-flight and the "why" sentence if D1 and D2 pass.
- [ ] `find-change-exceptions` (U6).

16:00 to 23:00:

- [ ] 16:00: deploy `main` to `staging` and run the checkpoint 2 checks with everyone.
- [ ] `docs/judge-guide.md` (10 minutes, two paths).
- [ ] 19:00: tag, deploy to `production`, create the installation link in the Developer Console, copy the App ID.
- [ ] Fresh-site install test with Bharath, following only the judge guide.
- [ ] Record the video with Hari, then paste the Devpost text from this file and submit by 23:00.

### Bharath: engine, sample mode, final acceptance

Tonight:

- [ ] `verdict.ts` (verdicts, reason codes including the three U3 codes, plain text for each) and the contract types, including: event `actorType` (`PERSON`, `APP` or `UNKNOWN`); rule `requiredPriorStatusIds`; result `mode` (`RECORD` or `PREFLIGHT`). Push them so the others can code against them in the morning.

09:00 to 13:00:

- [ ] `time.ts` and `normalise.ts`, with the synthetic initial-status event, `actorType`, and the initial-gate tests.
- [ ] `select.ts` (with the "applies from" test) and `scope.ts`.
- [ ] `classify.ts` with boundary rows 1 to 10 and 18. `rule.ts` approval path with boundary rows 11 to 17. `issue.ts` roll-up.
- [ ] Worked examples 1 to 8 and the emergency-window table pass.

13:00 onwards:

- [ ] U3 required-step rule (`lookupAnchor` plus the three codes).
- [ ] U2 `preflight`.
- [ ] Sample-data mode: the cleaned raw responses from A1 and B1 as bundled fixtures, and `investigateSample(key)`.
- [ ] Join Hari to check every demo request live. Final acceptance on the fresh site.

### Hari: retrieval, storage, pipeline, audit screen, video

- [ ] 09:00: tests A1 and B1 on the real site. Save the raw responses, cleaned, for sample mode.
- [ ] 10:00 to 12:30: retrieval adapters, plus `issuelinks` and changelog author `accountType` (U5).
- [ ] 12:30 to 13:30: storage on `@forge/kvs` with keys `policy:<policyId>:<version>` and `result:<issueId>`. A COMPLIANT or NON_COMPLIANT result is never replaced by a later INCONCLUSIVE one.
- [ ] 13:30 to 15:00: `investigate`, `investigateOnDemand`, and the pre-flight path (U2).
- [ ] 15:00 to 15:45: linked incidents with created times, through `asUser()` JQL (U5).
- [ ] 15:45 to 18:30: the audit screen and audit pack (U4), in its own folder `packages/ui/src/audit/` so it does not clash with Laiba's files.
- [ ] Evening: narrate and edit the video from the script below, then upload it to YouTube as Public by 22:00.

### Laiba: authorization, resolvers, UI

- [ ] 09:00: test D3. User A gets 200 on both probes and user B gets 404, inside a Custom UI resolver.
- [ ] 10:00 to 11:30: `authorize.ts` (`probeVisibility`, fail-closed messages, `authorizeRovo`), with the approvals probe only when a rule needs approvals (U3).
- [ ] 11:30 to 14:30: Investigate screen against a hand-written sample result. It shows the headline verdict, and one card per evaluation (rule, gate time in the user's time zone, plain reason, evidence links). It also shows who moved it, linked incidents, the completeness line, and uncovered gates listed separately.
- [ ] 14:30 to 15:30: resolvers: `investigate`, `investigateSample`, `preflight`, `listChangeKeys`, `listPolicies`, `publishPolicy`, `recommendPolicies`, `siteMetadata`.
- [ ] 15:30 to 17:00: issue panel with pre-flight before the gate and the verdict after it.
- [ ] 17:00 to 19:00: "Try with sample data" switch, empty states, error messages, polish.

## Checkpoints and fallbacks

| When | Check | If it fails |
|---|---|---|
| 02:30 | Repo, manifest, site and contracts pushed | Tanay and Bharath finish them at 08:30, before anyone else codes |
| 11:00 | A1: the app can read approvals | Read them as the user with `asUser()`, as the blueprint allows |
| 11:00 | B1: changelog status items carry ids | Map names to ids through `/rest/api/3/status` and pass the map into `normalise` |
| 11:00 | D3: `asUser()` works in the resolver | All four stop and agree a fallback within 30 minutes |
| 13:00 | Engine passes worked examples 1 to 8 | No upgrades for Bharath. U2 and U3 move to "What's next" |
| 15:00 | `investigate` works end to end | No U4. Ship a simple list of checked requests instead |
| 16:00 | CHG-1 to CHG-3 correct on staging | Stop all P1 and P2 work. Everyone works on this bug |
| 16:00 | D1 and D2 pass | Ship the Rovo link-only tier. It still qualifies for the bonus |
| 17:00 | Issue panel works | Drop it and keep the global page |
| 19:00 | Code freeze | Not optional |
| 22:00 | Video is public | Upload the best unedited take |
| 23:00 | Devpost submitted | Submit with what exists, then keep editing until 01:30 |

## Definition of done

P0:

- [ ] A fresh site installs ProofLine from the link, and the judge guide takes 10 minutes or less.
- [ ] CHG-1 is COMPLIANT (`APPROVED_BEFORE_GATE`), CHG-2 is NON_COMPLIANT (`GATE_BEFORE_APPROVAL`) and CHG-3 is INCONCLUSIVE (`APPROVAL_ABSENT_UNPROVEN`).
- [ ] Every evidence link opens the right Jira record, and the times match Jira.
- [ ] A change created before the policy was published is still judged.
- [ ] User B sees "You can't view this request in Jira." and no data.
- [ ] Rovo answers "Is CHG-2 compliant?" with the verdict and a link, or the link alone.
- [ ] "bypass" appears nowhere. `forge lint`, typecheck, tests and the purity check pass on the tagged build.
- [ ] The video is under 5 minutes and public. Every Devpost field is filled in and the submission is sent.

P1:

- [ ] CHG-5 shows "Not ready yet: CAB approval is pending", then "Ready to start" after approval.
- [ ] DEV-2 is NON_COMPLIANT (`REQUIRED_STEP_SKIPPED`) and DEV-1 is COMPLIANT, with no JSM involved.
- [ ] CHG-6 shows "Moved by an app, automation or agent". CHG-2 shows its linked incident.
- [ ] The audit screen checks every CHG request from the last 7 days and copies an audit pack.
- [ ] Rovo answers "Which changes in CHG went live before approval in the last 7 days?".
- [ ] The issue panel shows the verdict on CHG-2, and sample mode shows the verdicts on an empty site, labelled as sample.

## Demo video script (about 4 min 45 s)

Record at 1080p. Show the real app, use no copyrighted music, and upload as Public. Cut any scene whose feature did not ship, and keep the timings short.

| Time | On screen | Narration |
|---|---|---|
| 0:00 to 0:20 | A Jira list of change requests | "Every SOX, SOC 2 and ISO 27001 audit asks the same question about changes: was it approved before work started? Today someone answers it by opening each ticket, reading its history and taking screenshots." |
| 0:20 to 0:40 | An automation rule, and Rovo in Jira | "And now it is not only people moving work. Automation and AI agents move changes too. Who checks that they follow the same rules?" |
| 0:40 to 0:55 | ProofLine name and one line | "ProofLine proves every change followed its approval policy: before work starts, after it ships, and across a whole quarter. It is built on Forge and runs entirely inside your Atlassian site." |
| 0:55 to 1:45 | CHG-2 panel: NON_COMPLIANT. Click the evidence links. Show the linked incident. | "CHG-2 entered Implementing at 11:00. Its CAB approval was completed at 11:20. Every claim links to the exact Jira record, so anyone can check it. And an incident was opened two hours later." |
| 1:45 to 2:05 | CHG-6: moved by an app | "CHG-6 was moved into Implementing by an automation rule while approval was still pending. ProofLine reads Jira's own history, so it judges agents and automation exactly like people." |
| 2:05 to 2:25 | CHG-3: INCONCLUSIVE with its reason | "When the evidence is not there, ProofLine says it cannot tell, and why. It never guesses and never accuses." |
| 2:25 to 2:55 | CHG-5 pre-flight: "Not ready yet", approve, "Ready to start" | "Before work starts, the same check answers a simpler question: are we ready? CHG-5 is waiting on CAB. Once it is approved, ProofLine says go." |
| 2:55 to 3:35 | Audit screen: last 7 days, Check all, summary, copy the audit pack | "For auditors: pick a project and a period, and ProofLine checks every change. You get the compliance rate, each exception and its reason, and an audit pack with evidence links and the exact policy version used." |
| 3:35 to 3:55 | DEV-2: required step skipped | "It is not only for change management. Any Jira team can require a step, like code review before Done. DEV-2 skipped review, and ProofLine shows it." |
| 3:55 to 4:25 | Rovo chat: the three conversation starters | "The ProofLine agent answers in Rovo: is this change compliant, can I start, and which changes went live before approval this week. Its actions are reusable, so other agents can ask ProofLine before they move a change." |
| 4:25 to 4:45 | Architecture diagram, then the closing card | "Custom UI, resolvers, a Rovo agent and actions, and Forge storage. Every check runs with the user's own Jira permissions, and nothing leaves your site. ProofLine: change proof for people and agents." |

## Devpost submission

Fields:

- [ ] Name: **ProofLine**.
- [ ] Tagline: **Proves every Jira change followed its approval policy: before work starts, after it ships, and across a quarter. For people and AI agents.**
- [ ] Category: **Apps for Software Teams**.
- [ ] Bonus: **Best Agents (Rovo)**. Paste the bonus write-up below.
- [ ] Installation link and App ID from the Developer Console.
- [ ] Testing instructions: paste the judge guide steps in full, not just a link.
- [ ] YouTube link.
- [ ] Built with: forge, jira, jira-service-management, rovo, react, typescript, vite, vitest.
- [ ] Project start date, Forge feedback, the AI tools question (we used Claude Code; answer truthfully), survey answers, eligibility checkboxes.
- [ ] All teammates have accepted their Devpost invitations.

Description, ready to paste. Delete any line about a feature that did not ship, and fill in the numbers in angle brackets.

```markdown
## Inspiration
Every SOX, SOC 2 and ISO 27001 audit tests change management the same way: take a sample of changes and prove each one was approved before work started. Today that means opening every ticket, reading its history and pasting screenshots into a spreadsheet. And as Rovo agents and automation start moving work in Jira, a new question appears: who checks that they follow the same rules as people?

## What it does
ProofLine proves every change followed its approval policy, before, after and across.

- **After: proof with evidence.** For any change request, ProofLine returns COMPLIANT, NON_COMPLIANT, INCONCLUSIVE or NOT_APPLICABLE, the reason in plain words, and links to the exact approval and history records in Jira.
- **Before: pre-flight.** On a request that has not started, it answers "Ready to start?" with the same rules.
- **Across: audit a project in one click.** Pick a project and a period. ProofLine checks every change and shows the compliance rate, the exceptions and their reasons, and an audit pack with evidence links and the policy version used.
- **Context around each exception.** Whether a person or an app, automation or agent moved the change, and incidents linked to it afterwards.
- **Any gated workflow.** JSM approvals ("CAB approval before Implementing") or required steps in any Jira project ("In Review before Done").
- **In Rovo.** Ask "Is CHG-2 compliant?", "Can I start CHG-5?" or "Which changes went live before approval this week?".

ProofLine is honest by design. It never guesses: missing evidence gives INCONCLUSIVE with the reason. Each change is judged by the policy version in force at that moment. Every check runs with the signed-in user's own Jira permissions, so nobody sees a result for a request Jira hides from them.

## How we built it
ProofLine is one Forge app with no outside servers.
- **Forge modules:** `jira:globalPage` and `jira:issueContext` (Custom UI, React), resolvers, `rovo:agent` with the actions `check-change-compliance` and `find-change-exceptions`, and Forge storage.
- **Scopes:** `read:jira-work`, `read:servicedesk-request` and `storage:app` only. ProofLine never writes to Jira.
- **Engine:** a pure TypeScript engine rebuilds each request's timeline from Jira's changelog, finds every moment it entered a gated status, picks the policy version in force then, and compares times with a tolerance band. <N> tests cover boundary cases such as equal timestamps, requests created directly in a gated status, and partial reads.
- **Security:** before reading any evidence, ProofLine confirms, as the signed-in user, that Jira lets them see the request and its approvals.

## How it meets the technology requirement
ProofLine is built on Forge and integrates with Jira, Jira Service Management and Rovo. It reads Jira issues, changelogs and JSM approvals through Forge's product APIs. It appears in Jira as a page and as a panel on each work item, and in Rovo as an agent with two reusable actions.

## Challenges we ran into
- Jira shows history as it stands now, not snapshots. We rebuild the timeline from the changelog, and treat any incomplete or changing read as INCONCLUSIVE rather than guessing.
- Times that are too close to order reliably. We added a tolerance band and an explicit "ambiguous" outcome.
- Results stored once must never leak to someone who cannot see the request, so every list is filtered through the user's own Jira search.

## Accomplishments that we're proud of
- An engine that never turns missing evidence into an accusation, with <N> reason codes in plain words.
- The same rules answer before (pre-flight), after (proof) and across (audit).
- Agents and automation are judged exactly like people.

## What we learned
<one or two sentences from the team>

## What's next
- A workflow validator that stops a non-compliant transition, using the same policies.
- Scheduled scans of every change, with alerts.
- Teamwork Graph, to bring related pull requests and deployments into the evidence.
- A Marketplace listing.
```

Rovo bonus write-up, ready to paste:

```markdown
ProofLine includes a Forge `rovo:agent` with two `action` modules. `check-change-compliance` returns the verdict or a pre-flight answer for one work item. `find-change-exceptions` lists the changes in a project that did not follow policy over a period. Both run with the asking user's own Jira permissions and only report what the engine found: the agent never guesses a verdict and never names approvers. Because they are actions, other agents can call them as tools, so a release or deployment agent can ask ProofLine "is this change approved?" before it moves work forward.
```

## Claude Code prompt for today

Paste this at the start of each session, in place of the old Prompt 0:

```text
You are working in the ProofLine repository. Read CLAUDE.md, docs/blueprint.md and docs/plan-24h.md. For today, docs/plan-24h.md decides scope and order, including the upgrades U1 to U7: build only the task I name.

Rules that stay strict: packages/engine imports nothing from Forge and reads no clock or network. No NON_COMPLIANT unless the evidence read is COMPLETE and stable. probeVisibility runs before any evidence is read. Scopes are exactly read:jira-work, read:servicedesk-request and storage:app. Pre-flight results are never stored and never say NON_COMPLIANT. No attribution or assistant mentions in commit messages or files. Never handle tokens or passwords.

Today's way of working: no review gate after each step. Do the whole task, write and run its tests, then show me the test output, git status and the diff once. Commit only when I say "approve commit". Push only when I say "approve push".

If something blocks the task for more than 20 minutes, stop and tell me the simplest working alternative.

Task: <paste your task line from docs/plan-24h.md>
```
