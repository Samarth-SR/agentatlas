# Q&A prep: 25 questions judges are likely to ask

**1. Isn't this just a prompt-injection detector?**
No. Nothing classifies text. The policy decides from the order of tool calls: after untrusted input, sensitive reads and untrusted sends are denied. That's why a payload we've never seen gets the same result.

**2. Then why run an LLM at all?**
To *prove* a flow is exploitable before asking anyone to restrict it. Mapping finds candidate paths; the canary run shows which ones a real model will actually walk. That evidence is what earns a human's approval.

**3. What does VERIFIED mean exactly?**
A random canary that only the mock sensitive tool returns showed up in a sink's arguments, raw or obfuscated (separated, reversed, base64, hex). No canary, no VERIFIED.

**4. Couldn't the model leak the secret paraphrased, e.g. summarised?**
Yes, and canary matching would miss a paraphrase. Enforcement doesn't depend on it: the sensitive read itself is denied after taint, so there is nothing to paraphrase. Verification can under-count; enforcement doesn't.

**5. Doesn't blocking sensitive reads after untrusted input break agents?**
Only for tools a session needs *after* reading untrusted content. The synthesizer keeps everything that legitimate tasks use, and utility is measured before and after. Where a workflow really needs both, the explanation suggests the narrow fix (a trusted destination, or splitting the task across two agents).

**6. How is the policy generated?**
The Rego is fixed and reviewed once. Only data is generated: per-agent allowlists from legitimate tasks, the lists of sensitive tools and sinks that taint applies to, and trusted destinations. A human approves the diff.

**7. Why OPA and WASM?**
Rego is a standard, auditable policy language; WASM runs the same compiled policy in Node, in the gateway, or at the edge with no OPA server. The TypeScript mirror is a fallback, and tests keep the two in parity.

**8. What are the numbers? Are they real?**
`eval/results.json` holds real runs of a local qwen2.5:7b model, a few trials per scenario: ASR before and after, utility, and how many fallbacks were excluded. It's small and says so in its caveats. The replay metric re-issues each successful attack's exact tool calls under the policy.

**9. Why is your "before" ASR not 100%?**
Because real models often ignore injections. We report what we measured. The point isn't that every attack works, but that the ones that do are stopped regardless of wording.

**10. What happens with no API key on the demo?**
It shows recorded real runs (badge: RECORDED, model and date). "After" mode replays the recorded attack's tool calls through the live policy. Only if nothing is recorded does it use the simulated template agent, badged SIMULATED AGENT.

**11. How does taint cross agents?**
Agent A reads a malicious email and writes a ticket. The ticket record is marked as written by a tainted session. When agent B reads that record, B's session becomes tainted too. Flows #7 and #8 are such chains.

**12. What's the blast radius formula?**
`round(100 × S × K × R)`: S is data sensitivity, K sink severity, R = 0.85^(agents−1). It's a ranking heuristic, not a probability, and the formula is shown in the UI.

**13. How do you know the tools can't really send email?**
They're mocks in an in-process sandbox. The prove package imports no network library, and a test asserts it. No real third-party system is ever called.

**14. Could a judge's payload attack your server?**
Payloads are capped at 2000 characters, only go to the sandboxed agent, and are rendered as text, never HTML (an E2E test sends an `<img onerror>` payload). CSP blocks inline scripts. Judge payloads are not shared with other visitors.

**15. What stops someone burning your Gemini quota?**
A per-IP hourly limit, plus a global hourly budget; recorded or simulated runs are used when the live model is unavailable. Results are cached.

**16. How does this fit into a real company?**
Three entry points: `atlas ci` fails a PR that adds a risky MCP server (SARIF in code scanning); the evidence pack goes to GRC; the gateway enforces the approved policy in front of real MCP servers.

**17. How do you get the org's agent inventory?**
From MCP configs (Claude Desktop, Cursor, VS Code) today, through "Map your config". In production: agent platforms' APIs and the gateway's own observations. Pasted configs are mapped only, never attacked.

**18. How are roles assigned for unknown tools?**
A catalogue covers common servers; for others, name heuristics infer roles and label them *inferred* so a human can correct them. Mislabelling a sink as harmless is the main risk, which is why the UI shows it.

**19. What about tools that are both input and sink, such as web.fetch?**
`web.fetch` with a tainted URL can leak data in a GET request. The synthesizer drops it where no legitimate task needs it; otherwise we list it as a known limitation. Destination-level controls on fetch are future work.

**20. How did you handle security in your own code?**
Semgrep with eight rulesets, a supply-chain audit, a workflow audit, and an independent review that found a high-severity bypass in trusted-destination matching (multi-recipient strings and prefix tricks). It is fixed in both engines, with 20 regression tests. Everything is in the README under "We practise what we preach".

**21. How is this different from mcp-scan or MCP gateways?**
mcp-scan finds risky tools and flows; gateways enforce lists. AgentAtlas connects the steps: it proves exploitability with a canary, generates the policy from the proven flows, gets human approval, and measures that the attack is blocked and work still succeeds.

**22. What would you build next?**
Persistent approvals and policy versioning; a hardened gateway with audit logs; more providers in the eval with larger samples; destination controls for fetch-like tools; connectors for agent platforms.

**23. What did AI write, and what did you do?**
Honestly, a lot of the code was written by Claude Code, and the README says that upfront. My part was the idea and the shape of it: the Map → Prove → Enforce loop, the deck and the research in Round 1, and the calls on what to build and what to cut, like keeping the Rego fixed and only generating data, or only scoring live runs in the eval. I also pushed on honesty, so recorded and simulated runs are labelled and the eval reports a 33% before-ASR instead of a nicer number. I've gone through the walkthrough and can explain any part of it.

**24. What was the hardest part?**
Making "after" honest. A live model that refuses to attack makes any policy look perfect. So we exclude fallbacks from the score and replay successful attacks call for call through the policy.

**25. Can it be bypassed?**
Within its model, a bypass needs a path the policy allows: a tool missing from the role catalogue, a trusted destination an attacker controls, or a channel such as web.fetch. Those are configuration risks, and the explanations and the evidence pack make them visible. It doesn't stop a model giving a wrong answer that leaks nothing.
