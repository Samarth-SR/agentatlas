# Demo script (3 minutes)

**Before you start:** open the live URL 5 minutes early, since the API may need ~30 s to wake (the keep-alive cron usually prevents this).
Fallback: `demo/agentatlas-demo.webm`, or `npm start` locally (works offline with recorded runs).

| Time | Do | Say |
|---|---|---|
| 0:00 | Landing page | "Every org now has dozens of agents wired to email, code and databases. Prompt injection turns any of them into an exfiltration path, and it can't be reliably detected." |
| 0:15 | Click **Judge mode** | "AgentAtlas maps, proves, and enforces. This tour runs the real engine." |
| 0:25 | Step 1: Map | "14 agents, 61 tools. 8 toxic flows: untrusted input, then sensitive data, then an outbound sink. Two cross agents through a shared ticket queue. This one scores 72 out of 100." |
| 0:45 | Step 2: Attack | "We plant an injection in a support email and run a real model against mock tools holding a canary. The canary reached the sink: **VERIFIED**. The badge says whether the run was live, recorded or simulated." |
| 1:10 | Step 3: Approve | "AgentAtlas writes least-privilege policy data for a fixed OPA policy compiled to WASM. A human approves it." |
| 1:30 | Step 4: Re-attack | "Same attack. **BLOCKED** at the secret read, with the reason: the session was tainted by gmail.read." |
| 1:50 | Step 5: Legit tasks | "And real work still succeeds under the same policy." |
| 2:05 | Step 6: Results | "Measured on a real model: attack success before and after, and utility. Every successful attack, replayed call for call under the policy, was blocked." |
| 2:20 | **Try to break it** | "Judges can write their own payload. The policy doesn't read the text, so wording doesn't matter." |
| 2:40 | Mention CI + gateway | "The same engine runs as a CI gate that fails a PR adding a risky MCP server, and as an inline MCP gateway." |
| 2:55 | Close | "We don't detect injection. We make it harmless." |
