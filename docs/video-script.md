# Demo video script (planning draft)

The [final video](https://youtu.be/-emep1-AvQk) is 3 min 26 s and differs from this draft: scenes are shorter, CHG-5 is shown waiting and is not approved on camera, and CHG-14 shows "Ready to start".

Owners: Hari (narration and editing) and Tanay (recording on the demo site). Video public on YouTube by **22:00 IST on 22 Dec**.

This is the script from the 24-hour plan, corrected to match the real demo data in `docs/demo-seed.md`. What changed:

- The change moved by the automation rule is **CHG-7**, not CHG-6. CHG-6 is the declined request.
- The narration uses durations, not clock times. ProofLine shows times in the viewer's own time zone, so "11:00" in the old script would not match the screen.
- Each scene says which feature it needs and what to do if that feature has not shipped.

## Before recording

- Record on the demo site, signed in as Tanay, on the production install (no environment badge next to "ProofLine"): https://one-atlas-t6a6m.atlassian.net/jira/apps/7c04b575-8d80-452a-b6bd-e5afdaac5c90/b4657dc4-444a-4f27-92cd-89f9b432f7ba Tanay is the only member of the change-advisory-board group, so only he can approve.
- Do not change CHG-1 to CHG-14, DEV-1 or DEV-2 before recording. The one exception is approving CHG-5 on camera (scene 7).
- Approving CHG-5 cannot be undone. Rehearse scene 7 on a new change first: create it with "Request a change" on behalf of a sample user, set Approver groups to change-advisory-board, then choose Normal change and Ready for approval. Approve CHG-5 itself only in the final take.
- The requests show the names of the site's built-in sample users (fictional demo personas). The approver shown is Tanay.
- Record at 1080p. Use no copyrighted music. Upload as **Public**. Keep it under 5 minutes.

## Scenes

| # | Time | On screen | Narration | Needs | If it has not shipped |
|---|---|---|---|---|---|
| 1 | 0:00 to 0:20 | The CHG space's list of change requests | "Every SOX, SOC 2 and ISO 27001 audit asks the same question about changes: was it approved before work started? Today someone answers it by opening each ticket, reading its history and taking screenshots." | Nothing | |
| 2 | 0:20 to 0:40 | CHG space settings → Automation: the flow "Demo: label auto-start moves a change to Implementing". Then Rovo in Jira | "And now it is not only people moving work. Automation and AI agents move changes too. Who checks that they follow the same rules?" | Nothing | |
| 3 | 0:40 to 0:55 | ProofLine name and one line | "ProofLine proves every change followed its approval policy: before work starts, after it ships, and across a whole quarter. It is built on Forge and runs entirely inside your Atlassian site." | Nothing | |
| 4 | 0:55 to 1:45 | CHG-2 in ProofLine: NON_COMPLIANT with two results. Click the evidence links, which open CHG-2 in Jira. There, point at CHG-8 under "Linked work items" | "CHG-2 went into Implementing while its CAB approval was still pending. The approval only came about four and a half hours later. Every claim links to the exact Jira record, so anyone can check it. And in Jira you can see what followed: an incident, CHG-8, raised about six hours after the work started." | `investigate` pipeline (P0) | ProofLine does not show linked incidents (U5 was not built). CHG-8 is shown in Jira itself, so say nothing that suggests ProofLine found it |
| 5 | 1:45 to 2:05 | CHG-7 in ProofLine: NON_COMPLIANT, "moved by an app" | "CHG-7 was moved into Implementing by an automation rule, while its approval was still pending. ProofLine reads Jira's own history, so it judges agents and automation exactly like people." | `investigate` pipeline. The result view already says who moved it (PR #4) | |
| 6 | 2:05 to 2:25 | CHG-3 in ProofLine: INCONCLUSIVE with its reason | "When the evidence is not there, ProofLine says it cannot tell, and why. It never guesses and never accuses." | `investigate` pipeline | |
| 7 | 2:25 to 2:55 | CHG-5 pre-flight: "Not ready yet". Press Approve. Then "Ready to start" | "Before work starts, the same check answers a simpler question: are we ready? CHG-5 is waiting on CAB. Once it is approved, ProofLine says go." | U2 pre-flight: Bharath's engine (PR #8), wired in by Tanay (PR #9) | Cut the scene |
| 8 | 2:55 to 3:35 | Audit screen: CHG, last 7 days, Check all changes, the summary, copy the audit pack | "For auditors: pick a project and a period, and ProofLine checks every change. You get the compliance rate, each exception and its reason, and an audit pack with evidence links and the exact policy version used." | U4 audit screen. Built 22 Dec by Tanay (PR #9) | Cut the scene. Expected totals for the 14 CHG requests: 4 compliant, 3 non-compliant, 2 inconclusive, 5 not applicable |
| 9 | 3:35 to 3:55 | DEV-2 in ProofLine: required step skipped | "It is not only for change management. Any Jira team can require a step, like code review before Done. DEV-2 skipped review, and ProofLine shows it." | U3 required-step judging (Bharath, PR #10, merged). DEV-2 is NON_COMPLIANT live on development | Use scene 9b instead |
| 9b | 3:35 to 3:55 | CHG-11 in ProofLine: NON_COMPLIANT, then COMPLIANT | "CHG-11 was an emergency fix. Work started with no approval, and the approval came 22 seconds later. Fast, but after the work began, and ProofLine records exactly that." | `investigate` pipeline | |
| 10 | 3:55 to 4:25 | Rovo chat with the ProofLine agent: the three conversation starters | "The ProofLine agent answers in Rovo: is this change compliant, can I start, and which changes went live before approval this week. Its actions are reusable, so other agents can ask ProofLine before they move a change." | Rovo actions (merged). D1 and D2 passed on 22 Dec. Verdict and exceptions answers: Built 22 Dec by Tanay (PR #9) | Link-only tier: say "The ProofLine agent answers in Rovo with a link to the evidence" |
| 11 | 4:25 to 4:45 | Architecture diagram, then the closing card | "Custom UI, resolvers, a Rovo agent and actions, and Forge storage. Every check runs with the user's own Jira permissions, and nothing leaves your site. ProofLine: change proof for people and agents." | An architecture diagram (not made yet) | Show the Forge modules list from `manifest.yml` |

## Facts behind the narration

All from `docs/demo-seed.md`, site time 21 Dec (UTC−5):

- CHG-2 first entered Implementing at 16:09:42 while the approval was pending. The approval was completed at 20:35:29, 4 h 26 min later. CHG-8 was raised at 22:06:11, 5 h 56 min after that first start.
- CHG-7 entered Authorize at 22:03:53. The automation rule moved it to Implementing at 22:04:30; the changelog records that move with author type "app".
- CHG-11 went Review → Implementing by Emergency override at 22:15:08. Its approval was completed at 22:15:30, 22 seconds later.
- CHG-3 never had an approval: Standard change, then Implementing.
- CHG-5 has been waiting in Authorize with a pending approval since 16:13. CHG-14 is already approved and waiting to start.
