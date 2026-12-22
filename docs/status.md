# Status

One line per finished task: time (IST), owner, task, and where it lives.

- 22 Dec, Tanay: repo skeleton, CI, commit-msg hook, full MVP manifest, UI shell with Investigate, Audit and Policies tabs plus the issue panel, Rovo agent with `check-change-compliance` and `find-change-exceptions` (link-only tier with the D1 and D2 probes).
- 22 Dec, Tanay: app registered in the "ProofLine team" developer space; demo site one-atlas-t6a6m provisioned; development deploy passed `forge lint`; installed on the demo site; the ProofLine page loads with all three tabs.
- 22 Dec 01:04, Bharath: engine contract types, with 28 reason codes and their text in `verdict.ts`, in `packages/engine/src`.
- 22 Dec 01:15, Bharath: engine timeline, `time.ts` and `normalise.ts` with the initial-gate tests, in `packages/engine/src`.
- 22 Dec 01:23, Bharath: engine version selection and scope, `select.ts` and `scope.ts`, in `packages/engine/src`.
- 22 Dec 01:36, Bharath: engine approval rules and roll-up, `classify.ts`, `anchor.ts`, `rule.ts` and `issue.ts`; boundary rows and worked examples 1 to 8 pass.
- 22 Dec 10:00, Tanay for Laiba: "Try with sample data" on Investigate runs the real engine on five bundled, cleaned demo requests (CHG-1, 2, 3, 7, 11), with the `listSamples` and `investigateSample` resolvers, in `src/sample/`. Reads nothing from the viewer's site, stores nothing, and links no sample evidence. In PR #4.
- 22 Dec 10:15, Tanay: Rovo probes D1 and D2 passed on the demo site (development): both actions receive the asking user (`context.principal`) and `asUser()` returns 200. Log lines held only key names and status codes.
- 22 Dec 10:20, Tanay with Laiba's `authorizeRovo`: `check-change-compliance` summary tier. After the probes pass as the asking user, it returns the verdict (or "Ready to start" / "Not ready yet"), one plain "why" sentence and the policy version, with the ProofLine link. Until the investigate pipeline returns results it stays link-only.
- 22 Dec 10:55, Tanay: access test D3 passed on the demo site (development). User B, a licensed user with no access to the CHG project, cannot open CHG-2 in Jira. In ProofLine, Investigate on CHG-2 shows only "You can't view this request in Jira.": no verdict, no dates, no evidence. User A passes both probes (Rovo's log shows access granted). No account ids were logged.
- 22 Dec 11:40, Bharath: engine pre-flight (U2): `preflight(input, gateStatusId, nowMs)` returns a `PREFLIGHT` result, never stored and never NON_COMPLIANT, plus `preflightText` for the plan wording, in `packages/engine/src`.
- 22 Dec 11:55, Bharath: engine required steps in any project (U3): a step before the gate is compliant, a skipped step is non-compliant, with no approvals involved; judged in both the record and pre-flight, in `packages/engine/src`.
