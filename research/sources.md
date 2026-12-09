# Verified sources (checked 2026-12-09)

Method: each number was confirmed by fetching the page (WebFetch) and matching the quoted sentence. Where the primary page returned HTTP 403, a reputable secondary copy was used and flagged. Quotes are verbatim as returned by the fetch.

## S1: Gartner expects 40% of enterprise apps to feature task-specific AI agents by 2026
- Exact quote: "40% of enterprise applications are expected to feature task-specific artificial intelligence agents by 2026," ... "a significant rise from less than 5% today."
- Source: IT Brief Australia, "AI agents to power 40% of enterprise apps by 2026, says Gartner", 27 Aug 2025 (quotes the Gartner press release of 26 Aug 2025: "Gartner Predicts 40% of Enterprise Apps Will Feature Task-Specific AI Agents by 2026, Up from Less Than 5% in 2025")
- URL: https://itbrief.com.au/story/ai-agents-to-power-40-of-enterprise-apps-by-2026-says-gartner
- Primary Gartner URL (returned 403 to fetch, not read directly): https://www.gartner.com/en/newsroom/press-releases/2025-08-26-gartner-predicts-40-percent-of-enterprise-apps-will-feature-task-specific-ai-agents-by-2026-up-from-less-than-5-percent-in-2025
- Use on slide: "Gartner: 40% of enterprise apps will embed task-specific AI agents by 2026 (up from <5% in 2025)". This is a forecast, so label it as a prediction.

## S2: 13% of organizations reported breaches of AI models or applications; 97% of those lacked AI access controls
- Exact quote: "13% of organizations reported breaches of AI models or applications" and "Of those compromised, 97% report not having AI access controls in place."
- Source: IBM Newsroom, "IBM Report: 13% of organizations reported breaches of AI models or applications, 97% of which reported lacking proper AI access controls", "ARMONK, N.Y., July 30, 2025" (2025 Cost of a Data Breach Report)
- URL: https://newsroom.ibm.com/2025-07-30-ibm-report-13-of-organizations-reported-breaches-of-ai-models,-97-of-which-reported-lacking-proper-ai-access-controls
- Use on slide: "13% of orgs suffered AI model/app breaches; 97% of those had no AI access controls (IBM 2025)". Caveat for the speaker: the 97% applies only to the 13% subset, not to all organizations. Do not write "97% of companies lack AI access controls".

## S3: Anthropic donated MCP to the Agentic AI Foundation under the Linux Foundation (9 Dec 2025)
- Exact quote: "Anthropic is donating MCP to the Agentic AI Foundation, a directed fund under the Linux Foundation." (also: "Dec 9, 2025")
- Source: Model Context Protocol blog, "MCP joins the Agentic AI Foundation", 2025-12-09
- URL: https://blog.modelcontextprotocol.io/posts/2025-12-09-mcp-joins-agentic-ai-foundation/
- Use on slide: "MCP is now a Linux Foundation project (Agentic AI Foundation, Dec 2025): an open standard, not one vendor's."

## S4: MCP ecosystem scale (about 10,000 active servers; over 97 million monthly SDK downloads)
- Exact quote (as extracted by the fetch tool; re-check the wording on the page before putting it on a slide): "Over 97 million monthly SDK downloads, 10,000 active servers"
- Source: Model Context Protocol blog, "MCP joins the Agentic AI Foundation", 2025-12-09 (the Linux Foundation release also describes "more than 10,000 published MCP servers" per search summary)
- URL: https://blog.modelcontextprotocol.io/posts/2025-12-09-mcp-joins-agentic-ai-foundation/
- Use on slide: "10,000+ MCP servers in the wild; 97M+ monthly SDK downloads (MCP, Dec 2025)". Re-verified 2026-12-09 (second fetch): verbatim "Over 97 million monthly SDK downloads, 10,000 active servers".

## S5: Prompt injection is LLM01 and the top risk in the OWASP Top 10 for LLM Applications 2025
- Exact quote: "LLM01:2025 Prompt Injection" (listed first of "Top 10 entries, in rank order")
- Source: OWASP GenAI Security Project, "2025 Top 10 Risk & Mitigations for LLMs and Gen AI Apps"
- URL: https://genai.owasp.org/llm-top-10/
- Use on slide: "OWASP's #1 LLM risk for 2025: Prompt Injection (LLM01)."

## S6: OWASP released a Top 10 for Agentic Applications on 9 Dec 2025
- Exact quote: "OWASP Top 10 for Agentic Applications for 2026" with release date "December 9, 2025"
- Source: OWASP GenAI Security Project, "OWASP Top 10 for Agentic Applications – The Benchmark for Agentic Security in the Age of Autonomous AI", 9 Dec 2025 (developed with "more than 100 industry experts, researchers, and practitioners")
- URL: https://genai.owasp.org/2025/12/09/owasp-top-10-for-agentic-applications/
- Use on slide: "OWASP Top 10 for Agentic Applications (Dec 2025) now names agent risks, not just LLM risks." Note: the page is branded "for 2026". Do not quote the ASI01 name from this item. The entry list was not on the fetched page.

## S7: Invariant Labs: a malicious GitHub Issue can hijack an agent using the official GitHub MCP server
- Exact quote: "The vulnerability allows an attacker to hijack a user's agent via a malicious GitHub Issue," and "Importantly, this is not a flaw in the GitHub MCP server code itself"
- Source: Invariant Labs blog, "GitHub MCP exploited" post, 2025-05-26 (experiments used Claude 4 Opus)
- URL: https://invariantlabs.ai/blog/mcp-github-vulnerability
- Use on slide: "A public GitHub issue made an agent leak private repo data: no server bug needed (Invariant Labs, May 2025)." This is the "toxic agent flow" example.

## S8: CVE-2025-6514: critical RCE in mcp-remote, CVSS 9.6
- Exact quote: "a critical (CVSS 9.6) security vulnerability in the mcp-remote project"; "The vulnerability affects mcp-remote versions 0.0.5 to 0.1.15, and is fixed since version 0.1.16."
- Source: JFrog Security Research, "CVE-2025-6514: Critical mcp-remote RCE Vulnerability" (page metadata date 2025-07-09)
- URL: https://jfrog.com/blog/2025-6514-critical-mcp-remote-rce-vulnerability/
- Use on slide: "CVE-2025-6514 (CVSS 9.6): a malicious MCP server can run OS commands on the client." The fetched article does not state a disclosure date in its body; the 2025-07-09 date comes from page metadata.

## S9: EU AI Act high-risk obligations for Annex III systems are deferred to 2 December 2027 (proposal/provisional deal, not yet confirmed as law)
- Exact quote: "High-risk obligations for stand-alone Annex III systems are deferred to 2 December 2027" and "These changes only take legal effect upon formal adoption and publication of the Omnibus in the Official Journal, expected before 2 August 2026."
- Source: Gibson Dunn, "EU AI Act Omnibus Agreement – Postponed High-Risk Deadlines and Other Key Changes" (secondary to the Commission text; the Euronews article of 19 Nov 2025 confirms "December 2027")
- URLs: https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes ; https://www.euronews.com/2025/11/19/european-commission-delays-full-implementation-of-ai-act-to-2027
- Use on slide: Do not say "high-risk rules start Aug 2026" and do not say "delayed to 2027" as settled fact. Say: "EU AI Act high-risk duties (Annex III) moved to Dec 2027 under the Digital Omnibus deal (check adoption status before presenting)." Annex I (embedded products) 2 Aug 2028 is in the Gibson Dunn quote as "by 2 August 2028".

## S10: ISO/IEC 42001:2023 published 18 Dec 2023 (first AI management system standard)
- Exact quote: not fetched verbatim. The ISO listing shows a publication date of 2023-12-18, edition 1.0, 51 pages (search-result summary of iso.org; ISO page itself not fetched).
- Source: ISO, ISO/IEC 42001:2023 (https://www.iso.org/standard/42001)
- URL: https://www.iso.org/standard/42001
- Use on slide: "ISO/IEC 42001 (Dec 2023): the first certifiable AI management system standard." Flag: confirm the date on the ISO page before using.

## S11: Meta's LlamaFirewall, open-source guardrail for AI agents, arXiv 2505.03574 (6 May 2025)
- Exact quote: Title "LlamaFirewall: An open source guardrail system for building secure AI agents"; "Submitted on 6 May 2025"
- Source: arXiv, 2505.03574 (Meta, PurpleLlama repo)
- URL: https://arxiv.org/abs/2505.03574
- Use on slide (competitor line): "Meta LlamaFirewall (May 2025): open-source guardrail for agents; covers prompt injection detection (PromptGuard 2), alignment checks, and code safety." Note the "first open-source CoT auditor" claim is a vendor claim, not verified.

## S12: Snyk acquired Invariant Labs (creator of mcp-scan), 24 June 2025
- Exact quote: not fetched verbatim. Search-result summary: "Snyk announced on June 24, 2025 that it had acquired Invariant Labs AG" (SiliconANGLE, 24 Jun 2025).
- Source: SiliconANGLE, "Snyk acquires Invariant Labs to expand AI agent security capabilities", 24 Jun 2025
- URL: https://siliconangle.com/2025/06/24/snyk-acquires-invariant-labs-expand-ai-agent-security-capabilities/
- Use on slide (competitor line): "mcp-scan is now part of Snyk (acquired Invariant Labs, June 2025)." Flag: confirm the wording on the page before quoting.

## S13: arXiv 2603.10057 is not "Agentic AI security" but "SBOMs into Agentic AIBOMs" (adjacent to the AgBOM concept)
- Exact quote: Title "SBOMs into Agentic AIBOMs: Schema Extensions, Agentic Orchestration, and Reproducibility Evaluation" (authors: Petar Radanliev, Carsten Maple, Omar Santos, Kayvan Atefi)
- Source: arXiv abstract page for 2603.10057 (fetched)
- URL: https://arxiv.org/abs/2603.10057
- Use on slide: Competitor / related-work line only: "Related work: SBOM-to-AIBOM extensions for agent supply chains (arXiv 2603.10057)." Its abstract is about provenance and reproducibility, not attack-path mapping. It is not a direct competitor.

## S14: AgBOM is an OWASP AOS spec, not a tool (competitor concept)
- Exact quote: not fetched verbatim. OWASP describes AgBOM as a comprehensive inventory of every component of an AI agent system, extending CycloneDX, SPDX and SWID. Search-result summary; the spec page was not fetched.
- Source: OWASP Agent Observability Standard, "Inspect with AgBOM" (https://aos.owasp.org/spec/inspect/)
- URL: https://aos.owasp.org/spec/inspect/
- Use on slide: "AgBOM (OWASP AOS) inventories agent components; we add attack paths on top." Also note: agent-bom (msaad00, PyPI "Open security scanner and self-hosted control plane for AI, MCP, and cloud infrastructure") is a separate tool. Its license and maintenance were not verified.

## Rejected / unverified
- **Gartner: more than 40% of agentic AI projects cancelled by end-2027** (Gartner Japan via ITmedia). Only a search-summary mention; not on a fetched page. Excluded.
- **"14,000 GitHub stars" for the GitHub MCP server** (from a search summary). Not confirmed on a page. Excluded.
- **OWASP LLM Top 10 "Version 2025 (November 2024)"** (Trend Micro). Dates conflict across sources. Use "2025" and the OWASP page only.
- **OWASP Agentic ASI01 "Agent Goal Hijack"** (TechRepublic summary). Not on the OWASP page fetched. Excluded until read from the OWASP PDF.
- **"97% of organizations lack AI access controls"**: misreading of IBM. The 97% applies only to the 13% subset. Excluded in that form.
- **EU AI Act entry into force (1 Aug 2024), GPAI obligations (2 Aug 2025), and high-risk "2 Aug 2026"**: not fetched in this pass. The Gibson Dunn page confirms the 2 Aug 2026 original date only indirectly. Needs a EUR-Lex check before use.
- **Digital Omnibus adoption status**: a source from 27 May 2026 says formal adoption was expected in "the coming weeks"; no confirmation of OJ publication was found. Today is 9 Dec 2026, so check EUR-Lex before presenting S9.
- **Gartner primary page**: HTTP 403 on fetch. S1 relies on IT Brief's quote of the Gartner press release.
