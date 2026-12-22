# ProofLine judge guide

Owner: Tanay. Part 1 is pasted in full into the Devpost "Testing instructions" field. Part 2 is for the team only: go through it after the 19:00 code freeze, cut what did not ship, then delete it from the pasted text.

---

## Part 1: Testing instructions (about 10 minutes)

ProofLine checks whether a Jira change followed its approval policy. It answers before work starts ("Ready to start?"), after work starts (a verdict with links to the Jira records behind it), and across a whole project (an audit).

ProofLine only reads. It never changes your Jira data. Every check runs with your own Jira permissions, and results stay in your site's Forge storage.

### What you need

- A Jira Cloud site where you are an admin.
- For path 1: Jira Service Management. For path 2: any Jira software space.
- Optional: Rovo, for the last step.

### Step 1. Install (1 minute)

1. Open the installation link: `<INSTALLATION LINK>`
2. Choose your site and install. ProofLine asks for three permissions: read Jira work, read service requests, and store its own data. None of them can change anything in Jira.
3. In Jira, open **Apps** and choose **ProofLine**. You see three tabs: **Investigate**, **Audit** and **Policies**.

### Step 2. Set up a policy (1 minute)

1. If you have no Jira Service Management space with a Change work type, create one: **Spaces → Create space → Service management → IT service management**. Its change workflow is what ProofLine expects.
2. In ProofLine, open **Policies** and press **Set up recommended policies**. ProofLine looks at your spaces, work types and statuses and suggests policies, for example "Authorize approval before Implementing" for a change space and "Code review before Done" for a software space with a review status.
3. Press **Publish** on the ones you want to test.

"Applies to changes from" defaults to 1 Jan 2026, so changes made before you installed ProofLine are judged too.

### Path 1. Change approvals in Jira Service Management (about 5 minutes)

Before you start: JSM does not let the person who raised a request approve it. So raise each change **on behalf of** another person (any other user or customer), and set its **Approver groups** field to a group you belong to.

**1a. Approved before work started: COMPLIANT**

1. Create a change with the request type **Request a change**, raised on behalf of someone else. Set **Approver groups** to your group.
2. Use the status menu: **Normal change** (to Planning), then **Ready for approval** (to Authorize).
3. Open the **ProofLine** panel on the request. It says **Not ready yet**: the approval is pending.
4. Press **Approve**. JSM moves the request to Awaiting implementation, and the panel now says **Ready to start**.
5. Choose **Implement** (to Implementing).
6. The panel, or **Investigate** with the request's key, shows **COMPLIANT**: "The approval was complete before the work started." Each claim links to the exact approval and history record in Jira, and times are shown in your time zone.

**1b. No approval at all: INCONCLUSIVE**

1. Create another change the same way.
2. Choose **Standard change** (to Awaiting implementation), then **Implement**.
3. ProofLine shows **INCONCLUSIVE**: "No approval observable at this gate. This does not prove that none ever existed."

ProofLine never accuses without proof. Jira deletes an approval that was still pending when a request left the approval step, so "no approval found" is not proof that none existed.

**1c. Optional, 3 more minutes: NON_COMPLIANT**

Jira's standard change workflow has no way to approve a change after work has started, so this case needs one extra transition.

1. In the change space's settings, edit the workflow used by the Change work type. Add a transition from **Implementing** to **Authorize** named **Request approval**, and save the workflow.
2. Create a third change the same way and choose **Emergency override** (straight to Implementing, no approval).
3. Choose **Request approval**, press **Approve**, then **Implement**.
4. ProofLine shows **NON_COMPLIANT**: "Work started before the approval was complete." It lists two results: the first start (before approval) is non-compliant, and the second start (after approval) is compliant.

### Path 2. A required step in any Jira project, no JSM (about 3 minutes)

1. Use a Jira software space with a status whose name contains "Review", for example a Kanban space with an added **In Review** status. Publish its "Code review before Done" policy from step 2.
2. Move one work item **To Do → In Progress → In Review → Done**. ProofLine shows **COMPLIANT**: "The required step happened before the work item entered this status."
3. Move another work item **To Do → In Progress → Done**, skipping In Review. ProofLine shows **NON_COMPLIANT**: "The required step was skipped before the work item entered this status."

### Step 3. Audit a whole project (1 minute)

1. Open **Audit**, choose your change space and the last 7 days, and press **Check all changes**.
2. You get the compliance rate, each exception with its reason, and whether a person or an app or automation moved it.
3. Copy the audit pack: the table with evidence links, the policy version used, and the time checked.

### Step 4. Ask Rovo (1 minute)

1. Open Rovo chat and choose the **ProofLine** agent.
2. Try its conversation starters with your own keys: "Is CHG-2 compliant?", "Can I start implementing CHG-5?" and "Which changes in CHG went live before approval in the last 7 days?"

### Optional checks

- **Permissions:** someone who cannot see a request in Jira gets "You can't view this request in Jira." and no data. Tested on 22 Dec with a user who has no access to the CHG project.
- **No changes to test on?** On **Investigate**, press **Try with sample data** and pick one of five change requests from our demo site. ProofLine's real engine judges them on the spot, and the page labels them as sample data. Nothing is read from your site.

---

## Part 2: Team notes (delete before pasting)

Status as of the morning of 22 Dec. Recheck every row after the 19:00 code freeze, on a fresh site, following only Part 1.

| Part 1 step | Needs | Owner | Status this morning | If it has not shipped by 19:00 |
|---|---|---|---|---|
| Step 1, install | Production deploy, installation link, App ID | Tanay | Not done | Nothing to cut: P0 |
| Step 1, three tabs | Global page with Investigate, Audit, Policies | Laiba | In PR #4 (draft) | Change the tab list to what exists |
| Step 2 | Policies screen and recommended policies | Tanay | In PR #3, not merged | P0: must ship |
| 1a steps 3 and 4 (Not ready yet, Ready to start) | U2 pre-flight: engine `preflight` and the panel | Bharath, Laiba | Engine by Bharath (PR #8, merged), wired in by Tanay (PR #9); tested live on development | Passed on staging, 22 Dec 12:40 (CHG-5, CHG-14) |
| 1a step 6, 1b, 1c (verdicts) | `investigate` pipeline: retrieval, storage, resolver | Hari, Laiba | Built 22 Dec by Tanay (PR #9): retrieval, storage and the pipeline behind the resolver | Passed on staging, 22 Dec 12:40 (CHG-1 to 3) |
| "The ProofLine panel" | Issue panel | Laiba | In PR #4 (draft) | Say "open Investigate and enter the key" instead |
| 1c | Nothing new in ProofLine | Tanay | Workflow steps not yet tried on a fresh site | Time it on the fresh site; keep it optional |
| Path 2 | U3 required-step judging in the engine | Bharath | Merged (PR #10); DEV-1 and DEV-2 right live on development | Check DEV-2 live. If it fails, delete Path 2, call path 1 "the test", and remove "Code review before Done" from step 2 |
| Step 3 | U4 audit screen and audit pack | Hari | Built 22 Dec by Tanay (PR #9) | Passed on staging, 22 Dec 12:40 (14 checked, 44%) |
| Step 3, "moved by", incidents | U5 | Hari, Laiba | Engine has `gateActorType`, and the Investigate result view already says who moved it (PR #4). The audit has a "Moved by" column. Linked incidents are not built, and step 3 no longer mentions them | Nothing more |
| Step 4 | Rovo agent and actions; tests D1 and D2 | Tanay | Merged. D1 and D2 passed on 22 Dec. The summary tier (verdict and why) and the exceptions list are built on the pipeline (Built 22 Dec by Tanay (PR #9)) | Exceptions starter passed on staging, 22 Dec 12:40; the other two passed on development |
| Optional, sample data | "Try with sample data": the real engine on five bundled demo requests (`src/sample/`) | Laiba | In PR #4, built and tested | Delete the line |

Also check on the fresh site:

- Which group the site admin can put in **Approver groups** on a fresh IT service management space, and whether "raise on behalf of" needs a customer to be created first. Rewrite "Before you start" with what you find.
- That the recommended policy on a fresh site is named "Authorize approval before Implementing", as on the demo site.
- That the whole of Part 1 takes 10 minutes or less.
