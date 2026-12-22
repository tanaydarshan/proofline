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
| Development environment id | 355ed2f0-cba7-4a74-b3ba-8bab2efe2eaa (no longer installed on this site since 22 Dec 12:30; swapped for staging) |
| Staging environment id | 1dd5a376-ba48-4a37-a833-5e8ed1f0005d (no longer installed on this site since 22 Dec 13:50) |
| Production environment id | b4657dc4-444a-4f27-92cd-89f9b432f7ba (installed on this site from the installation link, 22 Dec 13:50; v1.0.0) |
| ProofLine page (production) | https://one-atlas-t6a6m.atlassian.net/jira/apps/7c04b575-8d80-452a-b6bd-e5afdaac5c90/b4657dc4-444a-4f27-92cd-89f9b432f7ba |
| Site admins | Tanay, Bharath, Hari, Laiba |

## Users

| User | Role | Permissions |
|---|---|---|
| A | Licensed agent | Browse CHG and DEV |
| B | Licensed, no access to CHG | Used to prove "You can't view this request in Jira." |

Do not write names or emails here. Use A and B.

## Project CHG (JSM)

Created from the IT service management template, company-managed. The Change work type uses "CHG: Change Management workflow for Jira Service Management", which belongs to CHG only. Its status names differ from the blueprint: the blueprint's "Awaiting CAB" is **Authorize** here.

Workflow: Review → (Normal change) → Planning → (Ready for approval) → **Authorize** → (Approve) → Awaiting implementation → **Implementing** → (Complete) → Completed. Review → (Standard change) → Awaiting implementation skips Authorize.

| Item | Name | Id |
|---|---|---|
| Project | CHG (company-managed, `service_desk`) | 10201 |
| Work type | [System] Change | 10009 |
| Status | Review (initial) | 10010 |
| Status | Planning | 10012 |
| Status | Authorize (the CAB approval step) | 10013 |
| Status | Awaiting implementation | 10016 |
| Status | Implementing (the gate) | 10011 |
| Status | Completed | 10014 |
| Status | Failed | 10015 |
| Status | Declined | 10003 |
| Status | Canceled | 10007 |
| Field | Approver groups | customfield_10080 |
| Approval | On Authorize: 1 person from each group in "Approver groups" must approve | approval name "Authorize" |
| Approver group | change-advisory-board (one member: Tanay) | 7f7498ee-3f7b-4093-8534-02b04eb26b35 |
| Transition | Ready for approval: Review or Planning → Authorize | |
| Transition | Approve: Authorize → Awaiting implementation (automatic on approval) | |
| Transition | Decline: Authorize → Declined (automatic on decline) | |
| Transition | Standard change: Review → Awaiting implementation (no approval) | |
| Transition | Emergency override: Review → Implementing (no approval) | |
| Transition | Implement: Awaiting implementation → Implementing | |
| Transition (demo only) | Start anyway: Authorize → Implementing | |
| Transition (demo only) | Request approval: Implementing → Authorize (added 22 Dec, finding 5) | 3 |
| Automation rule | "Demo: label auto-start moves a change to Implementing" (CHG space settings → Automation, enabled). Trigger: Labels changed. Condition: Labels contains `auto-start`. Action: transition to Implementing | |
| Work type | [System] Incident (CHG-8 only; outside policy scope) | 10006 |
| Link type | Problem/Incident ("causes" / "is caused by") | 10006 |

Browse permission on CHG: the Administrators, Service Desk Team and atlassian-addons-project-access roles, plus portal-only access for customers to their own requests. No group-wide or "any user" grant, so user B cannot see CHG.

Site time zone is America/New_York (UTC−5). All times below are site time on 21 Dec 2026 (16:03 to 16:16 is 02:33 to 02:46 IST on 22 Dec; 20:35 is 07:05 IST; 22:02 to 22:37 is 08:32 to 09:07 IST).

### What the site taught us (read this, Hari and Bharath)

1. **Reporters cannot approve their own requests.** JSM lists the reporter under "Excluded approvers". Tanay is the only CAB member, so every request is raised on behalf of a built-in sample user (a fictional demo persona), and Tanay approves. This is a nice separation-of-duties point for the video.
2. **A pending approval is deleted when the request leaves Authorize without a decision.** CHG-2 went Authorize → Implementing with Start anyway while the approval was pending; afterwards `/rest/servicedeskapi/request/CHG-2/approval` returns an empty list. So the only evidence for CHG-2 is the changelog: it entered Authorize (an approval status) and left it straight to the gate with no decision. The engine must read "left the approval status to the gate without Approve" as the NON_COMPLIANT signal; on the standard workflow no late approval can be added. (On this site the demo-only Request approval transition, finding 5, now lets one be added.)
3. **The approval's `completedDate` matches the automatic status change to the second** (CHG-1: approval completed 16:07:29, Authorize → Awaiting implementation at 16:07:29.xxx). `createdDate` is about one second after entering Authorize.
4. Approvals API, all three decisions are now on the site: approved (CHG-1, CHG-4), pending (CHG-5), declined (CHG-6).
5. **Fixed on the site on 22 Dec (Tanay chose the demo fix).** The problem was: with today's engine, CHG-2 came out INCONCLUSIVE, not NON_COMPLIANT. `evaluateRule` returns APPROVAL_ABSENT_UNPROVEN when no approval with the rule's name exists, and finding 2 means none does. GATE_BEFORE_APPROVAL needs an approval that completes *after* the gate (blueprint worked example: Implementing 09:00, CAB approved 09:40). Two ways out, Tanay chose the first:
   - **Demo fix (site only), done:** add a demo-only transition "Request approval: Implementing → Authorize". Then CHG-2 goes Implementing → Authorize → approved → Awaiting implementation → Implementing. Its first gate (16:09:42) then has an approval completed after it, so GATE_BEFORE_APPROVAL; its second gate is COMPLIANT. The same transition also makes APPROVED_AFTER_WINDOW possible on camera (Emergency override → Implementing, then approval more than `windowMs` later).
   - **Engine fix (Bharath), after the deadline:** when the changelog shows the gate was entered *directly from the status that holds the approval* (here Authorize → Implementing), the approval was provably not complete at the gate, because a completed approval moves the request on by itself. That is APPROVAL_NOT_COMPLETED_AT_GATE. It needs the policy to name that status, so it changes the rule shape. Real customers hit this case every time someone starts work without approval, so it is worth doing after the deadline even if the demo uses the site fix.
6. **APPROVED_AFTER_WINDOW is now possible** with the Request approval transition (finding 5): enter Implementing without approval, then Request approval and approve more than `windowMs` later. Before the transition existed, every route into Implementing that kept an approval went through Approve first, so the approval was always before the gate.
7. **Checked with the real engine on 22 Dec.** The CHG-1 to CHG-14 history and approvals were read from the site's REST APIs and run through `evaluateIssue` (the engine at `3fc8954`, which is what `main` has since PR #1) with policy `change-approval-chg` v1. Every CHG headline and reason below matched.
8. **An automation move is recorded with author account type `app`.** CHG-7's move into Implementing at 22:04:30 was made by the automation rule, and its changelog entry's author has `accountType: "app"`; moves made by people have `"atlassian"`. The engine turns this into `gateActorType: APP`, so the verdict can say "moved by an app". The automation move also made JSM delete the pending approval, exactly as in finding 2.
9. **The engine only checks scope when a gate is entered.** CHG-8 is an incident (outside the policy's work types) and never enters Implementing, so its result is NOT_APPLICABLE with reason NO_GATE_EVENT, not OUT_OF_SCOPE. OUT_OF_SCOPE only appears for an out-of-scope item that does enter a gate status.
10. **Required-step rules are not judged yet (engine, Bharath).** `issue.ts` records REQUIRED_STEP_UNOBSERVABLE for every rule that has no `approvalName`, on every branch including `main`. Run with a "In Review before Done" rule on DEV, both DEV-1 and DEV-2 come out INCONCLUSIVE, REQUIRED_STEP_UNOBSERVABLE. The reasons REQUIRED_STEP_BEFORE_GATE and REQUIRED_STEP_SKIPPED exist in `verdict.ts` but nothing produces them. Until they are implemented, the DEV part of the video shows INCONCLUSIVE, or is left out.

## Project DEV (Jira Software)

Created 21 Dec from the Kanban template as a **team-managed** space named "Dev Team", with "In Review" added between In Progress and Done. Team-managed workflows allow any status to any status, so a work item can skip In Review.

| Item | Name | Id |
|---|---|---|
| Project | DEV (team-managed, `software`, `next-gen`) | 10202 |
| Board | Dev Team board | 179 |
| Status | To Do (initial) | 10000 |
| Status | In Progress | 3 |
| Status | In Review (the required step) | 10001 |
| Status | Done (the gate) | 10002 |
| Work type | Story | 10206 |
| Work type | Bug | 10207 |
| Work type | Task | 10208 |

## Requests and expected results

All created 21 Dec 2026, site time (UTC−5). Each CHG request was raised on behalf of a sample user; Tanay is the CAB approver. Every CHG request that went to Authorize has Approver groups set to change-advisory-board.

| Key | Summary | What happened (site time) | Expected verdict | Expected reason |
|---|---|---|---|---|
| CHG-1 | Upgrade database server | Review → Planning 16:04:55 → Authorize 16:05:05; approval created 16:05:06, approved 16:07:29 → Awaiting implementation 16:07:29 → Implementing 16:07:46 | COMPLIANT | APPROVED_BEFORE_GATE |
| CHG-2 | Patch payment gateway | Review → Planning 16:09:22 → Authorize 16:09:31 → **Start anyway** → Implementing 16:09:42 while pending (JSM deleted that pending approval, finding 2). Then **Request approval** → Authorize 20:35:01; approval created 20:35:02, approved 20:35:29 → Awaiting implementation 20:35:29 → Implementing 20:35:44 | NON_COMPLIANT (headline). Two results: the 16:09:42 start is NON_COMPLIANT, the 20:35:44 start is COMPLIANT | GATE_BEFORE_APPROVAL (first start), APPROVED_BEFORE_GATE (second start) |
| CHG-3 | Rotate TLS certificates | Review → Standard change → Awaiting implementation 16:11:07 → Implementing 16:11:17. Never entered Authorize, no approval record | INCONCLUSIVE | APPROVAL_ABSENT_UNPROVEN |
| CHG-4 | Emergency: restart authentication service | Review → Authorize 16:12:31; approval created 16:12:31, approved 16:15:50 (3 min 19 s later) → Awaiting implementation 16:15:50 → Implementing 16:16:10 | COMPLIANT (a window counts from the gate, and this approval came 20 s before it) | APPROVED_BEFORE_GATE |
| CHG-5 | Upgrade VPN concentrator firmware | Review → Authorize 16:13:34; approval pending since 16:13:35. Leave it there | Pre-flight: Not ready yet | Approval pending |
| CHG-6 | Decommission legacy FTP server | Review → Authorize 16:14:52; declined 16:15:08 → Declined | NOT_APPLICABLE (never reached the gate) | NO_GATE_EVENT (declined) |
| CHG-7 | Restart message queue cluster | Review → Authorize 22:03:53 (approval created, pending). Label `auto-start` added → the **automation rule** moved it Authorize → Implementing 22:04:30 (author type `app`, finding 8); JSM deleted the pending approval. Then **Request approval** → Authorize 22:04:54; approval created 22:04:55, approved 22:05:09 → Awaiting implementation 22:05:10 → Implementing 22:05:26 | NON_COMPLIANT (headline). The 22:04:30 start is NON_COMPLIANT and moved by an app, the 22:05:26 start is COMPLIANT | GATE_BEFORE_APPROVAL (first start), APPROVED_BEFORE_GATE (second start) |
| CHG-8 | Card payments failing after payment gateway patch | [System] Incident, created 22:06:11, left Open. Linked: CHG-8 "is caused by" CHG-2 (the change that started without approval) | NOT_APPLICABLE (an incident, never enters a gate status, finding 9) | NO_GATE_EVENT |
| CHG-9 | Add read replica to reporting database | Review → Authorize 22:11:55; approval created 22:11:55, approved 22:12:04 → Awaiting implementation 22:12:04 → Implementing 22:12:17 → Completed 22:12:49 | COMPLIANT | APPROVED_BEFORE_GATE |
| CHG-10 | Upgrade load balancer operating system | Review → Authorize 22:13:32; approval created 22:13:32, approved 22:13:44 → Awaiting implementation 22:13:44 → Implementing 22:13:58 → **Failed** 22:14:30 (resolution Software failure) | COMPLIANT (a failed change can still have followed the policy) | APPROVED_BEFORE_GATE |
| CHG-11 | Hotfix: disable broken search indexer | Review → **Emergency override** → Implementing 22:15:08 with no approval. Then Request approval → Authorize 22:15:22; approval created 22:15:22, approved 22:15:30 → Awaiting implementation 22:15:30 → Implementing 22:15:43. Left in Implementing | NON_COMPLIANT (headline). The 22:15:08 start is NON_COMPLIANT, the 22:15:43 start is COMPLIANT | GATE_BEFORE_APPROVAL (first start), APPROVED_BEFORE_GATE (second start) |
| CHG-12 | Renew internal wildcard certificate | Review → Standard change → Awaiting implementation 22:16:07 → Implementing 22:16:19 → Completed 22:16:44. No approver group, no approval record | INCONCLUSIVE | APPROVAL_ABSENT_UNPROVEN |
| CHG-13 | Migrate file shares to the new NAS | Review → Authorize 22:17:22; approval created 22:17:23, declined 22:17:30 → Declined | NOT_APPLICABLE (never reached the gate) | NO_GATE_EVENT |
| CHG-14 | Increase API gateway rate limits | Review → Authorize 22:31:15; approval created 22:31:15, approved 22:31:23 → Awaiting implementation 22:31:23. Leave it there | NOT_APPLICABLE today. Pre-flight: Ready to start | NO_GATE_EVENT |
| (next free key) | (Hari and Bharath, test B4) Created directly in Implementing | Use the next free CHG key (CHG-15 or later); CHG-8 to CHG-14 are now demo data | Gate found exactly once | |
| DEV-1 | Add rate limiting to the login endpoint | Story. To Do → In Progress 22:36:08 → **In Review** 22:36:18 → Done 22:36:29 | Today: INCONCLUSIVE (finding 10). Once required steps are judged: COMPLIANT | Today: REQUIRED_STEP_UNOBSERVABLE. Later: REQUIRED_STEP_BEFORE_GATE |
| DEV-2 | Fix typo in the settings page footer | Bug. To Do → In Progress 22:36:53 → Done 22:37:04, **skipped In Review** | Today: INCONCLUSIVE (finding 10). Once required steps are judged: NON_COMPLIANT | Today: REQUIRED_STEP_UNOBSERVABLE. Later: REQUIRED_STEP_SKIPPED |

Audit screen totals for CHG with policy v1 (14 work items): COMPLIANT 4 (CHG-1, 4, 9, 10), NON_COMPLIANT 3 (CHG-2, 7, 11), INCONCLUSIVE 2 (CHG-3, 12), NOT_APPLICABLE 5 (CHG-5, 6, 8, 13, 14).
