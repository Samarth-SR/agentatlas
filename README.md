<div align="center">

# AgentAtlas

### Prompt injection can't be reliably detected, so AgentAtlas makes it harmless instead.

**Map** every path an attacker can take through your AI agents · **Prove** which ones really leak · **Enforce** a policy that holds whatever the payload says

[**▶ Live demo**](https://agentatlas-web.onrender.com) · [Judge mode in 90 s](https://agentatlas-web.onrender.com) · [How it works](docs/WALKTHROUGH.md) · [Results](#measured-results)

[![CI](https://github.com/Samarth-SR/agentatlas/actions/workflows/ci.yml/badge.svg)](https://github.com/Samarth-SR/agentatlas/actions/workflows/ci.yml)
![Policy](https://img.shields.io/badge/policy-OPA%20Rego%20%E2%86%92%20WASM-4B6E5A)
![LLM](https://img.shields.io/badge/live%20agent-Gemini%202.5%20Flash-4B6E5A)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

![AgentAtlas: attack verified, policy approved, same attack blocked](demo/agentatlas-hero.gif)

| **8 / 8** | **33% → 0%** | **95% → 92%** | **8 toxic flows** |
|:---:|:---:|:---:|:---:|
| real successful attacks blocked when replayed under the policy | attack success rate, before → after | legitimate tasks still succeed | found across 14 agents, 2 crossing agents |

</div>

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

## Try it in 90 seconds

Open **[agentatlas-web.onrender.com](https://agentatlas-web.onrender.com)**:

1. **Judge mode**: a hands-free 6-step tour. Map → attack **VERIFIED** → human approves policy → same attack **BLOCKED** → legitimate work still OK → measured results.
2. **Try to break it**: write your own injection and throw it at the protected agent. Reword it any way you like; the policy doesn't read the text.
3. **Map your config**: paste your Claude Desktop / Cursor / VS Code `mcp.json` and see your own toxic flows. Mapping only: nothing is ever run against your tools.
4. **Evidence pack**: one-click JSON for your GRC team, mapped to OWASP LLM Top 10, MITRE ATLAS, NIST AI RMF, ISO 42001 and the EU AI Act (indicative mappings).

<table><tr>
<td><img src="demo/landing.png" alt="Map: capability graph with toxic flows"/><br/><sub><b>Map:</b> every agent, server and tool, with toxic flows ranked by blast radius</sub></td>
<td><img src="demo/attack.png" alt="Approve: synthesized least-privilege policy"/><br/><sub><b>Approve:</b> the synthesized least-privilege policy (45 tools removed, 16 guardrails), waiting for a human</sub></td>
<td><img src="demo/blocked.png" alt="Enforce: attack blocked with explanation"/><br/><sub><b>Enforce:</b> the same attack is denied, with the rule, the taint source and the fix</sub></td>
</tr></table>

## What's implemented so far

| Capability | Status |
|---|---|
| Capability graph, toxic-flow search (incl. cross-agent chains), blast-radius scoring | ✅ Working, runs on every request |
| Sandboxed exploit proof with canary secrets (mock tools, zero network egress) | ✅ Working |
| Live LLM victim agent (Gemini 2.5 Flash; any OpenAI-compatible model, e.g. Grok or local Ollama) | ✅ Working on the live demo |
| Policy synthesis → human approval → OPA Rego compiled to WASM → re-attack | ✅ Working |
| Explainable denials and evidence pack | ✅ Working |
| Measured eval harness (ASR / utility, before vs after, replay) | ✅ Working, [results](#measured-results) |
| `atlas` CLI + GitHub Actions CI gate with SARIF code-scanning output | ✅ Working |
| AI bill of materials (AgBOM, CycloneDX-style) | ✅ Working |
| Inline MCP gateway enforcing the same policy in front of real MCP servers | ✅ Prototype |
| Multi-tenant SaaS, persistent approvals, SSO | 🗺️ Roadmap |

The demo org `acme-prod` (14 agents, 23 MCP servers, 61 tools) is a realistic fixture; its `github-mcp-incident` scenario reproduces the real attack pattern Invariant Labs disclosed in May 2025. Tools are mocks, so no real system is ever touched. When the live model declines an attack, the demo shows a labelled recording of a real model run instead, so the walkthrough never stalls.

## Measured results

Real runs, 3 trials × 8 scenarios, before and after the policy ([`eval/results.json`](eval/results.json)):

| | Attack success rate | Legitimate tasks succeed |
|---|---|---|
| Before (no policy) | **33%** (8 / 24) | 94.9% |
| After (approved policy) | **0%** (0 / 24) | 92.3% |
| The 8 successful attacks, replayed call for call under the policy | **8 / 8 blocked** | |

The replay row is the key number: it takes every attack that actually worked and re-issues the exact same tool calls
(same payload, same canary) through the policy. All of them are denied, which shows the block comes from the policy, not from luck.
Model: qwen2.5:7b (local). Method inspired by AgentDojo; full caveats in the JSON.

## Architecture

```mermaid
flowchart LR
  CFG["MCP configs / org inventory"] --> MAP["Map<br/>capability graph · toxic flows · blast radius"]
  MAP --> PROVE["Prove<br/>red-team payload · sandboxed LLM agent · canary"]
  PROVE -->|VERIFIED flows| SYN["Synthesize<br/>least-privilege policy data"]
  SYN --> HUMAN{"Human approves"}
  HUMAN --> OPA["OPA Rego → WASM<br/>deterministic decisions"]
  OPA --> RE["Re-attack: BLOCKED<br/>legit tasks: OK"]
  OPA --> GW["MCP gateway<br/>runtime enforcement"]
  MAP --> CI["atlas ci<br/>PR gate · SARIF"]
```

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

Design decisions are in [docs/DECISIONS.md](docs/DECISIONS.md); the API is in [docs/API.md](docs/API.md).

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

A security tool should survive its own medicine. Before shipping we ran:


| Check | Result |
|---|---|
| Semgrep: 8 rulesets incl. Trail of Bits rules | All findings fixed (actions pinned to SHAs, CORS hardened): **0 open** |
| Independent security review | High: a trusted-destination bypass via multi-recipient / prefix / URL tricks. **Fixed**: fail-closed normalisation, exact or domain-wide matching in both engines, 20 regression tests across TS and WASM |
| MCP gateway race | Concurrent read after an untrusted call could pass. **Fixed**: taint before forwarding, plus a regression test |
| Supply chain (Trail of Bits collector, 26 direct deps, 331 lockfile entries) | 0 known advisories; 0 install scripts; 1 deprecated (`@types/cytoscape`, a stub; removed) |
| GitHub Actions (agentic-actions-auditor) | 3 workflows, no AI agent steps, minimal `permissions`, all actions SHA-pinned |
| Runtime | CSP, `nosniff`, `no-referrer`, frame denial; exact-match CORS; 256 KB body limit; per-IP and global hourly LLM budgets; judge payloads never shared through the evidence pack; error messages coarse on the client, full on the server |

## Roadmap

- Persistent, versioned policy approvals and an audit log
- Production-hardened MCP gateway with destination-level controls for fetch-style tools
- Connectors for agent platforms beyond MCP configs
- Larger evals across more models and adaptive attackers

## Credits

Icons: [Lucide](https://lucide.dev) (ISC). Fonts: Epilogue and JetBrains Mono (OFL).
Policy engine: [Open Policy Agent](https://www.openpolicyagent.org). Eval method inspired by AgentDojo.

## Built with AI assistance

Built by Samarth S R for ActTrident AI Hackathon 2026, using Claude Code (Anthropic) as a coding assistant to speed up implementation. The idea, research and design come from Round 1 of this repository's history.

## License

MIT, see [LICENSE](LICENSE).
