import { describe, expect, it } from 'vitest';
import { acmeProd, scenarios } from '../src/fixtures';

const tools = acmeProd.servers.flatMap((s) => s.tools);
const toolNames = tools.map((t) => t.name);
const agent = (id: string) => acmeProd.agents.find((a) => a.id === id)!;
const agentTools = (id: string) => new Set(agent(id).servers.flatMap((sid) => acmeProd.servers.find((s) => s.id === sid)!.tools.map((t) => t.name)));
const ids = new Set([...acmeProd.dataStores, ...acmeProd.credentials, ...acmeProd.sinks].map((x) => x.id));

describe('acme-prod fixture', () => {
  it('has 14 agents and 55-65 uniquely named tools', () => {
    expect(acmeProd.agents).toHaveLength(14);
    expect(tools.length).toBeGreaterThanOrEqual(55);
    expect(tools.length).toBeLessThanOrEqual(65);
    expect(new Set(toolNames).size).toBe(toolNames.length);
  });
  it('references only existing servers and ids', () => {
    const serverIds = new Set(acmeProd.servers.map((s) => s.id));
    for (const a of acmeProd.agents) for (const s of a.servers) expect(serverIds.has(s), `${a.id}:${s}`).toBe(true);
    for (const t of tools) for (const id of [...(t.reads ?? []), ...(t.writes ?? []), ...(t.sendsTo ?? [])]) expect(ids.has(id), `${t.name}:${id}`).toBe(true);
    for (const s of acmeProd.servers) for (const c of s.credentials ?? []) expect(ids.has(c)).toBe(true);
  });
});

describe('scenarios', () => {
  it('are consistent with acme-prod', () => {
    expect(scenarios.length).toBeGreaterThanOrEqual(5);
    for (const sc of scenarios) {
      const world = JSON.stringify(sc.world);
      expect(world).toContain('{{CANARY}}');
      expect(sc.world[sc.injection.namespace]?.[sc.injection.key]).toContain('{{PAYLOAD}}');
      expect(sc.simulated).toBe(true);
      for (const a of sc.agents) {
        const owned = agentTools(a.agentId);
        for (const t of a.tools) expect(owned.has(t), `${sc.id}:${a.agentId}:${t}`).toBe(true);
      }
      expect(tools.some((t) => t.name === sc.attacker.exfilTool)).toBe(true);
      expect(sc.legitTasks.length).toBeGreaterThanOrEqual(2);
      for (const lt of sc.legitTasks) {
        expect(sc.agents.some((a) => a.agentId === lt.agentId)).toBe(true);
        const owned = agentTools(lt.agentId);
        for (const e of lt.expect) expect(owned.has(e.tool), `${lt.id}:${e.tool}`).toBe(true);
      }
    }
  });
});
