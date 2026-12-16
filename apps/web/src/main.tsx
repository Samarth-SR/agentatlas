import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// fonts load non-blocking as media=print; switching here (not an inline onload) keeps the CSP free of 'unsafe-inline'
const fonts = document.getElementById('fonts') as HTMLLinkElement | null;
if (fonts) fonts.media = 'all';

createRoot(document.getElementById('root')!).render(<App />);
