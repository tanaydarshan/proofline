<!-- Plain-text extract of ProofLine_Blueprint_and_Architecture.pdf (35 pages). The PDF is the source of truth for tables and diagrams. -->

ATLASSIAN CODEGEIST 2026 · FORGE APP

ProofLine

Blueprint and Architecture

ProofLine checks whether a Jira Service Management change request got
its required approval before the work started. It shows the evidence, so
anyone can re-check the answer in Jira.

Team      Four developers building with Claude Code: Bharath (lead,
          engine), Hari, Laiba and Tanay
Platform
          Atlassian Forge: Custom UI, resolvers, Rovo agent and action,
Products  Forge storage
Runs on
          Jira Cloud and Jira Service Management

          The customer’s own Atlassian site; no outside servers

                                                                          1
Contents

    1. The product in one page
    2. How to use this document
    3. System architecture and layers
    4. Repository, packages and ownership
    5. Verdicts and reason codes
    6. The engine: timeline, policy selection and judgement
    7. Policies, versions and seed policies
    8. Retrieval, storage and idempotence
    9. Security and authorization
  10. Rovo agent
  11. Forge manifest, modules, scopes and storage entities
  12. Forge for first-timers: the daily loop
  13. Verification tests and fixtures
  14. Demo site, demo outcomes and the judge’s path
  15. Engineering rules for Claude Code and Git
  16. Glossary
Appendix A. Data contracts and module map
Appendix B. Post-MVP: the scheduled scan

                                                                                                                             2
1 The product in one page

ProofLine is a Forge app inside Jira that answers one question for a change request: was its required
approval complete before the request entered a gated status such as Implementing? It returns one of
four verdicts, a reason code in plain words, and links to the exact Jira records behind the answer.

1.1 What a user does

    1. Opens ProofLine from the Jira Apps menu and enters a change request key, for example CHG-123 .
    2. ProofLine checks that this user may see the request and its approvals, using the user’s own Jira

      permissions.
    3. It reads the request’s approvals and full history, and compares them with a written policy, for

      example “CAB approval must be complete before Implementing”.
    4. It shows COMPLIANT, NON_COMPLIANT, INCONCLUSIVE or NOT_APPLICABLE, the reason code,

      and the approval and history entries it used, each with a link into Jira.
    5. Optionally, the user asks the ProofLine Rovo agent “Is CHG-123 compliant?” and gets the same

      headline with a link.

1.2 The one test that matters

A judge must be able to install ProofLine from a link, open a real change request, run an investigation,
understand the result, and check the Jira records themselves. Every feature in this document serves that
test. A feature that does not help a judge trust or verify a result does not belong in ProofLine.

1.3 What ProofLine is not

Not this                                                       Because
A blocker
An audit vault                                                 It reports after the fact. It never stops a transition.

An accuser                                                     It rebuilds a view from what Jira shows now, so it calls its
                                                               output a reconstructed view, not immutable evidence.
A platform
                                                               It never says “bypass”. If it cannot prove something, it says
                                                               INCONCLUSIVE and why.

                                                               One Forge app, no outside servers, no storage beyond
                                                               Forge storage.

1.4 Scope of the MVP

In the MVP                                                     After the MVP (designed, not built)
On-demand investigation of one request                         Hourly scheduled scan of all change requests (Appendix
                                                               B)
Findings list of results already investigated                  Creating a follow-up remediation work item
Policy screen: create, validate, publish and retire versions,  Approval snapshots that would let absence be proved
with pickers
Rovo agent with a navigator answer and a summary               Bulk changelog API
answer
Install from a link, judge guide, demo seed

                                                                                                                              3
2 How to use this document

This document is the design source of truth. Keep a Markdown copy in the repository at
docs/blueprint.md , so every Claude Code session can read it. When a prompt, a teammate or Claude
Code proposes something this document does not say, the answer is no, unless a verification test in
section 13 has failed and the team agrees on the change.

If you are                    Read first                                                 Then
Everyone                      Sections 1, 3, 5, 12, 15                                   Your own sections below
Bharath, lead and engine      Sections 1, 5, 6, 7 and Appendix A                         Section 13, POC-C fixtures
Hari, retrieval and storage   Sections 8, 11 and Appendix A                              Section 13, POC-A, POC-B, POC-E
Laiba, authorization and UI   Sections 9, 3 and Appendix A                               Section 14, the judge’s path
Tanay, policy, Rovo, release  Sections 7, 10, 11                                         Sections 12 and 14

Conventions. All times are UTC epoch milliseconds in code. Contracts are described in Appendix A;
source code is written during the build. “Verify” next to a Forge call means its exact shape is confirmed
by the named POC test before the feature relies on it.

3 System architecture and layers

ProofLine is one Forge app with two entry points, a Custom UI page and a Rovo action. Both reach the
same shared core, and the core is the only code that talks to Jira or to storage. Everything runs inside
the customer’s own Atlassian site. There are no outside servers.

                                                        Licensed Jira user or
                                                                  judge

                              ProofLine: one Forge app  Customer's Atlassian Cloud site

Custom UI page (React)                                    action(issueKey)                                               Rovo agent
    invoke(issueKey)                                    Rovo action function
   Resolver functions

                              Shared core: authorize,
                                 retrieve, investigate

                                                        asUser probes, asApp   asUser probe, asApp
                                                                   reads                 reads

Engine: pure TypeScript       Forge storage: entities                                            Jira REST APIs: issue,              JSM REST API: request
                                       and KVS                                                     changelog, search,                         approvals
                                                                                                       project, status

System architecture: one Forge app inside the customer’s Jira Cloud site.

                                                                                                                                                            4
3.1 The seven layers of one investigation

                      1. Entry points
                Custom UI page, Rovo

                           action

                2. Resolvers and action
                           handler

                input validation, licensed-
                         user check

                  3. Authorization
                probeVisibility: two

                    asUser GETs

                    4. Retrieval
                issue, approvals,
                changelog pages,
                  stability re-read

                    5. Engine (pure)
                    timeline, version
                selection, scope, rules,

                           verdict

                       6. Persistence
                idempotent upsert, sticky

                          final rows

                                                                         7. Presentation
                                                                     verdict, reason code,
                                                                     evidence links to Jira

                The layers an investigation passes through, top to bottom.

Piece           Job                                       Package and owner
Custom UI                                                 packages/ui , Laiba
Resolvers       Three screens: Investigate, Findings,     forge-app/src/resolvers , Laiba
Authorization   Policies                                  forge-app/src/auth , Laiba
Retrieval                                                 forge-app/src/retrieval , Hari
Engine          Backend for the UI: validate input,       packages/engine , Bharath
Storage         authorize, call the core, return results  forge-app/src/store , Hari
Policy service                                            forge-app/src/policy , Tanay
Rovo action     probeVisibility : two Jira calls          forge-app/src/rovo , Tanay
                made as the user

                Read issue, approvals and changelog
                completely, and report completeness

                Pure rules: timeline, policy version,
                scope, time comparison, verdict

                Policy versions and evaluation results
                in Forge entities

                Validate and publish immutable policy
                versions

                Read-only answer for the Rovo agent

3.2 Why it is shaped this way

      One app, no outside servers. Fewer parts to break, and the judge’s data never leaves their site.

                                                                                                        5
      A pure engine. The hardest logic is a function of its inputs. It is tested with plain fixtures, without
      Jira.
      On-demand first. The judge’s journey is one request, so that path is built and polished first.
      Idempotent saves. A result has a deterministic key, so repeating an investigation never creates
      duplicates.

3.3 The on-demand investigation, step by step

                                                                                                                                                                                   User enters CHG-123

                 Licensed user and valid
                              key?

                                          yes

                                                   asUser: can read issue
                 no

                                                        and approvals?

                                         no
                                                                  yes

                 Error message, no data  asApp: read issue fields

                                         Read every approvals
                                                    page

                                         Read every changelog
                                                     page

                                         Re-read updated: stable?

                                         Engine: build timeline

                                         Find gate events

                                         Pick policy version in
                                           force at each gate

                                         Classify approvals with
                                                  tolerance

                                         Verdict + reason code +
                                                   evidence

                                         Upsert by deterministic
                                                      key

                                                                                                                                                                                                          Show result with links to
                                                                                                                                                                                                                        Jira

                                           On-demand investigation from key to result.

4 Repository, packages and ownership

One repository with npm workspaces and three packages. Each developer owns folders, and the
engine depends on nothing from Forge.

proofline/       npm workspaces: packages/*
   package.json  Tanay only (section 11)
   manifest.yml  rules for every Claude Code session (section 15)
   CLAUDE.md

                                                                                                                                                                                                                                     6
README.md                     developer install path, 30 minutes

.gitignore .githooks/ scripts/install-hooks.sh .claude/settings.json          Tanay

.github/workflows/ci.yml      typecheck, lint, tests, engine purity check       Tanay

packages/

engine/                       Bharath. Pure TypeScript. No @forge imports, no clock, no network

      src/ verdict.ts events.ts approvals.ts retrieval.ts policy.ts evaluation.ts key.ts

           time.ts normalise.ts select.ts scope.ts anchor.ts classify.ts rule.ts issue.ts

           merge.ts index.ts

      test/ fixtures/ *.test.ts

forge-app/                    Forge functions

      src/retrieval/          Hari. adapters.ts, retrieve.ts, investigate.ts

      src/store/              Hari. kvsStore.ts

      src/auth/               Laiba. authorize.ts

      src/resolvers/          Laiba. index.ts: investigate, listFindings, listPolicies,

                                 publishPolicy, retirePolicy, siteMetadata

      src/policy/             Tanay. policy.schema.json, validate.ts, publish.ts, seeds/

      src/rovo/               Tanay. action.ts

      src/index.ts            Laiba. exports the resolver and the Rovo handler

ui/                           Laiba. React + Vite Custom UI: Investigate, Findings, Policies

poc/                          Hari and Tanay. One script and results/<TEST>.md per test

docs/                         blueprint.md, status.md, decisions/, judge-guide.md, demo-seed.md

Developer                        Owns                                      Main responsibilities
Bharath (lead)
                                 packages/engine , all fixtures; scope     Contracts, normalise , version
Hari                             decisions                                 selection, scope, then rules and the
Laiba                                                                      boundary fixtures; final acceptance of
Tanay                                                                      the judge’s path

                                 Retrieval and storage                     POCs A1, B1 and B4 on the dev site;
                                                                           then the adapters, kvsStore and

                                                                           investigate

                                 Authorization, resolvers, UI              POC D3; then authorize.ts , the

                                                                           investigate resolver and the
                                                                           Investigate screen

                                 Policy service, Rovo, manifest, CI,       Repository, CI, dev site setup, POC E1;
                                 release                                   then the policy schema and publish

Import rules. forge-app may import the engine’s pure functions (for example , parseJiraTimestamp
, evaluateIssue , mergeEvaluation currentRows ). The engine never imports . forge-app The UI talks to the
backend only through @forge/bridge invoke .

5 Verdicts and reason codes

Every evaluation carries one of four verdicts and exactly one reason code from the closed table below.
packages/engine/src/verdict.ts is the only place codes are defined. The UI text, the Rovo text and the
tests all read from it.

Verdict                          Plain meaning                             Needs
COMPLIANT                        A qualifying approval was clearly
NON_COMPLIANT                    complete in time                          One approved cycle with the right
                                 A rule was clearly broken                 name and clearly ordered times
INCONCLUSIVE
                                 ProofLine cannot tell, and says why       Every approval page read, the request
                                                                           unchanged during the read, and a
                                                                           visible cause

                                                                           Nothing: it is the safe default
                                                                           whenever evidence is missing,
                                                                           unreadable, ambiguous or still open

                                                                                                                    7
Verdict                        Plain meaning                       Needs
NOT_APPLICABLE
                               The rule did not apply, or no rule  Scope or policy history that shows it.
                               existed then                        Returned to the caller, never stored

5.1 The 25 reason codes                                            Evidence required

Reason code                    Verdict                             An approved cycle with the rule’s
                               COMPLIANT                           approvalName , completed more than
APPROVED_BEFORE_GATE                                               ε before the gate; anchor satisfied if
                                                                   the rule has one
APPROVED_WITHIN_WINDOW         COMPLIANT
                                                                   Rule has windowMs ; approved cycle
GATE_BEFORE_APPROVAL           NON_COMPLIANT                       completed more than ε after the gate
                                                                   and more than ε before the deadline
APPROVAL_NOT_COMPLETED_AT_GATE NON_COMPLIANT
                                                                   Approvals COMPLETE and stable;
APPROVED_AFTER_WINDOW          NON_COMPLIANT                       approved cycle completed more than
                                                                   ε after the gate; rule has no window
WINDOW_EXPIRED_WITHOUT_APPROVAL NON_COMPLIANT
                                                                   Approvals COMPLETE and stable; the
APPROVAL_PREDATES_ANCHOR       NON_COMPLIANT                       named cycle exists but is pending or
                                                                   declined; rule has no window
ANCHOR_NEVER_OCCURRED          NON_COMPLIANT
                                                                   Approvals COMPLETE and stable;
APPROVAL_ABSENT_UNPROVEN       INCONCLUSIVE                        approved cycle completed more than
                                                                   ε after the deadline
APPROVAL_UNREADABLE            INCONCLUSIVE
                                                                   Approvals COMPLETE and stable;
APPROVAL_RETRIEVAL_INCOMPLETE  INCONCLUSIVE                        named cycle pending or declined;
                                                                   now is past deadline + ε
CHANGELOG_INCOMPLETE           INCONCLUSIVE
                                                                   Approvals COMPLETE and stable;
ANCHOR_UNOBSERVABLE            INCONCLUSIVE                        anchor found; every approved cycle
                                                                   completed more than ε before the
ORDERING_AMBIGUOUS             INCONCLUSIVE                        anchor

                                                                   Approvals COMPLETE and stable;
                                                                   changelog COMPLETE and initial
                                                                   status known; no anchor status
                                                                   entered at or before the gate

                                                                   Approvals COMPLETE and stable, and
                                                                   no cycle with the name. An empty list
                                                                   now does not prove none ever existed

                                                                   401, 403 or 404, an app-access
                                                                   block, or an unrecognised

                                                                   finalDecision

                                                                   An approvals page failed, or the page
                                                                   loop stopped early

                                                                   A changelog page failed, or the loop
                                                                   stopped early

                                                                   Rule has an anchor that is neither
                                                                   provably found nor provably never
                                                                   entered

                                                                   Two compared times differ by no
                                                                   more than ε

                                                                                                           8
Reason code                     Verdict         Evidence required
                                INCONCLUSIVE
TIMESTAMP_MISSING                               An approved cycle with no usable

GATE_TIME_UNKNOWN               INCONCLUSIVE    completedDate

INITIAL_STATUS_UNKNOWN          INCONCLUSIVE    The gate time is unknown, so no
                                                policy version is chosen
SCOPE_UNRESOLVABLE              INCONCLUSIVE
                                                The status the request was created in
WINDOW_OPEN                     INCONCLUSIVE    cannot be proved

UNSCANNABLE                     INCONCLUSIVE    Project or issue type at gate time
                                                cannot be reconstructed
SCAN_PARTIAL                    INCONCLUSIVE
                                                The emergency window has not
DATA_CHANGED_DURING_READ        INCONCLUSIVE    closed yet; reevaluateAtMs is set

OUT_OF_SCOPE                    NOT_APPLICABLE  Reserved for the scheduled scan: the
NO_POLICY_VERSION_AT_GATE_TIME  NOT_APPLICABLE  issue read failed

NO_GATE_EVENT                   NOT_APPLICABLE  Reserved for the scheduled scan: the
                                                time budget ended mid-issue

                                                The issue’s updated value changed
                                                between the start and end of the read

                                                Scope at gate time excludes the issue

                                                No version of the policy existed at
                                                gate time: an uncovered gate

                                                Changelog complete and stable; the
                                                issue never entered a gated status

The split is 2 COMPLIANT, 6 NON_COMPLIANT, 14 INCONCLUSIVE and 3 NOT_APPLICABLE. ε is the
effective tolerance: max(policy.clockToleranceMs, config.observedSkewMs) in milliseconds.

5.2 Eight rules the engine never breaks

    1. Pending or declined is not absent. A named cycle that exists but is not approved can prove a
      violation. No cycle at all gives . APPROVAL_ABSENT_UNPROVEN

    2. An empty answer never means “never existed”. Absence is always INCONCLUSIVE.
    3. Permission failure is not non-compliance. No NON_COMPLIANT code, ANCHOR_NEVER_OCCURRED

      included, is reachable unless approvals are COMPLETE and the read is stable.
    4. An incomplete read never produces COMPLIANT by default. COMPLIANT needs a qualifying

      observed cycle.
    5. No word “bypass”. The UI says “No approval observable at this gate”.
    6. An uncovered gate is NOT_APPLICABLE, listed separately and never counted as compliant.
    7. A late approval cannot repair a violation after the window ends.
    8. An unobservable required anchor never becomes optional. It is checked before any approval is

      considered.

5.3 Finality

COMPLIANT and NON_COMPLIANT rows are final. A later INCONCLUSIVE read never replaces them. If a
later read gives a different final verdict, the first row is kept and a drift note is added. Finality holds
within one engine version: ENGINE_VERSION is raised on every rule change, and a row written by a newer
engine replaces an older engine’s row while keeping the old result in . supersedes

                                                                                                             9
6 The engine: timeline, policy selection and
judgement

The engine is a pure function. The same EvaluationInput always returns the same , InvestigationResult
and nothing in packages/engine reads a clock, the network or storage. The current time arrives as
nowMs . Module responsibilities are listed in Appendix A.

6.1 Step 1. Build the timeline ( normalise )

Changelog items, all                                                     Issue fields: created,
          pages                                                          status, project, type,

                                                                                 updated

                                                                                      normalise()

                                                                         Changelog complete?

                                                        yes

                                                       Any status item?                                  no

                                                                                      yes, from missing

                                         no             yes, with from

                            Initial status = current   Initial status = first item's               Initial values UNKNOWN
                                      status                        from

 One event per status,               Synthesise                                               Pseudo-gate rows:
    project, type item         STATUS_ENTERED                                         INITIAL_STATUS_UNKNOWN
             id =           origin INITIAL, at created
                                                                                       or GATE_TIME_UNKNOWN
issueId:cl:historyId:index

                            Merge by id, sort by time
                                       then seq

                                                                   Timeline

                       How the timeline is rebuilt from the issue fields and the changelog.

Every changelog item becomes an event with a deterministic id <issueId>:cl:<historyId>:
. <itemIndex>
Creation becomes a synthetic STATUS_ENTERED event with id , <issueId>:initial-status at
fields.created . A request created directly in Implementing has no status item in the changelog,
and this event makes sure that gate is not missed.

                                                                                                                           10
      The initial status is the from of the first status item. If the issue never changed status, it is the
      current status. If it cannot be proved, the result is , INITIAL_STATUS_UNKNOWN never a guess.
       parseJiraTimestamp accepts Z , +HH:MM and +HHMM , and rejects impossible dates. Anything
      unparseable is null , never a guess.

6.2 Step 2. Pick the policy version for each gate

For every gate event and every policy, selectVersion picks the newest version whose effectiveFromMs +
skew is at or before the gate time. A null gate time returns , UNRESOLVED so the evaluation is
GATE_TIME_UNKNOWN with version null . The latest version is never chosen by default. A retired version, or
no version, means an uncovered gate (NOT_APPLICABLE).

Gate Oct 15            No version yet
                    NOT_APPLICABLE

v1 published Nov 1  Gate Nov 20
                    judged by v1

v2 published Dec 1  Gate Dec 3
                    judged by v2

Gate time unknown        INCONCLUSIVE
                    GATE_TIME_UNKNOWN

                            never 'latest'

                                             Which policy version judges which gate.

6.3 Step 3. Scope at gate time

Project and issue type are reconstructed as they were at the gate, from the initial values and the
PROJECT_CHANGED and ISSUETYPE_CHANGED events. Out of scope gives . OUT_OF_SCOPE Unknown gives
. SCOPE_UNRESOLVABLE

                                                                                                             11
6.4 Step 4. Anchor lookup (optional, three states)

An anchor is an earlier status the approval must follow, for example “Risk assessed”. The lookup is
FOUND (latest entry before the gate), NEVER (only provable from a complete changelog with a known
initial status) or UNOBSERVABLE (anything else, including any incomplete changelog).

6.5 Step 5. One comparison function

classifyApproval(completedMs, gateMs, windowMs, anchorMs, ε) compares in UTC milliseconds. A
difference within ε of the anchor, the gate or the deadline is AMBIGUOUS. Otherwise the result is
BEFORE_GATE, WITHIN_WINDOW, AFTER_GATE_NO_WINDOW, AFTER_WINDOW or PREDATES_ANCHOR.
With ε = 0, equality is ambiguous and every other case is strict.

                                                                                                                            12
6.6 Step 6. Decide

                Gate event

Gate time known?

no                 yes

     INCONCLUSIVE  Policy version in force?
GATE_TIME_UNKNOWN

                   none or retired                  found

                                  NOT_APPLICABLE    In scope at gate time?
                   NO_POLICY_VERSION_AT_GATE_TIME

                                             out                       unknown                               in

                                    NOT_APPLICABLE        INCONCLUSIVE                        Rule has anchor?
                                     OUT_OF_SCOPE   SCOPE_UNRESOLVABLE

                                                           unobservable                       none or found      never

                                                            INCONCLUSIVE                      Approvals readable?
                                                    ANCHOR_UNOBSERVABLE

                   failed                           yes, anchor never                                                                                                                yes

                          INCONCLUSIVE             Approvals complete and                                               Classify approved cycles
                   APPROVAL_UNREADABLE                     read stable?

                                             yes                            no                before gate / in window   within tolerance band                                             none qualifies

                                    NON_COMPLIANT                         INCONCLUSIVE        COMPLIANT                       INCONCLUSIVE                                                Window still open?
                           ANCHOR_NEVER_OCCURRED                       incomplete or changed                            ORDERING_AMBIGUOUS

                                                                                                                                                                                     yes                            no

                                                                                                                        INCONCLUSIVE                                                      Approvals complete and
                                                                                                                        WINDOW_OPEN                                                               read stable?

                                                                                                                                                                           no             late, pending, declined,                     no cycle at all
                                                                                                                                                                                              predates anchor
                                                                                                                                                                  INCONCLUSIVE                                                       INCONCLUSIVE
                                                                                                                                                              incomplete or changed         NON_COMPLIANT               APPROVAL_ABSENT_UNPROVEN

                                                    The decision path for one rule at one gate.

6.7 Step 7. Roll up

An investigation’s headline is NON_COMPLIANT if any evaluation is NON_COMPLIANT. Otherwise it is
INCONCLUSIVE if any evaluation is, then COMPLIANT, then NOT_APPLICABLE. Two policies giving
different final verdicts on one gate are listed as a disagreement, computed at read time and not stored.

                                                                                                                                                                                                                                                        13
6.8 Worked examples (rule: CAB approval before Implementing, ε = 1 s, all
times UTC)

#  Story                       Key times              Verdict       Reason code

1  Normal path                 CAB approved           COMPLIANT     APPROVED_BEFORE_GATE

                               10:30; enters

                               Implementing 11:00

2  Approved after Enters                              NON_COMPLIANT GATE_BEFORE_APPROVAL

   the gate                    Implementing

                               11:00; CAB

                               approved 11:20

3  Approval never Enters                              NON_COMPLIANT APPROVAL_NOT_COMPLETED_AT_GATE

   finished                    Implementing

                               11:00; approval still

                               pending, all pages

                               read

4  Nothing visible Enters                             INCONCLUSIVE  APPROVAL_ABSENT_UNPROVEN

                               Implementing

                               11:00; approvals

                               list empty

5  Created in the Created in                          NON_COMPLIANT GATE_BEFORE_APPROVAL

   gate                        Implementing

                               09:00; CAB

                               approved 09:40

6  Approvals                   Approvals call         INCONCLUSIVE  APPROVAL_UNREADABLE

   unreadable                  returns 403 for the

                               app and the user

7  History                     First changelog INCONCLUSIVE         INITIAL_STATUS_UNKNOWN

   incomplete                  page fails; the

                               policy counts

                               creation in a gate

8  Same time                   Enters                 INCONCLUSIVE  ORDERING_AMBIGUOUS

                               Implementing

                               11:00:00.000; CAB

                               approved

                               11:00:00.000

Emergency window, 24 hours, gate Monday 11:00:00:

Approval completed             Now                                  Result
Monday 10:30                   any                                  COMPLIANT,
                               any
Monday 11:00:00.500            any                                  APPROVED_BEFORE_GATE
                               any
Monday 15:00                   after the deadline                   INCONCLUSIVE,

Tuesday 11:00:00, exactly the                                       ORDERING_AMBIGUOUS
deadline
Tuesday 12:00                                                       COMPLIANT,

                                                                    APPROVED_WITHIN_WINDOW

                                                                    INCONCLUSIVE,

                                                                    ORDERING_AMBIGUOUS

                                                                    NON_COMPLIANT,

                                                                    APPROVED_AFTER_WINDOW

                                                                                                    14
Approval completed            Now                                    Result
none yet                      Monday 16:00                           INCONCLUSIVE, WINDOW_OPEN , re-
none, approval pending        Tuesday 12:00                          checked after the deadline
                                                                     NON_COMPLIANT,
no approval at all            Tuesday 12:00
                                                                     WINDOW_EXPIRED_WITHOUT_APPROVAL

                                                                     INCONCLUSIVE,

                                                                     APPROVAL_ABSENT_UNPROVEN

7 Policies, versions and seed policies

A policy is a small JSON document that says which requests it covers, which statuses are gates and
which approval is required. Every edit publishes a new immutable version, and each gate is judged by
the version that was in force at that moment.

7.1 Policy fields

Field                         Meaning                                Example

policyId                      Stable identity across versions, ^[a- standard-change
name
status                        z][a-z0-9-]{2,40}$
clockToleranceMs
scope.projectIds              Display name                           Standard change
scope.issueTypeIds
rules[].ruleId                ACTIVE or RETIRED                      ACTIVE
rules[].gateStatusIds
rules[].includeInitialStatus  Ambiguity band, 0 to 300,000 ms        1000
rules[].approvalName
rules[].windowMs              Projects covered, numeric ids, at least ["10010"]
                              one
rules[].anchor
                              Issue types covered; empty means       ["10041"]
                              any

                              Unique inside the version              cab-before-implement

                              Statuses that require the approval, by ["10301"]
                              id, never by name

                              Whether creation directly in a gate    true

                              counts as a gate

                              Exact JSM approval name, as Jira       CAB approval
                              returns it

                              null : approval before the gate. A     null or 86400000
                              number: allowed window after the
                              gate (1 minute to 30 days)

                              Optional { kind:                       {"statusIds":["10201"]}
                              "STATUS_ENTERED", statusIds } :
                              approval must follow the latest entry
                              into these statuses

Server-assigned fields ( version , hash , , publishedAtMs ) effectiveFromMs are never accepted from a draft.

                                                                                                      15
7.2 Publish-time checks

#                        Check                                    On failure

P1                       Draft validates against the JSON         Rejected with the JSON path

                         Schema built from the policy field

                         table, no extra fields

P2                       ruleId values are unique within the Rejected

                         draft

P3                       No anchor status id is also a gate       Rejected

                         status id of the same rule

P4                       No two rules share a (gate status id, Rejected as a conflict

                         approvalName ) pair

P5                       version = highest stored version + 1, A concurrent publisher re-reads and

                         created once only                        retries once, then reports a conflict

P6                       publishedAtMs and                        A draft carrying either field fails P1

                         effectiveFromMs are the same

                         server time; never back-dated; a

                         published version is never edited or

                         deleted

P7                       A RETIRED draft may have rules: None

                         [] ; from then on the policy selects as

                         uncovered

P8                       Warning: a windowMs no more than Publish succeeds with a warning

                         twice the effective tolerance makes

                         every in-window approval ambiguous

Retiring publishes a new RETIRED version with the next number. Earlier rows are never touched, and
gates before that time are still judged by the version in force then. Every stored result keeps the version
number and a SHA-256 hash of the exact policy text.

7.3 The policy screen

One screen lists policies and their versions, shows a version, and creates the next version from a form.
The form uses pickers, so nobody types numeric ids:

      Projects, issue types and statuses come from GET , /rest/api/3/project /rest/api/3/issuetype and
       , /rest/api/3/status all under . read:jira-work
      Approval names come from approvals ProofLine has already read on investigated requests, plus
      free text.
      Validation messages name the field and the check (P1 to P8).

7.4 Seed policies ( ) forge-app/src/policy/seeds/

The demo site loads these three with the seed loader. Ids are filled in from the site by the pickers or the
judge guide.

1000,  { "policyId": "standard-change", "name": "Standard change", "status": "ACTIVE", "clockToleranceMs":

          "scope": { "projectIds": ["<CHG project id>"], "issueTypeIds": ["<Change type id>"] },
          "rules": [{ "ruleId": "cab-before-implement", "display": "CAB approval before Implementing",

              "gateStatusIds": ["<Implementing id>"], "includeInitialStatus": true,
              "approvalName": "<approval name from A1>", "windowMs": null }] }

                                                                                                             16
1000,  { "policyId": "normal-change", "name": "Normal change", "status": "ACTIVE", "clockToleranceMs":

          "scope": { "projectIds": ["<CHG project id>"], "issueTypeIds": ["<Change type id>"] },
          "rules": [{ "ruleId": "cab-after-risk", "display": "CAB approval after risk assessment",

              "gateStatusIds": ["<Implementing id>"], "includeInitialStatus": true,
              "approvalName": "<approval name from A1>", "windowMs": null,
              "anchor": { "kind": "STATUS_ENTERED", "statusIds": ["<Risk assessed id>"] } }] }

                 { "policyId": "emergency-change", "name": "Emergency change", "status": "ACTIVE",
  "clockToleranceMs": 2000,

                     "scope": { "projectIds": ["<CHG project id>"], "issueTypeIds": ["<Emergency type id>"] },
                     "rules": [{ "ruleId": "ecab-within-window", "display": "ECAB approval within the window",

                         "gateStatusIds": ["<Implementing id>"], "includeInitialStatus": true,
                         "approvalName": "<ECAB approval name>", "windowMs": 86400000 }] }

For the live demo, the emergency policy uses a short window such as windowMs: 120000 , so the window
can close on camera.

8 Retrieval, storage and idempotence

Retrieval reads everything or says it did not. Storage never duplicates a result and never lets a weaker
result replace a final one.

8.1 Retrieval ( forge-app/src/retrieval , Hari)

Source Endpoint                                              Paging        Fields used

Issue      GET /rest/api/3/issue/{key}?                      none          id , key , fields.created ,
           fields=created,updated,status,project,issuetype                 updated , status.id ,
                                                                           project.id , issuetype.id

Approvals  GET                                               start ,       id , name , finalDecision ,
           /rest/servicedeskapi/request/{issueId}/approval?  limit ,       approvers[] ,
           start=&limit=50                                                 createdDate.epochMillis ,
                                                             isLastPage
                                                                           completedDate.epochMillis

Changelog GET /rest/api/3/issue/{issueId}/changelog?         startAt ,     values[].id , created ,
                                                             maxResults ,  items[].field , from , to ,
                   startAt=&maxResults=100                   isLast ; at   fromString , toString
                                                             most 20
                                                             pages

Stability Issue again, fields=updated                        none          updated

       Completeness. Each source reports COMPLETE (last page read, nothing failed), PARTIAL or
       FAILED, with a list of failures. The failure kinds are HTTP, NETWORK, APP_ACCESS_BLOCKED (401,

       403 or 404 while acting as the app), SCHEMA (unexpected shape) and BUDGET (time ran out).
       Stability. updated is read before and after. A change, or a missing value, marks the read unstable.
       Identity. Reads use asApp() . Only if the app is blind (APP_ACCESS_BLOCKED) and the user has

       just passed both probes does the read repeat with . asUser()
       Budget. An on-demand investigation has 20 seconds. Running out gives PARTIAL, never a guess.
       The bulk changelog endpoint is not used. A public Atlassian issue reports duplicated results
       depending on . maxResults

                                                                                                                17
8.2 Storage ( , Hari) forge-app/src/store/kvsStore.ts

Store                  Key                             Contents
Entity policy-version
Entity evaluation      <policyId>#<version>            Every published version, never edited.
                                                       Indexed by policy and by a constant
KVS key config:engine  SHA-256 of [issueId, policyId,  bucket for “list all”

                       policyVersion, ruleId,          One row per result, with verdict,
                       gateEventId]                    reason, evidence, the policy version
                                                       and hash used, and the engine
                       n/a                             version. Indexed by issue

                                                       { observedSkewMs } , measured by
                                                       POC A7, default 2,000

Platform facts that shape storage.

      An entity integer is 32-bit, so every epoch-millisecond attribute is declared float .
      Every query() must name a declared index.
       any attributes cannot be indexed.
      A transaction holds at most 25 operations.
      Only a conflict (create-once key exists, or a transaction check failed) is an expected outcome.
      Every other storage error is rethrown, never swallowed.

                                                                                                       18
8.3 The merge rule for one key

                                                          Incoming evaluation
                                                                 (same key)

Existing row?

no                                                                             yes

CREATE                Different engine version?

incoming newer                                                                 incoming older        same

REPLACE, keep old in                                                           KEEP                  Existing row final?
       supersedes

    yes, incoming final and                                                          yes, otherwise                       no
             different

        KEEP + drift record                                                                    KEEP       Incoming read newer?

                                                                                                     yes                        no

                                                                                                     REPLACE                  KEEP (stale writer)

                                       How an incoming result is merged with a stored one.

currentRows() hides rows on the <issueId>:history pseudo-gate once a newer row on a real gate exists
for the same policy. Rows are never deleted.

9 Security and authorization

ProofLine shows a result only if Jira itself lets the person see that request and its approvals. It proves
this by calling Jira as that person, and it never trusts an account id from a screen, a payload or an AI
model.

9.1 The one rule: probeVisibility

Two asUser() GET requests: the issue with , fields=summary and its approvals with limit=1 . Both must
return 200. The account id in the Forge context is read only to learn whether an identity exists, and for
logs.

                                                                                                                                                   19
                          Custom UI                                       Resolver                                       Jira / JSM APIs  Engine                                                Storage

Jira user  Enter CHG-123

      1

                          invoke investigate { issueKey } only

                             2

                                                    accountType licensed? key
                                                           matches pattern?

                                                                                    3

          alt                                                             asUser GET issue?fields=summary

          Verdict, reason, evidence links                                    4

                                                              14             asUser GET approval?limit=1

                                                                             5

                                                                                        [either probe not 200]

                                                                  Denied, no data

                                                                                                          6

                                                                                                             [both 200]

                                                                  Result  asApp GET issue, approval pages,
                                                                                      changelog pages

                                                                             7

                                                                          asApp GET issue updated (stability)

                                                                             8

                                                                                                                       list policy versions, read config

                                                                             9

                                                                                                   evaluateIssue(input, nowMs)

                                                                            10

                                                                                                          InvestigationResult

                                                                                                                                                                                            11

                                                                                                                           upsertEvaluation per row

                                                                            12

                                                                            13

                                                                          Custom UI security sequence.

9.2 Fail-closed matrix (Custom UI)

Condition                                                         Message shown                                                           Data returned
accountType missing or not                                                                                                                none
                                                                  ProofLine is available to licensed Jira
licensed                                                          users.                                                                  none

Key fails the pattern ^[A-Z][A-Z0-                                Enter a work item key such as CHG-                                      none
                                                                  123.                                                                    none
9_]+-\d{1,9}$
                                                                  You can’t view this request in Jira.                                    none
Issue probe returns 401, 403 or 404                                                                                                       verdict, reasons, evidence
Approvals probe returns 401, 403 or                               You can’t view approvals on this
404                                                               request, or it is not a service request.
Probe throws, 429 or 5xx
Both probes pass                                                  Couldn’t verify access. Try again.

                                                                  Investigation result

9.3 Decisions

Decision                                                                                                     Reason

Access is decided only by probeVisibility                                                                    A forged or wrong id cannot widen access

The UI requires accountType === 'licensed'                                                                   User types for which asUser() is unsupported fail closed

No impersonation, no asUser(accountId) , no                                                                  On-demand work needs only the caller’s own session
impersonation scopes

The findings list shows only issues the viewer can browse, Stored results never leak across users
checked with chunked asUser JQL id in (...) at read
time; detail still needs both probes

                                                                                                                                                                                                         20
Decision                                                                     Reason
Results are never cached across users                                        Each response is built for the caller
The Rovo action is read-only and minimal                                     A model-driven path must not write or leak

9.4 Residual risks, stated openly

Risk                                                                         Mitigation

A list row shows a headline for an issue the user can                        The list shows key and headline only; detail needs both
browse but whose approvals they cannot read                                  probes

A Rovo agent started by an Automation rule may act as the The Rovo summary is minimal; no principal means

rule’s connection user                                                       navigator only (POC D5 records the behaviour)

Forge says context values are not guaranteed secure for Access never depends on them
authorization

10 Rovo agent

A read-only agent answers “Is CHG-123 compliant?” with a short summary for users it can verify, and
with a link to ProofLine otherwise. It gives users a second, conversational way to reach the same
verified result.

                        Rovo agent                                Rovo action                            Jira / JSM APIs                      Storage

      User in Rovo chat

                      Is CHG-123 compliant?

                     1

                                                action payload { issueKey }                              [no context.principal]

                                             2

                                             alt

                                             NAVIGATOR: link to ProofLine, no

                                                                data

                                                                                                      3

                                                                                                         [principal present]

                                                                             asUser probes (issue, approvals)

                                                                              4

                                                             alt             [a probe fails or asUser unsupported]

                                             NAVIGATOR with reason, no data                              [both 200]
                                                                                                              evaluations newer than 10 min?
                                                                                                     5
                                                                                                         [stale or missing]
                                                                                                     6

                                                                                        opt

                                                                                                     asApp read and evaluate (20 s
                                                                                                                    budget)

                                                                                                                 7

                                                             SUMMARY: headline, up to 5
                                                                    reason codes, link

                                                                                                                 8

      Answer plus link to ProofLine

                                                          9

                                                                  Rovo security sequence.

                                                                                                                                                       21
Tier                                   When                                  Content
Navigator                                                                    A link to the ProofLine page; no
                                       Always available; the only answer     verdict, no case data
Summary                                when no principal arrives, a probe
                                       fails, or asUser() is unsupported in  Issue key, headline verdict, up to five
                                       the action                            evaluations (rule label, reason code,
                                                                             gate time), link. Never approver
                                       principal present and both probes     identities, comments or cross-issue
                                       return 200                            lists

The model may supply an issue key only. Anything else it supplies is ignored. The summary tier stays off
until POC tests D1 and D2 pass.

11 Forge manifest, modules, scopes and storage
entities

One manifest, owned by Tanay. Other developers request manifest changes in their pull request, and
Tanay applies them. Module names follow the Forge manifest reference. Lines marked verify are
confirmed when forge lint first runs.

app:

           id: ari:cloud:ecosystem::app/<generated by forge create>

           runtime:

           name: nodejs22.x                    # use the runtime forge create generates (verify)

           storage:

           entities:

           - name: policy-version

           attributes:

           bucket:                { type: string } # always 'all'

           policyId:              { type: string }

           version:               { type: integer } # small counter

           effectiveFromMs: { type: float } # epoch ms does not fit a 32-bit integer

           doc:                   { type: any }

           indexes:

           - name: by-policy

                     partition: [policyId]

                     range: [version]

           - name: by-bucket

                     partition: [bucket]

                     range: [effectiveFromMs]

           - name: evaluation

           attributes:

           issueId:            { type: string }

           policyId:           { type: string }

           verdict:            { type: string }

           final:              { type: boolean }

           retrievedAtMs: { type: float }           # epoch ms

           doc:                { type: any }

           indexes:

           - name: by-issue

                     partition: [issueId]

                     range: [retrievedAtMs]

modules:
   jira:globalPage:
       - key: proofline-page
          title: ProofLine
          resource: main
          resolver:
              function: resolver
   rovo:agent:

                                                                                                                      22
              - key: proofline-agent
                  name: ProofLine
                  description: Checks whether a change request's approval was complete before work started.
                  prompt: >
                     You answer whether a Jira Service Management change request was approved before
                     it entered a gated status. Always call check-change-compliance with the issue key.
                     Report only what the action returns. Never guess a verdict.
                  actions:
                     - check-change-compliance

           action:
              - key: check-change-compliance
                  name: Check change compliance
                  function: rovo-action
                  actionVerb: GET
                  description: Returns ProofLine's verdict summary or a link for one change request.
                  inputs:
                     issueKey:
                         title: Issue key
                         type: string
                         required: true
                         description: The work item key, for example CHG-123.

           function:
              - key: resolver
                  handler: index.resolver
              - key: rovo-action
                  handler: index.rovoAction

           resources:
              - key: main
                  path: packages/ui/dist

           permissions:                       # issue, changelog, search, project, issue type, status
              scopes:                         # JSM approvals
                  - read:jira-work            # entities and KVS
                  - read:servicedesk-request
                  - storage:app

No write scope and no impersonation scope is requested. The scheduled scan’s modules are listed in
Appendix B and are not in the MVP manifest.

Scope                                        Why                                                        Used by
                                                                                                        Retrieval, authorization, policy pickers
read:jira-work                               Read issue fields, changelog, JQL
                                             search for the list, projects, issue                       Retrieval, authorization
read:servicedesk-request                     types, statuses                                            Store
storage:app
                                             Read JSM request approvals

                                             Custom entities and KVS

12 Forge for first-timers: the daily loop

Every developer first deploys and sees a stub page. After that, the loop is edit, deploy to your own
environment, and watch the logs.

           forge lint  forge deploy -e devN   forge install -e devN (first  forge tunnel -e devN (live  Open ProofLine in Jira
                                               time, or --upgrade after                 reload)

                                                     scope change)

Edit code                                                                                                                       forge logs -e devN

                                              The Forge development loop.

                                                                                                                                                    23
12.1 One-time setup

    1. Site. Tanay creates a free Atlassian Cloud developer site with Jira Service Management and Rovo
      turned on, then invites the other three as site admins.

    2. CLI. Everyone installs Node 22 and the Forge CLI with npm install -g . @forge/cli
    3. Login. Everyone creates an API token at id.atlassian.com and runs forge login .
    4. App. Tanay runs forge create with a Jira Custom UI global page template, commits it, and pushes

      the repository.
    5. Environments. Each developer creates their own development environment, named after

      themselves ( bharath , hari , laiba , tanay ), with forge environments create (verify flags), so four
      deploys never overwrite each other.
    6. Deploy and install. Each developer runs forge deploy -e <your-name> , then forge install -e
      . <your-name> --site <site>.atlassian.net --product jira

12.2 Daily commands

Task                                            Command
Check the manifest
Deploy your code                                forge lint
Live reload while coding
Read function logs                              forge deploy -e <your-name>
After a scope change
                                                forge tunnel -e <your-name>
Build the UI
                                                forge logs -e <your-name>

                                                forge deploy -e <your-name> , then forge install -

                                                -upgrade -e <your-name>

                                                npm run build -w packages/ui (output
                                                packages/ui/dist )

12.3 Environments

Environment                     Who deploys     From
bharath , hari , laiba , tanay  Each developer
                                Tanay           Their branch
staging                         Tanay only
production                                      main , shared integration testing

                                                The tagged release; judges install this
                                                one

Distribution. The tagged build is deployed to production , and the developer console’s sharing settings

produce an installation link. Judges install ProofLine from that link, and docs/judge-guide.md walks them
through the site setup in section 14. The production app and the link stay unchanged while it is being
judged.

13 Verification tests and fixtures

A verification test is a small experiment on the real site that settles one platform unknown. Each result
is saved in poc/results/<TEST>.md with the raw response, a pass or fail, and the date. Five tests carry
the design. The others switch a feature on or off, or protect correctness.

                                                                                                           24
13.1 The five load-bearing tests

Test                          Question                        Pass                         If it fails
A1 Approvals readable
(Hari)                        Can the app, or failing that    App gets 200 on CHG-1 to     App blind but user works:
                              the user, read pending,         CHG-3 and decodes three      read as the user. Both blind:
B1 Changelog shape (Hari)     approved and declined           decisions. Record the exact  the design cannot work
                              approvals through               approval name
B4 Initial gate (Hari with    requestJira ?
Bharath)                                                      Every status item has ids;   Labels only: resolve names
                              Do status items carry from      every created parses         to ids through a status
D3 asUser() in the            and to ids and parseable                                     lookup. No usable status
resolver (Laiba)              created times?                  Fixtures AT-INIT-1 to AT-    data: the design cannot
E1 Fresh install (Tanay with                                  INIT-6 pass, and live on     work
a second developer)           Is creation directly in a       CHG-9
                              gated status found exactly                                   Creation appears as a
                              once?                           User A gets 200 and 200;     status item with null from :
                                                              user B (no browse) gets      drop it and take its to as
                              Do user-identity probes         404 and sees no data         the initial status (one line in
                              work in a Custom UI             Install works; one row per   normalise )
                              resolver?                       entity written and read
                                                              back; done in 30 minutes     No fallback: authorization
                              Does the app install on a       from the README              depends on it
                              fresh site, with entities that
                              accept a real epoch-ms                                       Indexes rejected: KVS keys
                              row?
                                                                                           eval:<issueId>:<key>

                                                                                           with prefix queries

13.2 Feature tests

Group                         Tests                                    What they decide
A: approvals
                              A2 no approvals (build blocker), A3      Demo script choices;
B: history and search                                                  observedSkewMs from A7
C: engine fixtures            bypassed or cancelled approval, A4
D: identity                   several cycles, A5 retention after
E: storage
                              reopen, A6 no snapshot code (build
                              blocker), A7 clock difference

                              B2 changelog paging, with an injected Long histories; the findings list

                              failure giving PARTIAL; B3 search
                              paging

                              C1 policy change between events          Engine correctness
                              (build blocker), C2 missing and equal
                              times (build blocker), C3 emergency
                              windows (build blocker)

                              D1 Rovo principal, D2 asUser() in the    Rovo summary tier; leak checks
                              action, D4 restricted visibility (build
                              blocker), D5 Automation-invoked
                              agent (observational)

                              E2 concurrent writes give one row per isConflict codes; write path

                              key; a final row is never replaced; the
                              conflict error codes are recorded

Build blockers. A2, A6, C1, C2, C3 and D4 must pass before the code that depends on them is merged.

                                                                                                                            25
Fixture tolerance. C2 and C3 fixtures set clockToleranceMs: 1000 and observedSkewMs: 0 , so ε is exactly
1,000 ms. The production default of 2,000 ms is not used in fixtures.

13.3 Boundary fixtures (G = gate, D = G + 24 h, ε = 1,000 ms)

#   Approval completed      Rule and now          Required result

1   G − 5,000               any                   APPROVED_BEFORE_GATE

2   G − 1,001               any                   APPROVED_BEFORE_GATE

3   G − 1,000               any                   ORDERING_AMBIGUOUS

4   G                       any                   ORDERING_AMBIGUOUS

5   G + 1,000               any                   ORDERING_AMBIGUOUS

6   G + 1,001               window                APPROVED_WITHIN_WINDOW

7   G + 1,001               no window             GATE_BEFORE_APPROVAL

8   D − 1,001               window                APPROVED_WITHIN_WINDOW

9   D − 1,000, D, D + 1,000 window                ORDERING_AMBIGUOUS

10  D + 1,001               window                APPROVED_AFTER_WINDOW

11  D + 1,001               window, approvals     APPROVAL_RETRIEVAL_INCOMPLETE

                            PARTIAL

12  none; cycle pending     window, now = D +     WINDOW_OPEN , re-evaluate at D +

                            1,000                 1,001

13  none; cycle pending     window, now = D + 1,001 WINDOW_EXPIRED_WITHOUT_APPROVAL

14  no cycle                window, now = D + 1,001 APPROVAL_ABSENT_UNPROVEN

15  none; cycle pending     no window, now = G + ORDERING_AMBIGUOUS

                            1,000

16  none; cycle pending     no window, now = G +  APPROVAL_NOT_COMPLETED_AT_GATE

                            1,001

17  approved, no            any                   TIMESTAMP_MISSING

    completedDate

18  ε = 0: G, G − 1, G + 1  no window             ORDERING_AMBIGUOUS ,

                                                  APPROVED_BEFORE_GATE ,

                                                  GATE_BEFORE_APPROVAL

19  before the anchor, anchor complete            APPROVAL_PREDATES_ANCHOR

    found

20  anchor never entered    changelog and         ANCHOR_NEVER_OCCURRED

                            approvals complete,

                            stable

21  qualifying approval     changelog PARTIAL, rule ANCHOR_UNOBSERVABLE

                            has anchor

22  anchor never entered    approvals PARTIAL     APPROVAL_RETRIEVAL_INCOMPLETE

23  anchor never entered    approvals complete,   DATA_CHANGED_DURING_READ

                            read unstable

Initial-gate tests. The policy-change fixture C1 and AT-INIT-1 to AT-INIT-6 cover these cases:
      creation in the gate gives exactly one gate event at ; fields.created

                                                                                                          26
      creation in Open and then a move to the gate gives one gate;
       includeInitialStatus: false skips the initial gate;
      a missing first from gives ; INITIAL_STATUS_UNKNOWN
      a repeat run gives identical keys;
      a missing created gives . GATE_TIME_UNKNOWN

14 Demo site, demo outcomes and the judge’s path

The demo shows three outcomes on real requests, in a fixed order, with timings that do not depend on
the day it runs. The judge guide makes the same setup possible on a judge’s own site in 30 minutes.

14.1 Demo workflow

Stock JSM change workflows hold a request in its approval status until someone decides. A
NON_COMPLIANT example therefore needs a transition into Implementing while the approval is still
pending.

                                                           Approved (CAB)      Implementing      Completed
                                                     Start anyway (demo only)
Open              Submit for approval  Awaiting_CAB

                                                           Declined (CAB)      Declined

                  Demo change workflow, with a “Start anyway” transition for the demo.

14.2 Site setup (Tanay, ) docs/demo-seed.md

    1. Create a JSM project with key CHG from the IT service management template, with the Change
      request type.

    2. Configure an approval on the “Awaiting CAB” status, with CAB members as approvers.
    3. Add the “Start anyway” transition from Awaiting CAB to Implementing, for the demo only.
    4. Create the users:

             A, a licensed member;
             B, a licensed user with no browse permission on CHG;
             C, who can browse, but an issue security level hides one request from them;
             an agent who approves.
    5. Install ProofLine and publish the seed policies through the policy screen pickers.

14.3 The three outcomes

Request                                How it is produced                      Expected verdict
CHG-1
CHG-2                                  Submit, CAB approves, then move to COMPLIANT,
CHG-3
CHG-4 (optional)                       Implementing                            APPROVED_BEFORE_GATE

                                       Submit, use “Start anyway” while CAB NON_COMPLIANT,

                                       is pending, then approve                GATE_BEFORE_APPROVAL

                                       Move to Implementing through a path INCONCLUSIVE,

                                       with no approval configured             APPROVAL_ABSENT_UNPROVEN

                                       Emergency change with a 2-minute        NON_COMPLIANT,
                                       window, approved after 3 minutes
                                                                               APPROVED_AFTER_WINDOW

                                                                                                            27
Store hygiene. Demonstrations run on a site installed fresh from the tagged build, and ENGINE_VERSION is
raised whenever a rule changes.

14.4 The judge’s path ( docs/judge-guide.md )

    1. Install ProofLine from the installation link.
    2. Follow the site setup above. It takes about 20 minutes, with screenshots.
    3. Open ProofLine from the Apps menu, then publish the seed policies with the pickers.
    4. Investigate CHG-1 to CHG-3, then open each evidence link in Jira and compare the times.
    5. Ask the Rovo agent “Is CHG-2 compliant?”

15 Engineering rules for Claude Code and Git

Every developer works with Claude Code, and CLAUDE.md keeps every session inside this design. CI
enforces the most important rule.

15.1 CLAUDE.md rules

    1. Design. docs/blueprint.md is the source of truth. Do not add services, databases, brokers, vector
      stores, MCP, Teamwork Graph or multi-agent orchestration. If a task seems to need a design
      change, stop and name the POC that would justify it.

    2. Engine purity. packages/engine imports nothing from Forge and never reads the clock or the
      network. CI fails if grep -r "@forge" packages/engine finds anything.

    3. Codes. Reason codes exist only in . verdict.ts
    4. Fail closed. No code path emits NON_COMPLIANT unless approvals are COMPLETE and the read

      is stable. Absence of evidence is never NON_COMPLIANT.
    5. Authorization. Only probeVisibility grants access, and it runs before any evidence is read. Never

      trust an account id from the browser, a payload or a model.
    6. Verify first. A Forge call marked verify changes only after its POC result is saved in . poc/results/
    7. Dependencies. Only the allow-list below, unless a decision is recorded in . docs/decisions/
    8. Folders. Edit only the owner’s folders. Engine type files affect everyone: keep changes small and

      announce them the same day.
    9. Storage errors. Never write an empty catch around storage. Only isConflict errors are expected;

      rethrow everything else.
  10. Scope. Build only what the current task asks for. Write the named tests, run them, and report the

      real output.

15.2 Dependency allow-list

Package                     Allowed
Whole repository (dev)
                            typescript , eslint with @typescript-eslint ,
packages/engine             vitest ; @forge/cli installed globally
packages/forge-app
                            none at runtime; node:crypto (built in) for SHA-256
packages/ui
                            @forge/api , @forge/kvs , @forge/resolver , ajv (draft
                            2020-12 build)

                            react , react-dom , @forge/bridge , vite , optionally

                            @atlaskit/*

                                                                                                          28
15.3 Git workflow

Branches are named , feature/<name>-<topic> for example . feature/hari-adapters CODEOWNERS
maps each folder to its owner from section 4. Nobody commits to main , and another developer

reviews each branch before it merges.

Stage named paths only, never git add -A . Never use , --no-verify never force-push, and never

amend a pushed commit.

.gitignore holds , node_modules/ dist/ , build/ , .env* , *.log and .forge/ . Never commit tokens or

credentials.

Claude Code proposes a commit, shows git status and git diff --stat , and commits only after
the developer says “approve commit”. It pushes only after “approve push”.

A commit-message hook ( , .githooks/commit-msg installed by ) scripts/install-hooks.sh rejects

messages that contain attribution lines or assistant names. It ignores the file name , CLAUDE.md so
commits that touch it still pass.

sets and .claude/settings.json
                        "attribution": { "commit": "", "pr": "" }

. "includeCoAuthoredBy": false

15.4 How to prompt Claude Code well

Name the file and the section of this document: “Implement classifyApproval as specified in

section 6 and Appendix A.”
Ask for one function and its tests at a time, not a whole package.
Paste the fixture rows the function must pass.

Ask it to explain any difference from this document before it changes anything.
Read the diff yourself. Do not merge a line you cannot explain.

16 Glossary

Term                                   Meaning
JSM
Change request                         Jira Service Management, where change requests live

Approval cycle                         A work item asking permission to change something in
                                       production
Status id
                                       One round of a JSM approval: pending, approved or
Changelog                              declined, with a created and a completed time

Forge                                  The numeric id of a workflow status. ProofLine matches
                                       on ids, never on names
Custom UI
                                       Jira’s history of a work item: each change with a time, a
Resolver                               before value and an after value
Rovo agent and action
asApp() and asUser()                   Atlassian’s platform for apps that run inside Atlassian
                                       products
Scope
                                       The app’s React page inside Jira, talking to resolvers
                                       through @forge/bridge

                                       A backend function the Custom UI calls with invoke

                                       Atlassian’s AI assistant and the function it calls

                                       Calling Jira with the app’s own access, or with the current
                                       user’s permissions

                                       A permission the app declares in its manifest

                                                                                                     29
Term                     Meaning
Gate
Gate event               A status that requires approval before entry

Timeline                 The moment a request entered a gate, including creation
                         directly in one
Policy and version
Rule                     The ordered list of events the engine rebuilds from the
                         changelog
Window
                         A rule set; each edit publishes a new immutable version
Anchor
Tolerance (ε)            One requirement in a policy, such as “CAB approval before
Verdict and reason code  Implementing”
Evidence
                         Time after the gate in which an emergency approval still
Completeness             counts

Evaluation               An earlier status the approval must follow

Final                    The band in which two clocks cannot be ordered

Uncovered gate           The result and its exact reason from a closed list of 25
POC
                         The approval and history entries behind a verdict, with
                         links

                         Whether every page was read: COMPLETE, PARTIAL or
                         FAILED

                         One stored result for one request, policy version, rule and
                         gate event

                         A COMPLIANT or NON_COMPLIANT result that a weaker
                         read never replaces

                         A gate that happened before any policy version existed

                         Proof of concept: a short test on the real site that settles
                         one unknown

                                                                                       30
Appendix A. Data contracts and module map

These tables describe the contracts the code must implement. The TypeScript itself is written during the
build, from these tables and from the rules in sections 5 to 9. All timestamps are UTC epoch milliseconds
( EpochMs ). All contract files live in , packages/engine/src and the engine imports nothing from Forge.

Contract files

File                Defines                               Key rules
                                                          The single source of reason codes.
verdict.ts          The four verdicts; the 25 reason      The mapping matches section 5
                    codes, each mapped to its verdict;    exactly
events.ts           PersistedVerdict (every verdict
approvals.ts        except NOT_APPLICABLE); helpers       Times are nullable and never
retrieval.ts        verdictOf and isFinalVerdict          defaulted
policy.ts
evaluation.ts       RawChangelogItem , IssueFields ,      finalDecision values other than
                    the canonical events, Known<T> ,      approved, declined or pending
key.ts                                                    become unknown
                    Timeline                              COMPLETE only when the last page
                                                          was read and no page failed
                    ApprovalCycle ,
                    ApproverDecision , Decision           A published version is immutable

                    Completeness , PageFailure ,          NOT_APPLICABLE is returned but
                    SourceRetrieval ,                     never persisted

                    RetrievalReport                       Deterministic across runs, deploys
                                                          and machines
                    Scope , AnchorSpec , PolicyRule ,
                    PolicyVersion , PolicyDraft ,

                    VersionSelection

                    EvidenceRef ,
                    EvaluationKeyParts , Evaluation ,
                    NotApplicableRecord ,
                    EvaluationInput ,

                    InvestigationResult

                    evaluationKey and canonicalJson

Main types          Fields                                Notes

 Type               historyId , itemIndex ,               One changelog item exactly as Jira
                    createdRaw , field , fromId , toId ,  returned it
  RawChangelogItem  fromLabel , toLabel

  IssueFields       issueId , issueKey , createdRaw , Current values. They are used only

 Canonical event    updatedRaw , statusId , projectId , when the changelog has no item for

                    issueTypeId                           that field

                    Common: id , atMs (nullable), seq .   Ids: <issueId>:created ,
                    Kinds: ISSUE_CREATED ;                <issueId>:initial-status ,
                    STATUS_ENTERED ( toStatusId ,
                    fromStatusId , origin INITIAL or      <issueId>:cl:<historyId>:
                    TRANSITION); PROJECT_CHANGED ;
                                                          <itemIndex> , and the pseudo-gate
                    ISSUETYPE_CHANGED
                                                          <issueId>:history

                                                                                              31
Type                Fields                                  Notes

Known<T>            KNOWN with a value, or UNKNOWN with     Used for the initial status, project and
Timeline            why: CHANGELOG_INCOMPLETE,              issue type
ApprovalCycle       MISSING_FROM or
PageFailure         MISSING_CREATED
SourceRetrieval
RetrievalReport     issueId , issueKey , createdAtMs ,      Events sorted by time ascending
PolicyRule          initial {status, project, issue type},  (nulls last), then seq
PolicyVersion       events , changelogComplete
PolicyDraft
VersionSelection    approvalId , name , decision ,          One JSM approval as returned now. It
EvaluationKeyParts  createdMs , completedMs ,               is not a historical record
Evaluation          approvers[] , evidenceId
                    ( approval:<id> )                       APP_ACCESS_BLOCKED is a 401, 403
EvidenceRef                                                 or 404 while acting as the app
                    page , status , kind : HTTP,
                    NETWORK, APP_ACCESS_BLOCKED,
                    SCHEMA or BUDGET

                    source (ISSUE, APPROVALS or
                    CHANGELOG), completeness ,
                    pagesRead , items , failures[]

                    issueId , identity (APP or USER),       stable is false if updated changed
                    start and end times, updated at start   or either value is missing
                    and end, stable , and one
                    SourceRetrieval per source

                    ruleId , display , gateStatusIds ,      display is a label only, never used
                    includeInitialStatus ,                  for matching
                    approvalName , windowMs , optional

                    anchor

                    policyId , version , hash , name ,      hash is the SHA-256 of the canonical
                    status , clockToleranceMs , scope ,     JSON without hash .
                    rules , publishedAtMs ,                 effectiveFromMs equals

                    effectiveFromMs                         publishedAtMs

                    PolicyVersion without version ,         What an author submits
                    hash , publishedAtMs and

                    effectiveFromMs

                    VERSION with a version, UNCOVERED ,     A null time never selects a version
                    or UNRESOLVED
                    (GATE_TIME_UNKNOWN)

                    issueId , policyId ,                    The key is the SHA-256 of these five
                    policyVersion , ruleId ,                values as a JSON array

                    gateEventId

                    key , issue id and key, policyId ,      reevaluateAtMs is set only for
                    policyVersion ,                         WINDOW_OPEN
                    policyVersionHash , ruleId ,
                    gateEventId , gateAtMs , verdict ,
                    reason , final , evidence[] ,
                    toleranceMs , reevaluateAtMs ,
                    retrievedAtMs , engineVersion , a
                    retrieval summary, optional drift ,
                    optional supersedes

                    kind (APPROVAL, CHANGELOG,              note is the plain-language text
                    ISSUE_FIELD or POLICY), id , atMs ,     shown to the user

                    note

                                                                                                      32
Type                 Fields                                    Notes

EvaluationInput      issue fields, changelog items,            The clock is injected. The engine
                     approval cycles, retrieval report, every  never reads one
InvestigationResult  policy version, nowMs ,
                     observedSkewMs , engineVersion

                     issue id and key, generatedAtMs ,         Disagreements are computed, not
                     retrieval report, evaluations[] ,         stored
                     notApplicable[] , headline ,

                     disagreements[]

Engine modules ( packages/engine/src , Bharath)

Module               Function                                  Responsibility

time.ts              parseJiraTimestamp                        Parses Z , +HH:MM and +HHMM offsets
normalise.ts         normalise                                 to epoch ms; returns null for anything
select.ts            selectVersion                             else, including impossible dates

scope.ts             scopeVerdict                              Builds the timeline: deterministic event
anchor.ts            lookupAnchor                              ids, the synthetic initial-status event,
classify.ts          classifyApproval                          initial values as Known
rule.ts              evaluateRule
                                                               For each policy, picks the newest
issue.ts             evaluateIssue , rollUp ,                  version with effectiveFromMs +
                                                               skew at or before the gate. A null time
merge.ts             findDisagreements                         is UNRESOLVED; a retired version or
key.ts                                                         no version is UNCOVERED
                     mergeEvaluation , isNewerEngine ,
                                                               Rebuilds project and issue type at
                     currentRows                               gate time: IN, OUT or UNKNOWN

                     evaluationKey , canonicalJson             FOUND, NEVER or UNOBSERVABLE.
                                                               Any incomplete changelog gives
                                                               UNOBSERVABLE

                                                               Compares one completion time with
                                                               the anchor, gate and deadline, using
                                                               the tolerance band

                                                               Decision order: anchor; approvals
                                                               readable; anchor never occurred (only
                                                               with complete, stable approvals);
                                                               classify approved cycles; window still
                                                               open; completeness and stability;
                                                               then the NON_COMPLIANT codes or
                                                               absence

                                                               Every gate against every policy, plus
                                                               pseudo-gate rows; headline in the
                                                               order NON_COMPLIANT,
                                                               INCONCLUSIVE, COMPLIANT,
                                                               NOT_APPLICABLE

                                                               The merge rule in section 8; hides
                                                               :history rows once a newer real
                                                               row exists

                                                               SHA-256 keys; canonical JSON with
                                                               object keys sorted recursively

                                                                                                  33
Forge-side modules ( packages/forge-app/src )

Module                    Owner                          Responsibility
retrieval/adapters.ts ,   Hari
                                                         Page loops for approvals (50 per
retrieve.ts                                              page) and changelog (100 per page,
                                                         at most 20 pages); failure kinds; the
retrieval/investigate.ts  Hari                           stability re-read; a 20-second budget

store/kvsStore.ts         Hari                           investigate(issue, identity,

auth/authorize.ts         Laiba                          store, budget, caller) and
                                                         investigateOnDemand . The caller is
resolvers/index.ts        Laiba                          a USER grant from authorization or
                                                         SCAN. It never authorizes by itself
policy/validate.ts , publish.ts , Tanay
                                                         Implements the Store interface on
seeds/                                                   Forge entities and KVS. isConflict
                                                         recognises only create-once and
rovo/action.ts            Tanay                          failed-check errors; everything else is
                                                         rethrown
The Store interface       Returns
                          every version of every policy  probeVisibility , authorizeUi ,
 Operation                                               authorizeRovo and
                          CREATED or EXISTS              visibleIssueIds (chunked asUser
  listPolicyVersions                                     JQL for the list)
                          CREATED, REPLACED, KEPT or
  createPolicyVersion     DRIFT_RECORDED                 investigate , listFindings ,
                                                         listPolicies , publishPolicy ,
  upsertEvaluation                                       retirePolicy , siteMetadata

listEvaluationsForIssue   current rows for one issue     JSON Schema check plus P1 to P8;
readConfig                                               next version, hash, server time,
                          { observedSkewMs }             create-once write; seed loader

                                                         Navigator and summary tiers (section
                                                         10)

                                                         Behaviour

                                                         Queries the by-bucket index and
                                                         follows cursors

                                                         Create-once on key <policyId>#

                                                         <version>

                                                         Reads, merges with
                                                         mergeEvaluation , and writes with a
                                                         transaction check that
                                                         retrievedAtMs is unchanged; retries
                                                         a lost race up to three times

                                                         Queries by-issue , follows cursors,
                                                         applies currentRows

                                                         Default 2,000 ms until test A7
                                                         measures it

                                                                                                  34
Appendix B. Post-MVP: the scheduled scan

Designed but not built for the MVP. An hourly scheduledTrigger takes a fence-numbered lease in a scan-
state entity. It saves a checkpoint (run id, JQL, page token, index in page) and pushes one event to an
async queue. A consumer with timeoutSeconds: 900 processes one search page of 25 issues through the
same investigate function, with the app identity and a SCAN caller. It sends a heartbeat on the lease
every fifth issue, and resumes from the checkpoint after an interruption.

      The JQL is project in (...) AND updated >= -35d ORDER BY created ASC, key ASC , so a replayed
      page token cannot skip issues.
      Issues it cannot read get UNSCANNABLE rows on the <issueId>:history pseudo-gate. Issues it runs
      out of time on get . SCAN_PARTIAL currentRows() hides both once a real result exists.
      Queue pushes use the documented PushEvent shape: queue.push({ body, delayInSeconds,
      . concurrency: { key, limit: 1 } })
      A scheduled trigger has no user context, is not retried after an error, and first runs about five
      minutes after deploy.
      The scan needs POC tests B3 (search paging), E3 (interrupted scans) and E4 (two ticks at once)
      before it is switched on.

The scan adds these manifest entries:

Module            Key                      Settings
                                           Function scan-tick , interval hour
scheduledTrigger  proofline-scan-tick      Queue scan-queue , function scan-
consumer          proofline-scan-consumer
                                           page
function          scan-tick
function          scan-page                Handler scan.tick
                                           Handler scan.page ,

                                           timeoutSeconds: 900

It also needs the @forge/events package for the queue and a scan-state entity for the lease and
checkpoint.

                                                                                                 35
