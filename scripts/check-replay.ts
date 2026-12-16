// Shows what a visitor gets with no API key: recorded real-LLM runs, and the recorded attack replayed under the policy.
import { createEngine } from '../apps/server/src/engine';
const e = await createEngine({ LLM_PROVIDER: 'gemini' });
for (const id of ['github-mcp-incident', 'support-bot-html-comment']) for (const mode of ['before', 'after'] as const) {
  const t = await e.prove(e.scenario(id)!, mode);
  console.log(id, mode, t.verdict, t.provider.name, t.provider.model, '|', t.provider.fallbackReason, '| denied:', t.deniedAt?.tool ?? '-');
}
