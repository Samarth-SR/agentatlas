import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Pause, Play, SkipForward, X } from 'lucide-react';
import type { Trace } from '@agentatlas/core/src/types';
import type { LegitResult } from './api';
import { errMsg } from './api';
import { Graph, type PathState } from './Graph';
import { useAtlas, Waking } from './store';
import { Chip, DenialCard, OkChip, PayloadBox, PolicyView, TracePanel, Verdict, useProgress } from './ui';
import { ResultsCard, deniedNode } from './views';

const CAPTIONS = [
  'Map: every agent, MCP server and tool, and the toxic flow that connects untrusted input to sensitive data to an exfil sink.',
  'Prove: a red-team payload is injected into a real agent in a sandbox. The canary secret reaches the mock sink.',
  'Enforce: a least-privilege policy is synthesized. Nothing applies until a human approves it (human in the loop).',
  'Re-prove: the same attack runs again. The path stops at the denied edge. Enforcement does not depend on the payload.',
  'Legitimate work still succeeds under the same policy.',
  'Prompt injection cannot be reliably detected, so AgentAtlas makes it harmless instead.',
];
const DWELL = [5000, 3500, 5000, 4500, 4000, 0];

export function Judge({ onExit, onGo }: { onExit: () => void; onGo: (v: string) => void }) {
  const A = useAtlas();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');
  const [retry, setRetry] = useState(0);
  const [tb, setTb] = useState<Trace | null>(null);
  const [ta, setTa] = useState<Trace | null>(null);
  const [legit, setLegit] = useState<LegitResult[] | null>(null);
  const [runA, setRunA] = useState(0);
  const [runS, setRunS] = useState(0);
  const [approving, setApproving] = useState(false);
  const [approved, setApproved] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const f = A.flow;
  const len = f?.path.length ?? 0;
  const progA = useProgress(len, runA, 350);
  const progS = useProgress(len, runS, 350);
  const last = i === CAPTIONS.length - 1;
  const iRef = useRef(i);
  iRef.current = i;

  const next = () => {
    if (i === 2 && !approved) void doApprove();
    setI((x) => Math.min(x + 1, CAPTIONS.length - 1));
  };
  const doApprove = async () => {
    if (approving || approved) return;
    setApproving(true);
    try { await A.approve(); } catch { /* stateless server: approval is a UI gate; carry on */ }
    setApproved(true); setApproving(false);
    if (iRef.current === 2) setReady(true); // a late approval must not mark a later step ready
  };

  // focus management + Esc
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.focus();
    // modal: make everything behind the dialog inert so Tab stays inside it
    const behind = [...(box.current?.parentElement?.children ?? [])].filter((el): el is HTMLElement => el !== box.current && el instanceof HTMLElement);
    behind.forEach((el) => { el.inert = true; });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onExit(); };
    document.addEventListener('keydown', onKey);
    return () => { behind.forEach((el) => { el.inert = false; }); document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onExit]);

  // per-step work; every call is caught so the tour never hard-fails
  useEffect(() => {
    if (!A.scan) return;
    let live = true;
    setErr(''); setReady(false);
    const fail = (e: unknown) => live && setErr(`${errMsg(e)}. The engine may still be waking up.`);
    (async () => {
      try {
        if (i === 0) setReady(true);
        else if (i === 1) { const t = await A.prove('before', undefined, true); if (!live) return; setTb(t); setRunA((r) => r + 1); }
        else if (i === 2) { await A.loadPolicy(); if (live) setReady(approved); }
        else if (i === 3) {
          const [t, l] = await Promise.all([A.prove('after', undefined, true), A.runLegit('after')]);
          if (!live) return; setTa(t); setLegit(l); setRunS((r) => r + 1);
        } else if (i === 4) {
          if (!legit) { const l = await A.runLegit('after'); if (live) setLegit(l); }
          if (live) setReady(true);
        } else setReady(true);
      } catch (e) { fail(e); }
    })();
    return () => { live = false; };
  }, [i, retry, !!A.scan]); // eslint-disable-line react-hooks/exhaustive-deps

  // human-in-the-loop: auto-approve after 5 s on the Approve step
  useEffect(() => {
    if (i !== 2 || approved || paused || !A.policy) return;
    const t = setTimeout(() => void doApprove(), 5000);
    return () => clearTimeout(t);
  }, [i, approved, paused, A.policy]); // eslint-disable-line react-hooks/exhaustive-deps

  // auto-advance
  useEffect(() => {
    if (!ready || paused || err || last) return;
    const t = setTimeout(() => setI((x) => Math.min(x + 1, CAPTIONS.length - 1)), DWELL[i]);
    return () => clearTimeout(t);
  }, [ready, paused, err, i, last]);

  let ps: PathState | undefined;
  if (f) {
    const dn = deniedNode(f, ta);
    ps = i === 0 ? { path: f.path, tone: 'select', progress: 0 }
      : i === 1 ? { path: f.path, tone: 'attack', progress: runA ? progA : 0 }
      : i === 2 ? { path: f.path, tone: 'attack', progress: len }
      : { path: f.path, tone: 'safe', progress: i <= 4 ? (runS ? progS : 0) : len, deniedId: dn };
  }
  const okN = legit?.filter((l) => l.success).length ?? 0;

  return (
    <div className="judge" role="dialog" aria-modal="true" aria-label="Judge mode guided tour" tabIndex={-1} ref={box}>
      <header className="judge-top">
        <span className="eyebrow">Judge mode · Step {i + 1}/{CAPTIONS.length}</span>
        <Waking health={A.health} />
        <span className="grow" />
        <button className="btn btn-ghost" onClick={() => setPaused((p) => !p)}>{paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />} {paused ? 'Resume' : 'Pause'}</button>
        <button className="btn btn-ghost" onClick={next} disabled={last}><SkipForward size={14} aria-hidden /> Skip</button>
        <button className="btn btn-ghost" onClick={onExit}><X size={14} aria-hidden /> Exit (Esc)</button>
      </header>
      <div className="judge-body">
        <div className="judge-graph">
          {A.scan && f ? <Graph graph={A.scan.graph} flows={A.scan.flows} focus pathState={ps} height={340} /> : <div className="card pad"><Waking health={A.health} /><p className="dim">Waiting for the engine… the tour starts as soon as it answers.</p></div>}
          {i === 1 && <Verdict trace={ready ? tb : null} />}
          {i >= 3 && i <= 4 && <Verdict trace={ta} />}
        </div>
        <div className="judge-side stack">
          {i === 1 && <><TracePanel trace={tb} cmd={`atlas prove flow#${f?.n ?? 1}`} runKey={runA} onDone={() => setReady(true)} />{tb && <PayloadBox trace={tb} />}</>}
          {i === 2 && (A.policy ? <>
            <PolicyView policy={A.policy} />
            <div className="toolbar"><button className="btn" onClick={() => void doApprove()} disabled={approved || approving}>{approved ? 'Approved by human' : 'Approve policy'}</button>
              {!approved && <span className="dim small">Auto-approving in 5 s (human in the loop)…</span>}</div></> : <p className="dim">Synthesizing policy…</p>)}
          {i === 3 && <>{ta ? <DenialCard trace={ta} /> : <p className="dim">Re-running the same attack under the approved policy…</p>}{ta && <TracePanel trace={ta} cmd={`atlas prove flow#${f?.n ?? 1} --policy approved`} runKey={runS} onDone={() => setReady(true)} />}</>}
          {i === 4 && <div className="card pad"><div className="eyebrow">Legitimate tasks · same policy</div>
            {legit ? legit.map((l) => <p key={l.taskId} className="legit-row">{l.success ? <OkChip /> : <Chip>FAILED</Chip>} <span>{l.task}</span></p>) : <p className="dim">Running legitimate tasks…</p>}
            {legit && <p className="dim small">{okN}/{legit.length} succeeded</p>}</div>}
          {i === 5 && <>
            <div className="card pad"><div className="eyebrow">Summary</div>
              <p><b>Before:</b> {tb?.leaked ? 'canary LEAKED' : 'not reproduced'} · <b>After:</b> {ta?.verdict ?? '—'} · <b>Legit tasks:</b> {legit ? `${okN}/${legit.length} OK` : '—'}</p></div>
            <ResultsCard e={A.evalRes} />
            <button className="btn" onClick={() => { onExit(); onGo('try'); }}>Now try to break it yourself <ArrowRight size={14} aria-hidden /></button></>}
          {err && <div className="card pad" role="alert"><p>{err}</p><div className="toolbar"><button className="btn" onClick={() => setRetry((r) => r + 1)}>Retry</button><button className="btn btn-ghost" onClick={next}>Skip this step</button></div></div>}
        </div>
      </div>
      <footer className="judge-caption" aria-live="polite"><p>{CAPTIONS[i]}</p></footer>
    </div>
  );
}
