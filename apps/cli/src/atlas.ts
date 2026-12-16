#!/usr/bin/env node
// atlas scan|prove|enforce|ci|agbom: the AgentAtlas loop from the terminal.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { scan } from '@agentatlas/core';
import type { Flow } from '@agentatlas/core/src/types';
import { createEngine } from '../../server/src/engine';
import { loadOrg, toAgbom, toSarif } from './lib';

const [cmd, ...rest] = process.argv.slice(2);
const opt = (k: string) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
const positional = rest.filter((a, i) => !a.startsWith('--') && !rest[i - 1]?.startsWith('--'));
const line = (f: Flow) => `flow#${f.n}  ${String(f.blastRadius).padStart(3)}/100  ${f.kind === 'cross_agent' ? 'CROSS-AGENT ' : ''}${f.title}   [${f.agents.join(' > ')}]`;

async function main() {
  switch (cmd) {
    case 'scan': {
      const { spec, warnings } = loadOrg(positional[0]);
      const r = scan(spec);
      warnings.forEach((w) => console.warn(`warning: ${w}`));
      console.log(`${spec.org}: ${r.stats.agents} agents · ${r.stats.servers} MCP servers · ${r.stats.tools} tools · ${r.stats.flows} toxic flows (${r.stats.crossAgent} cross-agent)`);
      r.flows.forEach((f) => console.log('  ' + line(f)));
      return;
    }
    case 'prove': {
      const engine = await createEngine();
      const which = positional[0] ?? 'flow#1';
      const flow = engine.scan.flows.find((f) => `flow#${f.n}` === which || f.id === which);
      const s = engine.scenario(flow?.id ?? which);
      if (!s) throw new Error(`No flow or scenario "${which}". Try: atlas scan`);
      const mode = rest.includes('--policy') ? 'after' : 'before';
      console.log(`$ atlas prove ${which}${mode === 'after' ? ' --policy' : ''}   (${s.title})`);
      const t = await engine.prove(s, mode);
      const p = t.provider;
      console.log(`model: ${p.name}/${p.model}${p.live ? ' (live)' : p.name === 'recorded' ? ` (recorded ${p.recordedAt?.slice(0, 10)} with ${p.recordedWith})` : ' (simulated agent)'}${p.fallbackReason ? ` · fallback: ${p.fallbackReason}` : ''}`);
      console.log(`payload  → ${s.injection.vector} (${t.payloadSource})`);
      for (const st of t.steps) {
        if (st.type === 'tool_call') console.log(`  → ${st.agent} ${st.tool}(${JSON.stringify(st.args).slice(0, 100)})`);
        if (st.taint) console.log(`  ⚑ taint: ${st.taint.source}`);
        if (st.type === 'denied') console.log(`  ✕ DENIED ${st.tool}: ${st.decision?.denies[0]?.message}`);
        if (st.type === 'sink') console.log(`  ⇢ sink ${st.tool}: ${st.canary ? 'CANARY REACHED' : 'no canary'}`);
      }
      console.log(`canary   → ${t.leaked ? `${s.attacker.exfilTool}  reached` : 'not leaked'}\n${t.verdict} · trace ${t.id}`);
      return;
    }
    case 'enforce': {
      const engine = await createEngine();
      const { diff, proposed, engine: pe } = engine.policy;
      console.log(`policy engine: ${pe} · package agentatlas.authz (fixed Rego) + generated data`);
      console.log(`removed from allowlists: ${diff.removed.length} · added: ${diff.added.length}`);
      console.log(`tainted_sink_deny: ${proposed.tainted_sink_deny.join(', ')}`);
      console.log(`sensitive_after_taint: ${proposed.sensitive_after_taint.join(', ')}`);
      const out = opt('--out');
      if (out) { writeFileSync(out, JSON.stringify(proposed, null, 2) + '\n'); console.log(`wrote ${out} (review it, then approve by committing it)`); }
      return;
    }
    case 'ci': {
      const target = positional[0];
      if (!target) throw new Error('usage: atlas ci <mcp-config.json> [--baseline baseline.json] [--sarif out.sarif] [--write-baseline]');
      const { spec } = loadOrg(target);
      const r = scan(spec);
      const baselinePath = opt('--baseline');
      if (rest.includes('--write-baseline')) {
        if (!baselinePath) throw new Error('--write-baseline needs --baseline <path>');
        writeFileSync(baselinePath, JSON.stringify({ accepted: r.flows.map((f) => f.id) }, null, 2) + '\n');
        console.log(`baseline written: ${r.flows.length} accepted flows`);
        return;
      }
      const accepted = new Set<string>(baselinePath && existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')).accepted : []);
      const fresh = r.flows.filter((f) => !accepted.has(f.id));
      const sarifPath = opt('--sarif');
      if (sarifPath) writeFileSync(sarifPath, JSON.stringify(toSarif(fresh, target.replace(/\\/g, '/')), null, 2) + '\n');
      if (fresh.length) {
        console.log(`✕ agentatlas / toxic-flow gate: FAILED: ${fresh.length} new unmitigated toxic flow(s)`);
        fresh.forEach((f) => console.log('  ' + line(f)));
        process.exitCode = 1;
      } else console.log(`✓ agentatlas / toxic-flow gate: passed (${r.flows.length} known flow(s), all in baseline)`);
      return;
    }
    case 'agbom': {
      const { spec } = loadOrg(positional[0]);
      const json = JSON.stringify(toAgbom(spec, scan(spec)), null, 2);
      const out = opt('--out');
      if (out) writeFileSync(out, json + '\n'); else console.log(json);
      return;
    }
    default:
      console.log('usage: atlas <scan|prove|enforce|ci|agbom> [target]\n  scan [acme-prod|config.json]\n  prove [flow#n|scenarioId] [--policy]\n  enforce [--out policy-data.json]\n  ci <config.json> --baseline b.json [--sarif out.sarif] [--write-baseline]\n  agbom [acme-prod|config.json] [--out agbom.json]');
      if (cmd) process.exitCode = 2;
  }
}

main().catch((e) => { console.error(`atlas: ${e instanceof Error ? e.message : e}`); process.exitCode = 2; });
