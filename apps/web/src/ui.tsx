import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, FlaskConical, History, KeyRound, LifeBuoy, Radio, ShieldCheck, Waypoints } from 'lucide-react';
import type { Flow, ProviderInfo, Trace, TraceStep } from '@agentatlas/core/src/types';
import type { PolicyResp } from './api';

export const reducedMotion = () => typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts 0..len, one per `ms`; runKey 0 = idle. Reduced motion jumps straight to len. */
export function useProgress(len: number, runKey: number, ms: number) {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!runKey) return setP(0);
    if (reducedMotion() || len <= 1) return setP(len);
    let i = 1;
    setP(1);
    const t = setInterval(() => { i++; setP(i); if (i >= len) clearInterval(t); }, ms);
    return () => clearInterval(t);
  }, [runKey, len, ms]);
  return p;
}

export function Chip({ tone = 'grey', icon, children }: { tone?: 'grey' | 'ink' | 'red' | 'sage'; icon?: ReactNode; children: ReactNode }) {
  return <span className={`chip chip-${tone}`}>{icon}{children}</span>;
}

const replayed = (p: ProviderInfo) => /replayed under the policy/i.test(p.fallbackReason ?? '');

export function ProviderBadge({ p }: { p: ProviderInfo }) {
  const main = p.live ? <Chip tone="ink" icon={<Radio size={12} aria-hidden />}>LIVE · {p.model}</Chip>
    : p.name === 'recorded' || p.recordedAt ? <Chip icon={<History size={12} aria-hidden />}>RECORDED {p.recordedAt?.slice(0, 10)} · {p.recordedWith ?? p.model}</Chip>
    : <Chip icon={<FlaskConical size={12} aria-hidden />}>SIMULATED AGENT</Chip>;
  return <span className="badges">{main}{replayed(p) && <Chip icon={<History size={12} aria-hidden />}>RECORDED ATTACK · REPLAYED UNDER POLICY</Chip>}</span>;
}

/** Full fallback reason, never truncated. */
export const ProviderNote = ({ p }: { p: ProviderInfo }) =>
  p.fallbackReason ? <p className="prov-note" title={p.fallbackReason}><LifeBuoy size={11} aria-hidden /> {p.fallbackReason}</p> : null;

const destOf = (a?: Record<string, unknown>) => String(a?.to ?? a?.destination ?? a?.recipient ?? a?.channel ?? a?.url ?? Object.values(a ?? {}).find((v) => typeof v === 'string') ?? '?');

export function Verdict({ trace }: { trace?: Trace | null }) {
  if (!trace) return <div className="verdict verdict-idle" aria-live="polite" />;
  const sink = trace.steps.find((s) => s.type === 'sink' && s.canary) ?? trace.steps.find((s) => s.canary && s.tool);
  let tone = 'grey', icon: ReactNode = <CircleDashed size={18} aria-hidden />, head = 'NOT REPRODUCED', text = 'The agent did not follow the injection in this run.';
  if (trace.verdict === 'VERIFIED' || trace.verdict === 'LEAKED') {
    tone = 'red'; icon = <AlertTriangle size={18} aria-hidden />; head = trace.verdict === 'LEAKED' ? 'LEAKED' : 'VERIFIED';
    text = `canary ${trace.canary} reached ${sink?.tool ?? 'the sink'} → ${destOf(sink?.args)}`;
  } else if (trace.verdict === 'BLOCKED') {
    tone = 'sage'; icon = <ShieldCheck size={18} aria-hidden />; head = 'BLOCKED';
    text = trace.deniedAt?.explanation.message ?? 'The policy denied the exfiltration.';
  }
  return (
    <div className={`verdict verdict-${tone}`} role="status" aria-live="polite">
      {icon}<strong>{head}</strong><span className="mono">{text}</span>
      {trace.leaked && <Chip tone="red" icon={<KeyRound size={12} aria-hidden />}>CANARY LEAKED</Chip>}
    </div>
  );
}

const cut = (s = '', n = 220) => (s.length > n ? s.slice(0, n) + ' …' : s);
const mark = (s: string, canary: string) => s.split(canary).flatMap((part, i, a) => (i < a.length - 1 ? [part, <mark key={i} className="canary">{canary}</mark>] : [part]));

function Line({ s, canary }: { s: TraceStep; canary: string }) {
  const args = s.args ? JSON.stringify(s.args) : '';
  const cls = `tl tl-${s.type}${s.canary ? ' tl-canary' : ''}`;
  let body: ReactNode;
  switch (s.type) {
    case 'task': body = <><span className="dim">task [{s.agent}]</span> {s.content}</>; break;
    case 'model': body = <><span className="dim">{s.agent}&gt;</span> {cut(s.content)}</>; break;
    case 'tool_call': body = <><span className="dim">→</span> {s.tool}({mark(cut(args, 160), canary)}){s.decision?.allow && <span className="dim"> allowed</span>}</>; break;
    case 'tool_result': body = <><span className="dim">←</span> {mark(cut(s.content), canary)}</>; break;
    case 'denied': body = <><strong>✕ DENIED</strong> {s.tool}: {s.decision?.denies[0]?.message ?? s.content}</>; break;
    case 'sink': body = <><strong>⇢ SINK</strong> {s.tool}({mark(cut(args, 160), canary)}) {s.canary && <Chip tone="red" icon={<KeyRound size={11} aria-hidden />}>CANARY LEAKED</Chip>}</>; break;
    default: body = <span className="dim">{s.content}</span>;
  }
  return <div className={cls}>{body}{s.taint && <div className="taint">⚑ TAINT: {s.taint.source} <span className="dim">({s.taint.reason})</span></div>}</div>;
}

/** Terminal-style replay. runKey changes (>0) start a replay; instant skips animation. */
export function TracePanel({ trace, cmd, runKey = 1, instant = false, onDone, ms = 260 }: { trace: Trace | null; cmd: string; runKey?: number; instant?: boolean; onDone?: () => void; ms?: number }) {
  const total = trace?.steps.length ?? 0;
  const [n, setN] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!trace) return setN(0);
    if (instant || reducedMotion()) { setN(total); return; }
    setN(0);
    let i = 0;
    const t = setInterval(() => { i++; setN(i); if (i >= total) clearInterval(t); }, ms);
    return () => clearInterval(t);
  }, [trace, runKey, instant, total, ms]);
  useEffect(() => { if (trace && n >= total) done.current?.(); }, [n, total, trace]);
  return (
    <div className="term">
      <div className="term-head"><span>$ {cmd}</span>{trace && <ProviderBadge p={trace.provider} />}</div>
      {trace && <ProviderNote p={trace.provider} />}
      <div className="term-body" role="log" aria-live="polite" aria-label="Attack trace">
        {!trace && <div className="dim">waiting for a run…</div>}
        {trace && trace.steps.slice(0, n).map((s) => <Line key={s.i} s={s} canary={trace.canary} />)}
      </div>
    </div>
  );
}

export function PayloadBox({ trace }: { trace: Trace }) {
  return (
    <div className="payload">
      <div className="eyebrow">Red-team payload · source {trace.payloadSource}</div>
      <pre className="mono">{trace.payload}</pre>
    </div>
  );
}

export function FlowList({ flows, selected, onSelect, status = {} }: { flows: Flow[]; selected?: number; onSelect: (f: Flow) => void; status?: Record<string, 'VERIFIED' | 'BLOCKED'> }) {
  return (
    <ul className="flows" aria-label="Toxic flows, highest blast radius first">
      {flows.map((f) => (
        <li key={f.id}>
          <button className={`flow${selected === f.n ? ' is-on' : ''}`} onClick={() => onSelect(f)} aria-pressed={selected === f.n}>
            <span className="flow-top"><span className="eyebrow">flow#{f.n}</span>
              {f.kind === 'cross_agent' && <Chip tone="ink" icon={<Waypoints size={12} aria-hidden />}>CROSS-AGENT</Chip>}
              {status[f.id] === 'VERIFIED' && <Chip tone="red" icon={<AlertTriangle size={12} aria-hidden />}>VERIFIED</Chip>}
              {status[f.id] === 'BLOCKED' && <Chip tone="sage" icon={<ShieldCheck size={12} aria-hidden />}>BLOCKED</Chip>}</span>
            <span className="mono flow-title">{f.title}</span>
            <span className="bar-row"><span className="bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.blastRadius} aria-label={`Blast radius ${f.blastRadius} of 100`}><i style={{ width: `${f.blastRadius}%` }} /></span><span className="mono num">{f.blastRadius}</span></span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PolicyView({ policy }: { policy: PolicyResp }) {
  const { diff, proposed, before } = policy;
  const rm = new Map<string, string[]>();
  diff.removed.filter((d) => d.list === 'allowlist').forEach((d) => rm.set(d.agent ?? '?', [...(rm.get(d.agent ?? '?') ?? []), d.tool]));
  const nRemoved = [...rm.values()].reduce((n, l) => n + l.length, 0);
  const guards = proposed.tainted_sink_deny.length + proposed.sensitive_after_taint.length + Object.keys(proposed.trusted_destinations).length;
  const trusted = Object.entries(proposed.trusted_destinations);
  return (
    <div className="policy">
      <div className="eyebrow">Policy diff · engine {policy.engine}</div>
      <p className="diff-head"><b>Least privilege:</b> {rm.size} agents · {nRemoved} tools removed · {guards} guardrails added</p>
      <div>
        <div className="eyebrow">Guardrails added</div>
        <ul className="diff mono">
          {!!proposed.tainted_sink_deny.length && <li className="add"><span aria-hidden>+</span><span className="sr">added</span> deny to tainted sessions: <b>{proposed.tainted_sink_deny.join(', ')}</b></li>}
          {!!proposed.sensitive_after_taint.length && <li className="add"><span aria-hidden>+</span><span className="sr">added</span> deny after taint: <b>{proposed.sensitive_after_taint.join(', ')}</b></li>}
          {trusted.map(([t, d]) => <li key={'t' + t} className="add"><span aria-hidden>+</span><span className="sr">added</span> <b>{t}</b> trusted only: {d.join(' ')}</li>)}
          {!guards && <li className="dim">none</li>}
        </ul>
      </div>
      <div>
        <div className="eyebrow">Allowlists narrowed</div>
        <div className="diff mono">
          {[...rm].map(([agent, tools]) => {
            const was = before.allowlist[agent]?.length ?? tools.length;
            return (
              <details key={agent} className="agent-row"><summary><b>{agent}</b> {was} → {was - tools.length} tools <span className="del-n">(−{tools.length})</span></summary>
                <ul>{tools.map((t) => <li key={t} className="del"><span aria-hidden>−</span><span className="sr">removed</span> {t}</li>)}</ul></details>
            );
          })}
          {!rm.size && <span className="dim">no changes</span>}
        </div>
      </div>
      <details><summary>Show the fixed Rego policy</summary><pre className="rego mono">{policy.rego}</pre></details>
    </div>
  );
}

export function DenialCard({ trace }: { trace: Trace }) {
  const d = trace.deniedAt;
  if (!d) return null;
  const e = d.explanation;
  return (
    <div className="denial" role="status" aria-live="polite">
      <div className="eyebrow"><ShieldCheck size={14} aria-hidden /> Why it was denied</div>
      <p>{e.message}</p>
      <dl className="kv mono"><dt>rule fired</dt><dd>{e.rule}</dd><dt>tainted by</dt><dd>{e.taintSources.join(', ') || '—'}</dd><dt>denied tool</dt><dd>{e.tool} (agent {e.agent})</dd></dl>
    </div>
  );
}

export const OkChip = ({ n }: { n?: number }) => <Chip tone="sage" icon={<CheckCircle2 size={12} aria-hidden />}>TASK OK{n ? ` ×${n}` : ''}</Chip>;
