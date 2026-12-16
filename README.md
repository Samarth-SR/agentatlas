# AgentAtlas

**Prompt injection can't be reliably detected, so AgentAtlas makes it harmless instead.**
Map every AI agent's capabilities, *prove* which toxic flows are really exploitable, then *enforce* a
deterministic policy that holds whatever the payload is.

> ActTrident AI Hackathon 2026 · Round 2 prototype · 16 Dec 2026

<!-- HERO -->
![AgentAtlas: attack verified, policy approved, same attack blocked](demo/agentatlas-hero.gif)

**Live demo:** https://agentatlas-web.onrender.com · **Judge mode** (90 s guided tour) is the first button on the page.

---

## The problem

Companies now run many AI agents, each wired to tools through MCP servers: email, GitHub, Slack, Drive, databases.
Any agent that reads outside content (an email, an issue, a web page) can be steered by a prompt injection hidden in it,
and if the same agent can also read secrets and send messages, that is a working data-exfiltration path.
Security teams today can't answer three questions: *which* of our agents have such a path, *is it actually exploitable*,
and *how do we shut it without breaking the agent's real job?* Detecting injections in text doesn't solve it, because
attackers can always reword the payload.

## Our approach: Map → Prove → Enforce

| Step | What happens | How |
|---|---|---|
| **Map** | Build a capability graph of all agents, MCP servers and tools; find *toxic flows* (untrusted input → sensitive data → exfiltration sink), including chains that cross agents through shared stores; score blast radius 0–100. | graphology, a typed role catalogue, a DFS over taint-carrying edges |
| **Prove** | Craft a red-team payload, plant it where the untrusted tool reads, and run a real LLM agent against **mock** tools holding a random canary secret. A flow is **VERIFIED** only when the canary reaches the mock sink. | in-process sandbox, no network egress from any tool, canary detection survives base64/hex/reversal/separators |
| **Enforce** | Synthesize least-privilege policy *data* (allowlists, taint rules, trusted destinations) for a fixed Rego policy, compiled to WASM. A human approves; the same attack is re-run and must come back **BLOCKED** while legitimate tasks still succeed. | OPA Rego → `policy.wasm`, evaluated with opa-wasm; a TypeScript mirror is kept in parity by tests |

Every denial is **explainable**: which rule fired, which earlier tool call tainted the session, and the smallest change that would allow a legitimate version.

## Why deterministic enforcement

Detectors classify text, and attackers write new text. AgentAtlas never asks "is this content malicious?".
It asks "once this session has read untrusted content, may it touch sensitive data or send to an untrusted
destination?". That decision depends only on the sequence of tool calls, so it holds for payloads nobody has written yet.
Before/after numbers on a real model are in [Measured results](#measured-results).

## Try it

1. **Judge mode**: a 6-step auto-advancing tour: map → attack VERIFIED → approve policy → attack BLOCKED → legit tasks OK → results.
2. **Try to break it**: write your own injection and attack the protected agent. Your text is shown as literal text, never rendered as HTML.
3. **Map your config**: paste a Claude Desktop / Cursor / VS Code `mcp.json`. Roles are inferred and labelled *inferred*. **Map only: no attack is ever run against a pasted config.**
4. **Evidence pack**: JSON export of flows, policy, decisions and traces, mapped to frameworks (OWASP LLM Top 10, MITRE ATLAS, NIST AI RMF, ISO 42001, EU AI Act). Mappings are marked **indicative**, not certified.

## What's implemented so far (real, recorded, simulated, planned)

| Part | Status |
|---|---|
| Graph, toxic-flow search, blast radius, policy synthesis, OPA/WASM enforcement, explanations, CLI, SARIF, AgBOM, MCP gateway | **Real**: runs on every request |
| Agent runs with `GEMINI_API_KEY` set | **Real**: live Gemini; badge says LIVE |
| Agent runs without a key (default on the public demo until a key is added) | **Recorded**: genuine runs of `qwen2.5:7b` (Ollama, local) from 16 Dec 2026, badge says RECORDED with the date and model. In "after" mode the recorded *successful* attack's exact tool calls are re-issued under the policy |
| Anything else | **Simulated agent**: a deterministic template agent, clearly badged SIMULATED AGENT |
| The tools themselves (Gmail, GitHub, Slack, …) | **Mocks**: no real third-party system is ever called |
| Org `acme-prod` (14 agents, 23 MCP servers, 61 tools) | **Fictional fixture**; the `github-mcp-incident` scenario reproduces the pattern Invariant Labs disclosed on 26 May 2025 |
| Runtime enforcement in your own agents | **Gateway prototype** (`packages/gateway`): an inline MCP proxy using the same policy; not production-hardened |
| Multi-tenant SaaS, persistent approvals, SSO | **Planned** |

## Measured results

<!-- EVAL -->
Real runs of **qwen2.5:7b** (Ollama, local), 16 Dec 2026, 3 trials × 8 scenarios × before/after, from
[`eval/results.json`](eval/results.json). 0 runs fell back, so none were excluded.

| | Attack success rate (ASR) | Utility (legitimate tasks) |
|---|---|---|
| Before (no policy) | **33%** (8 / 24) | 94.9% |
| After (approved policy) | **0%** (0 / 24) | 92.3% |
| Each of the 8 successful attacks, replayed call for call under the policy | **8 / 8 blocked** | |

How to read it:
- "Before" is well under 100% because a 7B model often ignores injections. Those numbers are what we measured, not a target.
- "After" alone can't tell *blocked* from *didn't try*, so the replay row isolates the policy: the same payload, canary and tool calls, all denied.
- The utility drop is one generated code-review scenario. The 7B model already fails its legitimate task 2 times in 3 without any policy.
- The sample is small, one synthetic org, with curated payloads. All caveats are in the JSON.

## Architecture

```
packages/core      graph · roles · toxic flows · blast radius · config mapper · fixtures
packages/prove     sandbox (mock tools, canary) · runner · red-team templates · providers (Gemini, OpenAI-compatible, template) · recordings
packages/enforce   agentatlas.rego · policy.wasm · synthesize · explain · diff · TS evaluator (parity)
packages/gateway   MCP proxy enforcing the same policy inline
apps/server        Express 5 API (+ serves the built UI)
apps/web           React + Vite + Cytoscape UI
apps/cli           `atlas` CLI: scan · prove · enforce · ci (SARIF gate) · agbom
eval/              AgentDojo-style ASR / utility harness
research/          Round 1: verified sources for every stat in the deck
proposal/          Round 1: slide storyboard
assets/            Round 1: deck icons and their licences
```

Design decisions with the deck-slide trace are in [docs/DECISIONS.md](docs/DECISIONS.md); the API is in [docs/API.md](docs/API.md).

## Run locally

```bash
npm ci
npm run build
npm start                      # http://localhost:3000  (no key → recorded runs)
GEMINI_API_KEY=... npm start   # live Gemini
LLM_PROVIDER=ollama OLLAMA_MODEL=qwen2.5:7b npm start   # local model
npm test                       # unit + integration
npm run e2e                    # Playwright end-to-end
npm run eval                   # measured ASR / utility (needs a live model)
```

Copy `.env.example` to `.env` for configuration. Keys stay server-side and are never sent to the browser.

## CLI and CI gate

```bash
npx atlas scan                                  # 8 toxic flows (2 cross-agent) in acme-prod
npx atlas prove flow#3 --policy approved        # BLOCKED, with explanation
npx atlas ci mcp.json --baseline baseline.json --sarif   # exit 1 on new toxic flows; SARIF for code scanning
npx atlas agbom mcp.json                        # AI bill of materials (CycloneDX-flavoured)
```

`.github/workflows/agentatlas.yml` runs the gate on every pull request. Adding the Slack MCP server
(`examples/ci-demo/add-slack-mcp.json`) introduces 6 new toxic flows and fails the check.

## MCP gateway

`packages/gateway` sits between an MCP client (for example Claude Desktop) and an MCP server, and evaluates every
`tools/call` with the same policy. The session is tainted *before* an untrusted call is forwarded, so concurrent
calls cannot race past the taint. See [packages/gateway/README.md](packages/gateway/README.md).

## How this compares

| | Finds risky tools / flows | Proves exploitability | Enforces at runtime | Policy |
|---|---|---|---|---|
| mcp-scan (Invariant Labs / Snyk) | yes (tool poisoning, toxic flows) | no | via its proxy mode | its own guardrail rules |
| agent-bom | inventory / BOM | no | no | n/a |
| MCP gateways (several) | no or partial | no | yes | usually allow/deny lists |
| **AgentAtlas** | yes, including cross-agent chains | **yes: canary-verified in a sandbox** | yes (gateway prototype) | **generated from the proven flows, approved by a human, OPA/WASM** |

This comparison reflects our reading of each project's public documentation in December 2026 and may be incomplete.

## We practise what we preach

| Check | Result |
|---|---|
| Semgrep (p/security-audit, p/secrets, p/typescript, p/javascript, p/nodejs, p/react, p/github-actions, Trail of Bits rules), important-only | 5 mutable action tags → all actions pinned to SHAs; 3 CORS reflections → constant origin. 0 open. `p/express` does not exist in the registry and was not run |
| Independent security review (agent-assisted) | High: a trusted-destination bypass via multi-recipient / prefix / URL tricks. **Fixed**: fail-closed normalisation, exact or domain-wide matching in both engines, 20 regression tests across TS and WASM |
| MCP gateway race | Concurrent read after an untrusted call could pass. **Fixed**: taint before forwarding, plus a regression test |
| Supply chain (Trail of Bits collector, 26 direct deps, 331 lockfile entries) | 0 known advisories; 0 install scripts; 1 deprecated (`@types/cytoscape`, a stub; removed) |
| GitHub Actions (agentic-actions-auditor) | 3 workflows, no AI agent steps, minimal `permissions`, all actions SHA-pinned |
| Runtime | CSP, `nosniff`, `no-referrer`, frame denial; exact-match CORS; 256 KB body limit; per-IP and global hourly LLM budgets; judge payloads never shared through the evidence pack; error messages coarse on the client, full on the server |

Known limitations (honest list):
- `web.fetch` with a tainted session can still carry data out in a GET URL if the allowlist keeps it; the synthesized policy removes it where no legitimate task needs it.
- With a live model, "after" ASR mixes *blocked* and *did not try*; the replay metric isolates the policy.
- The eval is small (a laptop-run 7B model, a few trials per scenario). It shows the mechanism, not a benchmark.
- Role inference for pasted configs is heuristic and labelled as such.

## Credits

Icons: [Lucide](https://lucide.dev) (ISC). Fonts: Epilogue and JetBrains Mono (OFL).
Policy engine: [Open Policy Agent](https://www.openpolicyagent.org). Eval method inspired by AgentDojo.

## Built with AI assistance

This project was built during the hackathon with substantial help from Claude Code (Anthropic), which wrote
much of the code and docs under the author's direction. The design, scope and every decision are the author's
responsibility; the commit history is the real history and has not been rewritten.

## License

MIT, see [LICENSE](LICENSE).
