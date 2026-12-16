import type { EvalResult, EvidencePack, Flow, PolicyData, PolicyDiff, ProviderInfo, ScanResult, Trace } from '@agentatlas/core/src/types';
import { mockApi } from './mock';

export interface ScenarioSummary { id: string; flowId: string; title: string; summary: string; generated: boolean; citation?: { label: string; url: string }; vector: string; agents: string[] }
export type Scan = ScanResult & { scenarios: ScenarioSummary[] };
export interface Health { ok: boolean; engine: string; provider: ProviderInfo; policyEngine: string; uptimeS: number }
export interface LegitResult { taskId: string; task: string; agentId: string; success: boolean; trace: Trace }
export interface PolicyResp { rego: string; before: PolicyData; proposed: PolicyData; diff: PolicyDiff; engine: string }
export type { EvalResult, EvidencePack, Flow, Trace };

export class ApiError extends Error {
  constructor(message: string, public status: number, public retryAfterS?: number) { super(message); }
}

const BASE: string = (import.meta.env?.VITE_API_URL as string | undefined) ?? '';
export const isMock = () => typeof location !== 'undefined' && /[?&]mock=1/.test(location.search);

async function call<T>(path: string, body?: unknown): Promise<T> {
  if (isMock()) return mockApi<T>(path, body);
  const res = await fetch(BASE + path, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let data: any = null;
  try { data = await res.json(); } catch { /* non-JSON error body */ }
  if (!res.ok) throw new ApiError(data?.error ?? `HTTP ${res.status}`, res.status, data?.retryAfterS);
  return data as T;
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
