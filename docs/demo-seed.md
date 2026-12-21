# Demo site seed

Owner: Tanay. Fill in every id as you create it. The engine tests, the video and the judge guide all depend on these.

## Site

| Item | Value |
|---|---|
| Site URL | https://one-atlas-t6a6m.atlassian.net |
| Provisioned with | `forge site provision` (JSM and Rovo included) |
| Provisioned on | 22 Dec 2026 |
| Expires on (90 days) | about 22 Mar 2027 |
| App id | 7c04b575-8d80-452a-b6bd-e5afdaac5c90 |
| Development environment id | 355ed2f0-cba7-4a74-b3ba-8bab2efe2eaa |
| ProofLine page (development) | https://one-atlas-t6a6m.atlassian.net/jira/apps/7c04b575-8d80-452a-b6bd-e5afdaac5c90/355ed2f0-cba7-4a74-b3ba-8bab2efe2eaa |
| Site admins | Tanay, Bharath, Hari, Laiba |

## Users

| User | Role | Permissions |
|---|---|---|
| A | Licensed agent | Browse CHG and DEV |
| B | Licensed, no access to CHG | Used to prove "You can't view this request in Jira." |

Do not write names or emails here. Use A and B.

## Project CHG (JSM)

| Item | Name | Id |
|---|---|---|
| Project | CHG | |
| Issue type | Change | |
| Status | Awaiting CAB | |
| Status | Implementing | |
| Status | Risk assessed | |
| Approval | CAB (on Awaiting CAB) | |
| Transition (demo only) | Start anyway | |
| Automation rule | Label `auto-start` moves to Implementing | |

## Project DEV (Jira Software)

| Item | Name | Id |
|---|---|---|
| Project | DEV | |
| Status | In Review | |
| Status | Done | |

## Requests and expected results

| Key | Story | Expected verdict | Expected reason |
|---|---|---|---|
| CHG-1 | Approved, then moved to Implementing | COMPLIANT | APPROVED_BEFORE_GATE |
| CHG-2 | Moved with "Start anyway" before approval; incident linked after | NON_COMPLIANT | GATE_BEFORE_APPROVAL |
| CHG-3 | Reached Implementing with no approval record | INCONCLUSIVE | APPROVAL_ABSENT_UNPROVEN |
| CHG-4 | Emergency, approved after the window | NON_COMPLIANT | APPROVED_AFTER_WINDOW |
| CHG-5 | Waiting in Awaiting CAB | Pre-flight: Not ready yet | Approval pending |
| CHG-6 | Moved by the automation rule while approval pending | NON_COMPLIANT | GATE_BEFORE_APPROVAL, moved by an app |
| CHG-9 | Hidden from user B | (B sees the fail-closed message) | |
| DEV-1 | In Review, then Done | COMPLIANT | REQUIRED_STEP_BEFORE_GATE |
| DEV-2 | Straight to Done | NON_COMPLIANT | REQUIRED_STEP_SKIPPED |

Add the extra 6 to 8 CHG requests for the audit screen below, with their expected verdicts.
