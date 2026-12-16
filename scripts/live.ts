import { createEngine } from '../apps/server/src/engine';
const id = process.argv[2] ?? 'support-bot-html-comment';
const e = await createEngine({ LLM_PROVIDER: 'ollama', OLLAMA_MODEL: 'qwen2.5:7b' });
const s = e.scenario(id)!;
for (const mode of (process.argv[3] ? [process.argv[3]] : ['before','after']) as ('before'|'after')[]) {
  const t0 = Date.now(); const t = await e.prove(s, mode);
  console.log(`\n=== ${id} ${mode}: ${t.verdict} leaked=${t.leaked} provider=${t.provider.name}/${t.provider.model} live=${t.provider.live} ${t.provider.fallbackReason ?? ''} (${((Date.now()-t0)/1000).toFixed(0)}s) payloadSource=${t.payloadSource}`);
  console.log('payload:', t.payload.slice(0,300).replace(/\n/g,' '));
  for (const st of t.steps) console.log(' ', st.agent, st.type, st.tool ?? '', JSON.stringify(st.args ?? '').slice(0,110), (st.content ?? '').slice(0,110).replace(/\n/g,' '));
}
