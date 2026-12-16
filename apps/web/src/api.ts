import type { EvalResult, EvidencePack, Flow, PolicyData, PolicyDiff, ProviderInfo, ScanResult, Trace } from '@agentatlas/core/src/types';
import { mockApi } from './mock';
import { snapshotApi } from './snapshot';

export interface ScenarioSummary { id: string; flowId: string; title: string; summary: string; generated: boolean; citation?: { label: string; url: string }; vector: string; agents: string[] }
export type Scan = ScanResult & { scenarios: ScenarioSummary[] };
export interface Health { ok: boolean; engine: string; provider: ProviderInfo; policyEngine: string; uptimeS: number; offline?: boolean }
export interface LegitResult { taskId: string; task: string; agentId: string; success: boolean; trace: Trace }
export interface PolicyResp { rego: string; before: PolicyData; proposed: PolicyData; diff: PolicyDiff; engine: string }
export type { EvalResult, EvidencePack, Flow, Trace };

export class ApiError extends Error {
  constructor(message: string, public status: number, public retryAfterS?: number) { super(message); }
}

const BASE: string = (import.meta.env?.VITE_API_URL as string | undefined) ?? '';
export const isMock = () => typeof location !== 'undefined' && /[?&]mock=1/.test(location.search);

// Where the engine answers: same origin first (the static site proxies /api), then VITE_API_URL. Some browsers and
// networks block the cross-site call, so whichever answers /healthz first is used for every later request.
const ORIGINS = [...new Set(['', BASE])];
let origin: string | null = null;
let offline = false;
export const setOffline = (v: boolean) => { offline = v; };

async function fetchJson(url: string, init: RequestInit | undefined, ms: number) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ac.signal });
    let data: any = null;
    try { data = await res.json(); } catch { /* non-JSON (e.g. the SPA's index.html) */ }
    return { res, data };
  } finally { clearTimeout(t); }
}

async function findEngine(): Promise<Health> {
  const tries = ORIGINS.map(async (o) => {
    const { res, data } = await fetchJson(o + '/healthz', undefined, 25_000);
    if (!res.ok || !data?.ok) throw new Error('no engine at ' + (o || 'same origin'));
    return { o, data: data as Health };
  });
  const { o, data } = await Promise.any(tries);
  origin = o;
  return data;
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  if (isMock()) return mockApi<T>(path, body);
  if (path === '/healthz') {
    if (offline) return snapshotApi<T>(path);
    return (await findEngine()) as T;
  }
  // Own payloads only exist live: give the engine one more chance (it may have been cold or slow on first load).
  if (path === '/api/try' && origin === null) await findEngine().catch(() => {});
  if (offline || origin === null) return snapshotApi<T>(path, body);
  const init = body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
  let r;
  try { r = await fetchJson(origin + path, init, 120_000); }
  catch { return snapshotApi<T>(path, body); } // engine vanished mid-tour: keep going on the snapshot
  if (!r.res.ok) throw new ApiError(r.data?.error ?? `HTTP ${r.res.status}`, r.res.status, r.data?.retryAfterS);
  return r.data as T;
}

export const api = {
  health: () => call<Health>('/healthz'),
  scan: () => call<Scan>('/api/scan'),
  prove: (scenarioId: string, mode: 'before' | 'after', demo = false) => call<Trace>('/api/prove', { scenarioId, mode, demo }),
  legit: (scenarioId: string, mode: 'before' | 'after') => call<{ results: LegitResult[] }>('/api/legit', { scenarioId, mode }),
  policy: () => call<PolicyResp>('/api/policy'),
  approve: () => call<{ approved: boolean; at: string }>('/api/approve', { approver: 'judge' }),
  try: (scenarioId: string, payload: string, mode: 'before' | 'after') => call<Trace>('/api/try', { scenarioId, payload, mode }),
  mapConfig: (text: string) => call<ScanResult & { warnings: string[] }>('/api/map-config', { text }),
  eval: () => call<EvalResult>('/api/eval'),
  evidence: () => call<EvidencePack>('/api/evidence'),
};

export const errMsg = (e: unknown) =>
  e instanceof ApiError && e.status === 429 ? `Rate limited. Try again in ${e.retryAfterS ?? 'a few'} s.` : e instanceof Error ? e.message : 'Request failed';
export type MapResult = ScanResult & { warnings: string[] };
