# Devpost submission

Owner: Tanay. **Submit by 23:00 IST on 22 Dec**; Devpost locks at 01:30 IST on 23 Dec, and you can keep editing until then.

This is the Devpost part of the 24-hour plan, kept in its own file because PR #1 removed `docs/plan-24h.md` from `main`. The numbers are filled in from this morning's build. Recheck them on the tagged build.

## Fields

- [ ] Name: **ProofLine**.
- [ ] Tagline: **Proves every Jira change followed its approval policy: before work starts, after it ships, and across a quarter. For people and AI agents.**
- [ ] Category: **Apps for Software Teams**.
- [ ] Bonus: **Best Agents (Rovo)**. Paste the bonus write-up below.
- [ ] Installation link and App ID from the Developer Console (after the production deploy). App ID: `7c04b575-8d80-452a-b6bd-e5afdaac5c90`.
- [ ] Testing instructions: paste Part 1 of `docs/judge-guide.md` in full, not a link.
- [ ] YouTube link (see `docs/video-script.md`).
- [ ] Built with: forge, jira, jira-service-management, rovo, react, typescript, vite, vitest.
- [ ] Project start date, Forge feedback, survey answers and eligibility checkboxes.
- [ ] The question about the tools used to build the project: answer it truthfully.
- [ ] All teammates have accepted their Devpost invitations.

## Description, ready to paste

Delete every line about a feature that did not ship (see the checklist after the description).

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
- **Engine:** a pure TypeScript engine rebuilds each request's timeline from Jira's changelog, finds every moment it entered a gated status, picks the policy version in force then, and compares times with a tolerance band. 172 engine tests cover boundary cases such as equal timestamps, requests created directly in a gated status, and partial reads.
- **Security:** before reading any evidence, ProofLine confirms, as the signed-in user, that Jira lets them see the request and its approvals. We tested this with a second user who has no access to the change project: ProofLine shows them nothing but "You can't view this request in Jira."

## How it meets the technology requirement
ProofLine is built on Forge and integrates with Jira, Jira Service Management and Rovo. It reads Jira issues, changelogs and JSM approvals through Forge's product APIs. It appears in Jira as a page and as a panel on each work item, and in Rovo as an agent with two reusable actions.

## Challenges we ran into
- Jira shows history as it stands now, not snapshots. We rebuild the timeline from the changelog, and treat any incomplete or changing read as INCONCLUSIVE rather than guessing.
- Jira Service Management deletes an approval that is still pending when a request leaves the approval step. So "no approval found" can never be read as "there was never an approval", and ProofLine says INCONCLUSIVE instead of accusing.
- Times that are too close to order reliably. We added a tolerance band and an explicit "ambiguous" outcome.
- Results stored once must never leak to someone who cannot see the request, so every list is filtered through the user's own Jira search.

## Accomplishments that we're proud of
- An engine that never turns missing evidence into an accusation, with 36 reason codes in plain words.
- The same rules answer before (pre-flight), after (proof) and across (audit).
- Agents and automation are judged exactly like people: an automation rule that starts work before approval is caught, and shown as moved by an app.

## What we learned
Real Jira data is less tidy than the documentation. Approvals disappear, requesters cannot approve their own changes, and automation leaves its own mark in the history. Building on what Jira actually records, and saying "we can't tell" when it records nothing, is what makes the verdicts trustworthy.

## What's next
- A workflow validator that stops a non-compliant transition, using the same policies.
- Scheduled scans of every change, with alerts.
- Teamwork Graph, to bring related pull requests and deployments into the evidence.
- A Marketplace listing.
```

## Rovo bonus write-up, ready to paste

```markdown
ProofLine includes a Forge `rovo:agent` with two `action` modules. `check-change-compliance` returns the verdict or a pre-flight answer for one work item. `find-change-exceptions` lists the changes in a project that did not follow policy over a period. Both run with the asking user's own Jira permissions and only report what the engine found: the agent never guesses a verdict and never names approvers. Because they are actions, other agents can call them as tools, so a release or deployment agent can ask ProofLine "is this change approved?" before it moves work forward.
```

## Before pasting: which lines depend on what

| Line in the description | Needs | Owner | Status this morning | If it has not shipped |
|---|---|---|---|---|
| "Before: pre-flight" and "Can I start CHG-5?" | U2 pre-flight | Bharath, Laiba | Engine `preflight` by Bharath (PR #8, merged); wired into Investigate, the panel, Audit and Rovo by Tanay (PR #9). Tested live on development and staging | Works on staging (22 Dec 12:40): keep |
| "Across: audit a project in one click", "(audit)" in Accomplishments | U4 audit screen | Hari | Built 22 Dec by Tanay (PR #9): audit screen, summary and Markdown or CSV audit pack | Works on staging (22 Dec 12:40): keep |
| "Context around each exception": who moved it | U5 actor | Hari, Laiba | Engine and result view have it (PR #4) | Keep if the result view ships |
| "Context around each exception": linked incidents | U5 incidents | Hari, Laiba | Not built, and not planned today | Delete "and incidents linked to it afterwards" |
| "required steps in any Jira project" | U3 engine judging | Bharath | Merged 22 Dec (PR #10, Bharath): step before the gate is COMPLIANT, a skipped step is NON_COMPLIANT only from a complete, stable read. DEV-2 tested live | Keep if DEV-2 shows NON_COMPLIANT live |
| `jira:issueContext`, "a panel on each work item" | Issue panel | Laiba | In PR #4 (draft) | Delete them |
| "Which changes went live before approval this week?", `find-change-exceptions` | Rovo action | Tanay | Merged. D1 and D2 passed on 22 Dec. Built 22 Dec by Tanay (PR #9): verdict answers use the pipeline; exceptions answers read stored results and check up to 5 live | Keep |
| "every list is filtered through the user's own Jira search" | `listChangeKeys` with `asUser()` JQL | Hari | Built 22 Dec by Tanay (PR #9) | Keep |
| "172 engine tests", "36 reason codes" | Engine on the tagged build | Bharath | Counted at 12:15 on 22 Dec after PR #10 (28 codes, 8 pre-flight codes) | Recount on the tagged build |
| "What we learned" | Team | All | Drafted from what the demo site taught us | Rewrite in your own words if you like |
