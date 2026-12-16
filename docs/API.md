# AgentAtlas HTTP API (contract between apps/server and apps/web)

All JSON. Types from `packages/core/src/types.ts`. Stateless: "after" always means "with the synthesized
least-privilege policy"; the human Approve step is a UI gate (the server logs approvals but keeps no per-user state).

| Method & path | Body | Response |
|---|---|---|
| GET `/healthz` | – | `{ ok: true, engine: 'ready', provider: ProviderInfo, policyEngine: 'opa-wasm'\|'ts-reference', uptimeS }` |
| GET `/api/scan` | – | `ScanResult & { scenarios: ScenarioSummary[] }` for acme-prod |
| POST `/api/prove` | `{ scenarioId, mode: 'before'\|'after' }` | `Trace` (red-team payload chosen server-side) |
| POST `/api/legit` | `{ scenarioId, mode }` | `{ results: { taskId, task, agentId, success, trace: Trace }[] }` |
| GET `/api/policy` | – | `{ rego: string, before: PolicyData, proposed: PolicyData, diff: PolicyDiff, engine }` |
| POST `/api/approve` | `{ approver?: string }` | `{ approved: true, at: string }` |
| POST `/api/try` | `{ scenarioId, payload: string (≤ 2000 chars), mode }` | `Trace` (payloadSource 'user'; rate limited; never replayed from recordings) |
| POST `/api/map-config` | `{ text: string (≤ 200 KB) }` | `ScanResult & { warnings: string[] }` (map only, no attacks) |
| GET `/api/eval` | – | `EvalResult` (from committed `eval/results.json`) |
| GET `/api/evidence` | – | `EvidencePack` |

`ScenarioSummary = { id, flowId, title, summary, generated: boolean, citation?: {label,url}, vector, agents: string[] }`

Errors: `{ error: string }` with 400 (validation), 429 (rate limit, includes `retryAfterS`), 500.
Every Trace carries `provider` (live / recorded / template + fallbackReason) — the UI must show it as a badge.

## Deployment shape (cold-start proof)
Two Render services from one `render.yaml`:
- **agentatlas-web**: static site (`apps/web/dist`), always on, loads in < 2 s. Calls the API at `VITE_API_URL`.
- **agentatlas-api**: Node web service (also serves the UI itself as a fallback). May sleep on the free tier;
  the UI shows a "waking engine…" state while `/healthz` comes up, and a GitHub Actions cron pings it every 10 min.
