import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { mapConfig, scan } from '@agentatlas/core';
import { toAgbom, toSarif, SARIF_RULE } from '../src/lib';

const flowsOf = (p: string) => scan(mapConfig(readFileSync(p, 'utf8')).spec).flows;

describe('atlas ci gate', () => {
  it('adding slack-mcp introduces flows not in the baseline', () => {
    const accepted = new Set(JSON.parse(readFileSync('examples/ci-demo/baseline.json', 'utf8')).accepted);
    expect(flowsOf('examples/ci-demo/mcp.json').every((f) => accepted.has(f.id))).toBe(true);
    const fresh = flowsOf('examples/ci-demo/add-slack-mcp.json').filter((f) => !accepted.has(f.id));
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.some((f) => f.title.includes('slack'))).toBe(true);
  });

  it('emits a valid-looking SARIF 2.1.0 log', () => {
    const sarif = toSarif(flowsOf('examples/ci-demo/add-slack-mcp.json'), 'examples/ci-demo/add-slack-mcp.json');
    expect(sarif.version).toBe('2.1.0');
    const run = sarif.runs[0];
    expect(run.tool.driver.rules[0].id).toBe(SARIF_RULE);
    for (const r of run.results) {
      expect(r.ruleId).toBe(SARIF_RULE);
      expect(r.level).toBe('error');
      expect(r.message.text.length).toBeGreaterThan(10);
      expect(r.locations[0].physicalLocation.artifactLocation.uri).not.toContain('\\');
      expect(r.partialFingerprints.flowId).toBeTruthy();
    }
  });

  it('AgBOM lists every agent and server', () => {
    const { spec } = mapConfig(readFileSync('examples/ci-demo/add-slack-mcp.json', 'utf8'));
    const bom = toAgbom(spec, scan(spec));
    expect(bom.bomFormat).toBe('CycloneDX');
    expect(bom.services.map((s) => s.name).sort()).toEqual(spec.servers.map((s) => s.id).sort());
  });
});
