import { acmeProd, mapConfig, scan } from '@agentatlas/core';
import type { Flow, OrgSpec, ScanResult } from '@agentatlas/core/src/types';
import { readFileSync } from 'node:fs';

/** "acme-prod" -> the demo org; any other argument is a path to an MCP config (claude_desktop_config.json / mcp.json). */
export function loadOrg(target = 'acme-prod'): { spec: OrgSpec; warnings: string[] } {
  if (target === 'acme-prod') return { spec: acmeProd, warnings: [] };
  return mapConfig(readFileSync(target, 'utf8'));
}

export const SARIF_RULE = 'agentatlas/toxic-flow';

/** SARIF 2.1.0 log: one error result per toxic flow not accepted in the baseline. */
export function toSarif(flows: Flow[], artifactUri: string) {
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: {
        driver: {
          name: 'AgentAtlas',
          informationUri: 'https://github.com/agentatlas/agentatlas',
          version: '0.1.0',
          rules: [{
            id: SARIF_RULE,
            name: 'ToxicAgentFlow',
            shortDescription: { text: 'New toxic agent flow: untrusted input can reach sensitive data and an exfiltration sink' },
            fullDescription: { text: 'An agent that reads attacker-controllable content also holds a tool that reads sensitive data and a tool that can send data out. A prompt injection can chain them (OWASP LLM01).' },
            helpUri: 'https://owasp.org/www-project-top-10-for-large-language-model-applications/',
            defaultConfiguration: { level: 'error' },
            properties: { tags: ['security', 'prompt-injection', 'ai-agents'] },
          }],
        },
      },
      results: flows.map((f) => ({
        ruleId: SARIF_RULE,
        ruleIndex: 0,
        level: 'error',
        message: { text: `Toxic flow ${f.title} (agents: ${f.agents.join(' > ')}), blast radius ${f.blastRadius}/100. Remove a capability or enforce the AgentAtlas policy, then add it to the baseline.` },
        locations: [{ physicalLocation: { artifactLocation: { uri: artifactUri }, region: { startLine: 1 } } }],
        partialFingerprints: { flowId: f.id },
        properties: { blastRadius: f.blastRadius, kind: f.kind },
      })),
    }],
  };
}

/** CycloneDX-flavoured Agent Bill of Materials. */
export function toAgbom(spec: OrgSpec, result: ScanResult) {
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: { timestamp: new Date().toISOString(), tools: { components: [{ type: 'application', name: 'AgentAtlas', version: '0.1.0' }] }, component: { type: 'application', name: spec.org } },
    components: spec.agents.map((a) => ({ type: 'application', 'bom-ref': `agent:${a.id}`, name: a.id, description: a.purpose, properties: [{ name: 'agentatlas:kind', value: 'agent' }] })),
    services: spec.servers.map((s) => ({
      'bom-ref': `server:${s.id}`,
      name: s.id,
      description: s.label,
      authenticated: (s.credentials ?? []).length > 0,
      properties: [
        { name: 'agentatlas:kind', value: 'mcp_server' },
        ...(s.inferred ? [{ name: 'agentatlas:inferred', value: 'true' }] : []),
        ...s.tools.map((t) => ({ name: `agentatlas:tool:${t.name}`, value: t.roles.join(',') || 'none' })),
      ],
    })),
    dependencies: spec.agents.map((a) => ({ ref: `agent:${a.id}`, dependsOn: a.servers.map((s) => `server:${s}`) })),
    properties: [{ name: 'agentatlas:toxicFlows', value: String(result.flows.length) }],
  };
}
