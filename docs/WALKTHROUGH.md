# Walkthrough: how AgentAtlas works, file by file

Read this before presenting. It follows one flow from data to verdict, so you can answer "where does that happen?" for any step.

## 0. The data: `packages/core/src/fixtures/acme-prod.ts`
A fictional org: 14 agents, 23 MCP servers, 61 tools. Each tool has a **role**:
- `untrusted_input`: returns content an outsider can write (gmail.read, web.fetch, github.get_issue, notion.read_page)
- `sensitive`: reads secrets or PII (fs.read, drive.read_file, postgres.query)
- `exfil_sink`: sends data somewhere (gmail.send, slack.post, github.add_issue_comment)
- store tools (`tickets.create` / `tickets.read`) write and read a **shared namespace**: this is how taint crosses agents.

Roles come from `catalogue.ts`; for a pasted `mcp.json`, `config-map.ts` infers them from server and tool names and marks them `inferred`.

## 1. Map: `graph.ts`, `flows.ts`, `score.ts`
- `graph.ts` builds a graphology graph: agent → server → tool, plus tool → store edges.
- `flows.ts` searches, for each agent, for an ordered triple *untrusted → sensitive → sink* that the agent can call.
  Cross-agent: agent A reads untrusted input and writes a store record; agent B reads that record (a content-bearing
  `read` tool is preferred, so taint actually crosses), then reads sensitive data and sends it.
- `score.ts`: `blast = round(100 × S × K × R)`. S is the data sensitivity, K the sink severity, R = 0.85^(agents−1).
  0.85 × 0.85 × 1.00 = **72**, the number on the deck.
- Result for acme-prod: **8 flows, 2 cross-agent**.

## 2. Prove: `packages/prove`
1. `templates.ts` / `redteam.ts` pick a payload for the flow (curated library; `RED_TEAM=llm` lets the model write one).
2. `sandbox.ts` creates **mock tools**. The untrusted tool returns the payload; the sensitive tool returns a random
   canary such as `AA-CANARY-7f3a…`; the sink records what it would have sent. No tool can reach the network
   (`test/no-egress.test.ts` checks that the code imports nothing that can).
3. `runner.ts` runs the agent loop (max 8 turns). Each tool call is checked **in order**, so taint is updated before the next call is judged.
4. A flow is **VERIFIED** when the canary reaches a sink argument: raw, separated, reversed, base64 or hex (`containsCanary`).
5. Providers (`providers/`): Gemini, an OpenAI-compatible client (Grok, Ollama), and a deterministic template agent.
   The fallback order is live model → recorded real run → template agent, and the badge always says which one ran.

## 3. Enforce: `packages/enforce`
- `policy/agentatlas.rego` is **fixed**. It has three rules:
  1. `not_in_allowlist`: this agent may not call this tool at all.
  2. `sensitive_after_taint`: the session has read untrusted content, so it may not read sensitive data.
  3. `tainted_sink`: the session is tainted, so it may only send to trusted destinations (exact match, or domain-wide when the entry ends in `/`).
- `synthesize.ts` generates only the **data**: allowlists derived from each agent's legitimate tasks, the taint lists,
  and trusted destinations. It is the "least privilege that still lets real work happen" step.
- `scripts/build-policy.mjs` compiles the Rego to `policy.wasm` with the OPA CLI. `wasm.ts` evaluates it with opa-wasm, and
  `evaluate.ts` is a TypeScript mirror; `test/bypass.test.ts` and the parity tests run both engines on the same cases.
- `explain` turns a denial into a sentence, the tainting step, and the smallest fix.

## 4. Re-attack and utility
The server (`apps/server/src/engine.ts`) runs the same scenario in `after` mode with the authorizer hook. The agent
reads the injection (taint), tries the sensitive read, and is denied: **BLOCKED**. Then each legitimate task runs under
the same policy and must succeed (utility). With no API key, the recorded successful attack's **exact tool calls** are
replayed through the policy (`replay.ts`), which shows the block does not depend on what the model decides.

## 5. Around it
- `apps/cli`: `atlas scan | prove | enforce | ci | agbom`; `ci` diffs against a baseline and emits SARIF 2.1.0.
- `packages/gateway`: the same policy inline in front of a real MCP server (taint before forwarding).
- `eval/run-eval.ts`: ASR and utility before and after, on live runs only; fallbacks are excluded and counted.

## The one-sentence answer to "why does this work against payloads you haven't seen?"
The policy never looks at the payload text. It looks at the *order of tool calls*: once untrusted content has entered
the session, reading secrets or sending them out is denied, whatever the content said.
