# Rovo probes D1 and D2

Owner: Tanay. These two tests decide whether the Rovo actions can give summary answers (verdicts) or only links.

- **D1:** does an action invocation tell us who is asking (a `principal` or account id)?
- **D2:** does `asUser()` work inside an action?

Both actions log one line per call, prefixed `[proofline:probe]`. The line holds only key names, booleans and HTTP status codes: no account ids, names, emails or issue content.

## How to run them

1. `npm run build`, then `forge deploy -e development` and install on the dev site.
2. In Rovo chat on the dev site, open the ProofLine agent and ask: "Is CHG-1 compliant?" Then ask: "Which changes in CHG went live before approval in the last 7 days?"
3. Run `forge logs -e development --since 15m` and find the `[proofline:probe]` lines.

## How to read them

| Log field | Meaning |
|---|---|
| `payloadKeys`, `payloadContextKeys`, `contextKeys` | Where Forge puts the inputs and the context |
| `hasPrincipal: true` | **D1 passes** |
| `asUserStatus: 200` | **D2 passes**: `asUser()` works and the user can see the request |
| `asUserStatus: 404` or `403` | `asUser()` works, but this user cannot see the request (expected for user B) |
| `asUserStatus: 401` | `asUser()` works, but the user has not granted ProofLine access yet. Open ProofLine once from the Apps menu, allow access, ask again |
| `asUserError` set | `asUser()` is not available in actions: stay on the link-only tier |
| `siteUrlSource` | Where the site URL for links came from: `context`, `jira-url` or `server-info` |

Write the result in `docs/status.md`. If D1 and D2 pass, build the summary tier (plan U6). If not, the link-only tier ships and still qualifies for the Rovo bonus.
