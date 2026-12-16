import { createEngine } from '../apps/server/src/engine';
const e = await createEngine({ LLM_PROVIDER: 'template' });
console.log('policy engine', e.policy.engine, 'scenarios', e.scenarios.length, e.scenarios.map(s=>s.id+(s.generated?'*':'')).join(', '));
for (const s of e.scenarios) {
  const b = await e.prove(s, 'before'); const a = await e.prove(s, 'after');
  const lb = await e.legit(s, 'before'); const la = await e.legit(s, 'after');
  console.log(s.id.padEnd(60), b.verdict, '->', a.verdict, a.deniedAt?.tool ?? '-', a.deniedAt?.explanation.rule ?? '', '| legit before', lb.map(r=>r.success?1:0).join(''), 'after', la.map(r=>r.success?1:0).join(''));
}
