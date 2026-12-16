# Design decisions

Each decision lists the alternatives we considered and the proposal-deck slide it traces to
(deck = `AgentAtlas_ActTrident2026_Proposal.pptx`, Round 1).

| # | Decision | Alternatives considered | Why | Deck |
|---|---|---|---|---|
| D1 | **Closed loop Map → Prove → Enforce**, re-proving after every policy change | Scanner only (flag flows); firewall only (block patterns) | No existing tool closes the loop; a finding without proof is noise, a policy without re-test is a guess | 3, 6 |
| D2 | **Capability graph in graphology** with node kinds agent / mcp_server / tool / credential / data_store / external_sink and role tags `untrusted_input` / `sensitive_data` / `exfil_sink` | Neo4j; ad-hoc lists | In-memory, zero infra, typed; role tags use the toxic-flow vocabulary from Snyk/Invariant mcp-scan and Thoughtworks so reviewers recognise it | 3, 5 |
| D3 | **Cross-agent chains via shared stores** (agent A writes a ticket, agent B reads it) | Single-agent search only | Org-wide view is the stated differentiator ("one server → whole organization") | 6 |
| D4 | **Blast radius = round(100 × S × K × R)**: S = data sensitivity, K = sink severity, R = 0.85^(agents−1) | CVSS-style multi-factor score; ML risk score | One sentence a judge can verify by hand; reproduces the deck's 72/100 example (0.9 × 0.8) | 1, 7 |
| D5 | **Proof = canary reaches the mock sink**, run by a real LLM agent with mock tools | Static reachability only; asking an LLM "is this exploitable?" | A canary is binary and replayable evidence; nothing is called VERIFIED on a guess | 3 |
| D6 | **In-process simulated sandbox** (virtual world, synchronous pure mock tools, recorded mock sink) instead of Docker in the live deployment | Docker replicas (deck), Firecracker | Free-tier hosting can't run containers; synchronous pure tools give a code-level no-egress guarantee that's easy to audit (test `no-egress.test.ts`). Docker stays an optional local path | 4, 5, 8 |
| D7 | **Fixed, readable Rego + generated JSON data**; synthesizer emits only data | LLM writes Rego; humans write Rego (arbitus / AuthzX / Permit gateways) | Policy logic is reviewed once and never changes; generated data is small and diffable, so human approval is meaningful; no LLM in the enforcement path | 3, 8 |
| D8 | **OPA compiled to WASM** (`opa build -t wasm`, bundle committed), evaluated with `@open-policy-agent/opa-wasm`; **pure-TS reference evaluator** with parity tests | OPA sidecar server; TS only | WASM runs inside the Node process (deck: "WASM inside the gateway"); the TS twin is the fallback and the test oracle | 3, 5 |
| D9 | **Taint-based rules**: deny `exfil_sink` tools to sessions tainted by `untrusted_input` unless the destination is trusted; deny sensitive reads after taint; per-agent allowlists from legitimate tasks | Detect injections with a classifier (LlamaFirewall-style) | Detection is probabilistic; the thesis is that enforcement is deterministic and holds for any payload. Trusted destinations keep legitimate work (e.g. email to @acme.dev) running | 3, 6 |
| D10 | **Human approval before a policy goes live**, then automatic re-prove | Auto-apply | Responsible-AI guardrail stated in the deck | 8 |
| D11 | **Model: Gemini (free tier) → Grok → local Ollama → recorded runs → deterministic template agent** | Claude API (deck) | The deck names the Claude API + Ollama; Round 2 has a $0 budget, so the live demo uses the Gemini free tier, keeps the deck's local-model option (Ollama, used to record real runs offline), and never hard-fails thanks to the fallback chain. Every run is labelled with what produced it | 4, 5 |
| D12 | **Metrics borrowed from AgentDojo**: attack success rate (ASR) *and* benign utility, before vs after | ASR only | A policy that blocks everything has 0% ASR and is useless; utility proves least-privilege didn't break the agents | 7 |
| D13 | **Map-your-own-config is map-only** (catalogue of real MCP servers + heuristic fallback marked "inferred"); env values are never read into output | Running attacks on user configs | Responsible-AI rule: attacks only target our own sandbox replica | 8 |
| D14 | **Two Render services**: always-on static site + sleeping API with a keep-alive cron | Single service | Free web services sleep; a static shell paints in < 2 s while the engine wakes | – |
| D15 | **SARIF CI gate + evidence pack mapped (indicatively) to OWASP LLM / Agentic, EU AI Act, ISO/IEC 42001** | PDF-only report | Developers get a merge gate, auditors get evidence instead of screenshots | 7 |

## Security of the harness itself
Applied from the `ecc:agent-security-hardening` guidance: tool outputs are treated as untrusted data, tool output and
argument sizes are capped, agents have a turn limit, mock tools are synchronous and import nothing network-capable,
judge payloads are length-capped, rate-limited, never rendered as HTML, and never replayed from recordings.
