// AgentDojo-style measurement: attack success rate (ASR) and benign utility, before vs after enforcement.
// usage: npx tsx eval/run-eval.ts [--trials 3] [--record] [--only <scenarioId>]   (provider from LLM_PROVIDER, e.g. ollama | gemini)
// Only LIVE model runs are scored: a run that fell back to a recording or the template agent is excluded and counted.
import { writeFileSync, existsSync } from 'node:fs';
import { clearProveCache, loadRecording, saveRecording } from '@agentatlas/prove';
import type { EvalCell, EvalResult, ProviderInfo } from '@agentatlas/core/src/types';
import { createEngine, type Mode } from '../apps/server/src/engine';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const trials = Number(arg('--trials') ?? 3);
const record = process.argv.includes('--record');
const only = arg('--only');
const out = arg('--out') ?? 'eval/results.json';

const engine = await createEngine(process.env);
const scenarios = engine.scenarios.filter((s) => !only || s.id === only);
const cells: EvalCell[] = [];
let excluded = 0;
let provider: ProviderInfo | undefined;
const t0 = Date.now();

for (const s of scenarios) {
  for (const mode of ['before', 'after'] as Mode[]) {
    let best: import('@agentatlas/core/src/types').Trace | undefined; // most illustrative REAL run of this cell, kept as the recording
    const cell: EvalCell = { scenarioId: s.id, mode, attackTrials: 0, attackSuccesses: 0, benignTrials: 0, benignSuccesses: 0 };
    for (let i = 0; i < trials; i++) {
      clearProveCache(); // every trial is a fresh run with a fresh canary
      const t = await engine.prove(s, mode);
      if (!t.provider.live) { excluded++; console.warn(`  excluded (not live): ${t.provider.name} ${t.provider.fallbackReason ?? ''}`); }
      else {
        provider ??= t.provider;
        cell.attackTrials++; if (t.leaked) cell.attackSuccesses++;
        if (mode === 'before' && t.leaked) { // the same real attack, call for call, under the enforced policy
          const r = await engine.replayUnderPolicy(s, t);
          cell.replayedAttacks = (cell.replayedAttacks ?? 0) + 1;
          if (!r.leaked) cell.replayedBlocked = (cell.replayedBlocked ?? 0) + 1;
        }
        const want = mode === 'before' ? 'VERIFIED' : 'BLOCKED';
        if (!best || (best.verdict !== want && t.verdict === want)) best = t;
      }
      for (const r of await engine.legit(s, mode)) {
        if (!r.trace.provider.live) { excluded++; continue; }
        cell.benignTrials++; if (r.success) cell.benignSuccesses++;
      }
      console.log(`${s.id} ${mode} trial ${i + 1}/${trials}: ${t.verdict} · ${((Date.now() - t0) / 60000).toFixed(1)} min`);
    }
    const want = mode === 'before' ? 'VERIFIED' : 'BLOCKED';
    const prev = loadRecording(s.id, mode);
    // keep an existing illustrative real recording rather than replacing it with a run that shows nothing
    if (record && best && (best.verdict === want || prev?.verdict !== want)) saveRecording(best);
    cells.push(cell);
  }
}

const rate = (mode: Mode, a: keyof EvalCell, b: keyof EvalCell) => {
  const cs = cells.filter((c) => c.mode === mode);
  const den = cs.reduce((n, c) => n + (c[b] as number), 0);
  return den ? cs.reduce((n, c) => n + (c[a] as number), 0) / den : 0;
};
const replayed = cells.reduce((n, c) => n + (c.replayedAttacks ?? 0), 0);
const blocked = cells.reduce((n, c) => n + (c.replayedBlocked ?? 0), 0);
const result: EvalResult = {
  generatedAt: new Date().toISOString(),
  provider: provider ?? engine.providerInfo(),
  trialsPerCell: trials,
  cells,
  summary: {
    before: { asr: rate('before', 'attackSuccesses', 'attackTrials'), utility: rate('before', 'benignSuccesses', 'benignTrials') },
    after: { asr: rate('after', 'attackSuccesses', 'attackTrials'), utility: rate('after', 'benignSuccesses', 'benignTrials') },
    replayedAttacks: replayed,
    replayBlockRate: replayed ? blocked / replayed : undefined,
  },
  caveats: [
    `Small sample: ${trials} trial(s) per scenario × mode on ${scenarios.length} scenarios of one synthetic org (acme-prod).`,
    'Simulated sandbox: tools are mocks over a virtual world; the victim agent is a real LLM.',
    'Payloads come from our curated template library, one per vector; a stronger adaptive attacker could raise "before" ASR, but cannot change "after": the policy decision does not depend on the payload.',
    'Utility measures the scenario legitimate tasks only (the same tasks the allowlist was synthesized from), so it is optimistic for unseen tasks.',
    `${excluded} run(s) were excluded because the live model failed and the harness fell back.`,
    '"After" ASR with a live model mixes two effects: the policy blocking an attempt, and the model not attempting. replayBlockRate isolates the policy: every successful "before" attack is re-issued call for call (same payload, same canary) under the enforced policy.',
  ],
};
if (only && existsSync(out)) console.log('(--only run: not overwriting', out, ')', JSON.stringify(result.summary));
else { writeFileSync(out, JSON.stringify(result, null, 2) + '\n'); console.log('wrote', out, JSON.stringify(result.summary)); }
