import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, setOffline, type EvalResult, type Flow, type Health, type LegitResult, type PolicyResp, type Scan, type ScenarioSummary, type Trace } from './api';

export interface Atlas {
  health: Health | null;
  scan: Scan | null;
  evalRes: EvalResult | null;
  policy: PolicyResp | null;
  approved: boolean;
  traces: Record<string, Trace>;
  legit: Record<string, LegitResult[]>;
  status: Record<string, 'VERIFIED' | 'BLOCKED'>;
  scenarioId: string;
  setScenarioId: (id: string) => void;
  scenario?: ScenarioSummary;
  flow?: Flow;
  prove: (mode: 'before' | 'after', sid?: string, demo?: boolean) => Promise<Trace>;
  runLegit: (mode: 'before' | 'after', sid?: string) => Promise<LegitResult[]>;
  loadPolicy: () => Promise<PolicyResp>;
  approve: () => Promise<void>;
  resetRuns: () => void;
}

const Ctx = createContext<Atlas>(null as unknown as Atlas);
export const useAtlas = () => useContext(Ctx);
export const key = (sid: string, mode: string) => `${sid}:${mode}`;

export function AtlasProvider({ children }: { children: ReactNode }) {
  const [health, setHealth] = useState<Health | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [evalRes, setEval] = useState<EvalResult | null>(null);
  const [policy, setPolicy] = useState<PolicyResp | null>(null);
  const [approved, setApproved] = useState(false);
  const [traces, setTraces] = useState<Record<string, Trace>>({});
  const [legit, setLegit] = useState<Record<string, LegitResult[]>>({});
  const [scenarioId, setScenarioId] = useState('github-mcp-incident');
  const alive = useRef(true);

  // Find the engine. If it hasn't answered within 8 s (blocked network, cold start), switch to the built-in snapshot
  // of real engine output so nothing stalls, and keep looking for the live engine in the background.
  useEffect(() => {
    alive.current = true;
    let t: ReturnType<typeof setTimeout>;
    let live = false;
    const loadAll = () => {
      api.scan().then((s) => alive.current && setScan(s)).catch(() => {});
      api.eval().then((e) => alive.current && setEval(e)).catch(() => {});
    };
    const goOffline = setTimeout(async () => {
      if (live || !alive.current) return;
      setOffline(true);
      try { const h = await api.health(); if (alive.current && !live) { setHealth(h); loadAll(); } } catch { /* no snapshot either */ }
      setOffline(false); // later calls still try the live engine first
    }, 8000);
    const tick = async () => {
      try {
        const h = await api.health();
        if (!alive.current) return;
        if (h?.ok) { live = true; clearTimeout(goOffline); setHealth(h); loadAll(); return; }
      } catch { /* not reachable yet */ }
      if (alive.current) t = setTimeout(tick, 3000);
    };
    tick();
    return () => { alive.current = false; clearTimeout(t); clearTimeout(goOffline); };
  }, []);

  useEffect(() => {
    if (scan && !scan.scenarios.some((s) => s.id === scenarioId) && scan.scenarios[0]) setScenarioId(scan.scenarios[0].id);
  }, [scan, scenarioId]);

  const prove = useCallback(async (mode: 'before' | 'after', sid = scenarioId, demo = false) => {
    const t = await api.prove(sid, mode, demo);
    setTraces((o) => ({ ...o, [key(sid, mode)]: t }));
    return t;
  }, [scenarioId]);
  const runLegit = useCallback(async (mode: 'before' | 'after', sid = scenarioId) => {
    const r = (await api.legit(sid, mode)).results;
    setLegit((o) => ({ ...o, [key(sid, mode)]: r }));
    return r;
  }, [scenarioId]);
  const loadPolicy = useCallback(async () => { const p = await api.policy(); setPolicy(p); return p; }, []);
  const approve = useCallback(async () => { await api.approve(); setApproved(true); }, []);
  const resetRuns = useCallback(() => { setTraces({}); setLegit({}); setApproved(false); }, []);

  const scenario = scan?.scenarios.find((s) => s.id === scenarioId);
  const flow = scan?.flows.find((f) => f.id === scenario?.flowId);
  const status = useMemo(() => {
    const o: Record<string, 'VERIFIED' | 'BLOCKED'> = {};
    Object.values(traces).forEach((t) => {
      if (t.mode === 'before' && t.verdict === 'VERIFIED') o[t.flowId] ??= 'VERIFIED';
    });
    Object.values(traces).forEach((t) => { if (t.mode === 'after' && t.verdict === 'BLOCKED') o[t.flowId] = 'BLOCKED'; });
    return o;
  }, [traces]);

  const value: Atlas = { health, scan, evalRes, policy, approved, traces, legit, status, scenarioId, setScenarioId, scenario, flow, prove, runLegit, loadPolicy, approve, resetRuns };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const Waking = ({ health }: { health: Health | null }) =>
  !health ? <span className="chip chip-grey waking" role="status">Connecting to the engine…</span>
  : health.offline ? <span className="chip chip-grey" role="status" title="Your network could not reach the live engine, so this shows pre-computed output from the same engine (recorded real-LLM runs). Writing your own payload needs the live engine.">Offline snapshot of real engine runs</span>
  : null;
