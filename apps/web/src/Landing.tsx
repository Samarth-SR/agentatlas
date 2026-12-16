import { Play } from 'lucide-react';
import { Graph } from './Graph';
import { useAtlas, Waking } from './store';
import { ResultsCard } from './views';

export function Landing({ onJudge, onGo }: { onJudge: () => void; onGo: (v: string) => void }) {
  const { scan, health, evalRes } = useAtlas();
  const f = scan?.flows[0];
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">ACTTRIDENT AI HACKATHON 2026 · ROUND 2</div>
          <h1>See every path an attacker can take through your AI agents. Then close it.</h1>
          <p className="thesis">Prompt injection can't be reliably detected, so AgentAtlas makes it harmless instead. Enforcement is deterministic and holds no matter what payload is used.</p>
          <div className="cta">
            <button className="btn btn-lg" onClick={onJudge}><Play size={16} aria-hidden /> Judge mode (90 s guided tour)</button>
            <button className="btn btn-lg btn-ghost" onClick={() => onGo('try')}>Try to break it</button>
            <button className="btn btn-lg btn-ghost" onClick={() => onGo('map')}>Map your own config</button>
          </div>
          <div className="status-line"><Waking health={health} />{health && !health.offline && <span className="chip chip-grey mono">engine ready · policy engine {health.policyEngine}</span>}</div>
        </div>
        <div className="hero-vis card">
          <div className="eyebrow pad-s">acme-prod · live scan</div>
          {scan && f ? <>
            <Graph graph={scan.graph} flows={scan.flows} focus pathState={{ path: f.path, tone: 'select', progress: 0 }} height={320} label={`Capability graph of acme-prod with flow#1 highlighted: ${f.title}`} />
            <p className="mono stat-line">{scan.stats.agents} agents · {scan.stats.tools} tools · {scan.stats.flows} toxic flows</p>
          </> : <div className="skeleton" aria-hidden><i /><i /><i /><i /></div>}
        </div>
      </section>
      <section className="sec band">
        <div className="trio">
          <div><div className="eyebrow">01 Map</div><h3>Every path, ranked</h3><p>Agents, MCP servers, tools, credentials and sinks become one graph. Toxic flows (untrusted input → sensitive data → exfil sink) are found by graph search and sorted by blast radius.</p></div>
          <div><div className="eyebrow">02 Prove</div><h3>A canary, not a guess</h3><p>A red-team payload is injected into an agent in a sandbox. A flow is VERIFIED only when a canary secret reaches the mock sink.</p></div>
          <div><div className="eyebrow">03 Enforce</div><h3>Harmless by policy</h3><p>A least-privilege OPA/Rego policy is synthesized and a human approves it. The same attack re-runs and is BLOCKED while legitimate tasks still succeed.</p></div>
        </div>
      </section>
      <section className="sec"><ResultsCard e={evalRes} /></section>
      <section className="sec">
        <div className="eyebrow">What's real vs simulated</div>
        <div className="rvs">
          <div className="card pad"><b>Real</b><ul><li>Toxic-flow graph search</li><li>Policy engine (OPA compiled to WASM)</li><li>The LLM agent, when the run is labelled LIVE</li></ul></div>
          <div className="card pad"><b>Simulated</b><ul><li>Tools and the sandbox world (mock data, mock sink)</li><li>Recorded runs, always labelled with date and model</li></ul></div>
        </div>
      </section>
    </>
  );
}
