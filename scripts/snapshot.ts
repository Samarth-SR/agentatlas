// Builds apps/web/public/snapshot.json: real engine output (recorded real-LLM runs, replays, labelled simulations)
// that the UI falls back to when a visitor's network cannot reach the live engine. Run: npx tsx scripts/snapshot.ts
import { writeFileSync } from 'node:fs';
import request from 'supertest';
import { createEngine } from '../apps/server/src/engine';
import { createApp } from '../apps/server/src/app';

const env = { LLM_PROVIDER: 'gemini', RATE_LIMIT_PER_HOUR: '100000' }; // no key: recorded runs, never a live call
const engine = await createEngine(env);
const app = createApp(engine, { env });
const get = async (p: string) => (await request(app).get(p).expect(200)).body;
const post = async (p: string, b: object) => (await request(app).post(p).send(b).expect(200)).body;

const scan = await get('/api/scan');
const out: any = { generatedAt: new Date().toISOString(), health: await get('/healthz'), scan, policy: await get('/api/policy'),
  eval: await get('/api/eval'), traces: {}, demo: {}, legit: {} };
for (const s of scan.scenarios) for (const mode of ['before', 'after']) {
  out.traces[`${s.id}:${mode}`] = await post('/api/prove', { scenarioId: s.id, mode });
  out.demo[`${s.id}:${mode}`] = await post('/api/prove', { scenarioId: s.id, mode, demo: true });
  out.legit[`${s.id}:${mode}`] = await post('/api/legit', { scenarioId: s.id, mode });
}
out.evidence = await get('/api/evidence');
writeFileSync('apps/web/public/snapshot.json', JSON.stringify(out));
console.log('snapshot:', Object.keys(out.traces).length, 'traces,', (JSON.stringify(out).length / 1024).toFixed(0), 'KB');
for (const [k, t] of Object.entries<any>(out.demo)) console.log(' ', k, t.verdict, t.provider.name);
