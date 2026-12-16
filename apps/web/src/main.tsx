import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// fonts load non-blocking as media=print; switching here (not an inline onload) keeps the CSP free of 'unsafe-inline'
const fonts = document.getElementById('fonts') as HTMLLinkElement | null;
if (fonts) fonts.media = 'all';

// last line of defence: a render error shows a way back instead of a blank page
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <div className="card pad" role="alert" style={{ margin: '4rem auto', maxWidth: 520 }}><p>Something went wrong while drawing this view.</p><button className="btn" onClick={() => location.reload()}>Reload AgentAtlas</button></div>
      : this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(<Boundary><App /></Boundary>);
