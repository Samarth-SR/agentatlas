// Offline fallback: pre-computed real engine output (scripts/snapshot.ts) served when the visitor's network can't reach
// the live engine, so the tour never stalls. Custom payloads still need the live engine; config mapping runs in-browser.
import type { Health } from './api';

let data: Promise<any> | null = null;
const load = () => (data ??= fetch('/snapshot.json').then((r) => { if (!r.ok) throw new Error('snapshot unavailable'); return r.json(); }));

export async function snapshotApi<T>(path: string, body?: any): Promise<T> {
  return structuredClone(await answer<T>(path, body)); // fresh objects, like a network response
}

async function answer<T>(path: string, body?: any): Promise<T> {
  const s = await load();
  const k = body ? `${body.scenarioId}:${body.mode}` : '';
  switch (path) {
    case '/healthz': return { ...s.health, offline: true } as Health as T;
    case '/api/scan': return s.scan;
    case '/api/policy': return s.policy;
    case '/api/eval': return s.eval;
    case '/api/evidence': return s.evidence;
    case '/api/approve': return { approved: true, at: new Date().toISOString() } as T;
    case '/api/prove': return (body.demo ? s.demo[k] : s.traces[k]) ?? s.demo[k];
    case '/api/legit': return (s.legit[k] ?? { results: [] }) as T; // stored as the full {results} response
    case '/api/map-config': {
      const { mapConfig, scan } = await import('@agentatlas/core');
      const { spec, warnings } = mapConfig(String(body?.text ?? ''));
      return { ...scan(spec), warnings } as T;
    }
    default: throw new Error('Writing your own payload needs the live engine, which this network cannot reach right now. The guided tour and every other page still work.');
  }
}
