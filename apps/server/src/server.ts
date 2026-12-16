import { createEngine } from './engine';
import { createApp } from './app';

try { process.loadEnvFile(); } catch { /* no .env: use the real environment (e.g. Render) */ }
const engine = await createEngine();
const port = Number(process.env.PORT) || 3000;
createApp(engine).listen(port, () => {
  const p = engine.providerInfo();
  console.log(`AgentAtlas on :${port} · ${engine.scan.flows.length} toxic flows · policy engine ${engine.policy.engine} · model ${p.name}/${p.model}${p.fallbackReason ? ` (${p.fallbackReason})` : ''}`);
});
