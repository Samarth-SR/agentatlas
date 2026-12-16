import { useCallback, useEffect, useState } from 'react';
import { Compass } from 'lucide-react';
import { AtlasProvider } from './store';
import { Landing } from './Landing';
import { Judge } from './Judge';
import { EnforceView, EvidenceView, GraphView, MapView, ProveView, TryView } from './views';

const NAV: [string, string][] = [['graph', 'Graph'], ['prove', 'Prove'], ['enforce', 'Enforce'], ['try', 'Try to break it'], ['map', 'Map your config'], ['evidence', 'Evidence']];
const hashView = () => (typeof location === 'undefined' ? '' : location.hash.replace(/^#\/?/, '').split('?')[0]);

function Shell() {
  const [view, setView] = useState(hashView());
  const [judge, setJudge] = useState(false);
  useEffect(() => { const h = () => setView(hashView()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  const go = useCallback((v: string) => { location.hash = `/${v}`; setView(v); window.scrollTo?.(0, 0); }, []);
  const exit = useCallback(() => setJudge(false), []);
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="nav no-print">
        <button className="brand" onClick={() => go('')} aria-label="AgentAtlas home"><Compass size={18} aria-hidden /> AgentAtlas</button>
        <nav aria-label="Primary"><ul>{NAV.map(([k, l]) => <li key={k}><a href={`#/${k}`} aria-current={view === k ? 'page' : undefined}>{l}</a></li>)}</ul></nav>
        <button className="btn btn-sm" onClick={() => setJudge(true)}>Judge mode</button>
      </header>
      <main id="main" tabIndex={-1}>
        {view === 'graph' ? <GraphView /> : view === 'prove' ? <ProveView /> : view === 'enforce' ? <EnforceView /> : view === 'try' ? <TryView />
          : view === 'map' ? <MapView /> : view === 'evidence' ? <EvidenceView /> : <Landing onJudge={() => setJudge(true)} onGo={go} />}
      </main>
      <footer className="foot"><span>AgentAtlas · ACTTRIDENT AI Hackathon 2026</span><span className="mono">Icons: Lucide (ISC) · Fonts: Epilogue, JetBrains Mono</span></footer>
      {judge && <Judge onExit={exit} onGo={go} />}
    </>
  );
}

export const App = () => <AtlasProvider><Shell /></AtlasProvider>;
