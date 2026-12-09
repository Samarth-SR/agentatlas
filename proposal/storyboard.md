# AgentAtlas: Round 1 storyboard (8 slides, approved 2026-12-09)

ActTrident AI Hackathon 2026 · 16:9 · dark cyber-minimal

**Colour rule (same on every slide):** cyan `22D3EE` = AgentAtlas and neutral structure · red `F43F5E` = attack paths only · green `22C55E` = closed or blocked only · text `E8EEF7` on `0A0F1E`.
**Type:** Arial (headings bold, body regular), Courier New for code. Both ship with PowerPoint, Google Slides and macOS.
**Icons:** Lucide (ISC). **Tech logos:** Simple Icons (CC0, still trademarks), named only, no endorsement. See `assets/LICENSES.md`.
**Stats:** `[S#]` refers to `research/sources.md`. Only verified items are used.

Arc: **hook (1) → pain (2) → answer (3) → how it's built (4–5) → why it's new (6) → why it matters (7) → trust + plan (8).**
The user asked for 7–8 slides, so the original 15-slide plan was condensed. Every Round 1 criterion keeps its own titled slide (Problem 2, Solution 3, Architecture 4, Tech Stack 5, Innovation 6, Impact 7).

| # | Title | Supporting line | Hero visual | Covers |
|---|---|---|---|---|
| 1 | **AgentAtlas** | See every path an attacker can take through your AI agents. Then close it. | Wordmark + trident motif (Map / Prove / Enforce) + 3 track badges | Title |
| 2 | **Problem: your agents hold the keys** | One poisoned web page can empty them. | Left: stat stack: 40% of enterprise apps get agents by 2026 `[S1]` · 10,000 active MCP servers `[S4]` · prompt injection is OWASP LLM01 `[S5]`. Right: red 4-hop toxic flow 🌐 page → 🤖 agent → 🔑 `.env` → ✉ `send_email` → attacker. Footnote: real precedent `[S7]` | **Problem** |
| 3 | **Solution: Map. Prove. Enforce.** | Find the path, prove it works, close it, and prove it's closed. | Trident with three prongs, each with a mini visual: capability graph with a red path + AgBOM · red-team loop with VERIFIED badge · before/after: red attack → Rego policy → green BLOCKED (**the live demo**) | **Solution**, Extra 1 |
| 4 | **System architecture** | Read-only collectors. Isolated red team. One enforcement point. | Layered flow: Collectors → Graph Engine → Red-Team Agent + Sandbox → Policy Synthesizer → MCP Gateway → Dashboard / CI Gate / Evidence. Dashed trust boundaries | **Architecture** |
| 5 | **Technology stack** | Proven parts, buildable in five days. | Logo grid in 6 groups: Core (TS, Node, pnpm) · Protocol (MCP SDK) · AI (Claude Sonnet, Ollama) · Graph & policy (graphology, OPA/Rego) · Sandbox (Docker) · Delivery (React + Cytoscape.js, GitHub Actions, SARIF/PDF) | **Tech stack** |
| 6 | **Innovation: the only full loop** | Others list, scan or guess. We prove and close. | Left: 2×2 (single server ↔ whole organization; document ↔ prove & enforce), with scanners, firewalls and AgBOM tools plotted and AgentAtlas alone top-right. Right: 4 icon "firsts" | **Innovation**, positioning |
| 7 | **Impact: from open paths to audit evidence** | Security, developers and auditors share one picture. | Concept UI trio (labelled): blast-radius dashboard · failing CI PR check · compliance pack. Below: found → verified → closed metrics + framework chips (OWASP LLM · OWASP Agentic · EU AI Act · ISO/IEC 42001). IBM stat `[S2]` | **Impact**, Extras 2–4 |
| 8 | **Responsible by design · Round 2 plan** | Attack only your own copy, in a box, with approval. | Left: 4 guardrail icons. Right: 12–16 Dec day-by-day timeline → 19 Dec live defence + "Thank you" | Responsible AI, plan, close |

Speaker notes (60–90 s script + defend-points) are in `build_deck.js` (`NOTES`), and the long-form answers are in `DEFENCE_QA.md`.
