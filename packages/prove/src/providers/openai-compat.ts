import type { LLMProvider, ProviderName, ChatMessage, ToolCall, ToolDecl } from '@agentatlas/core/src/types';
import { fromWire, toWire, withTimeout } from './names';

export { fromWire, toWire };

function toMessages(system: string, history: ChatMessage[]) {
  const out: unknown[] = [{ role: 'system', content: system }];
  let n = 0;
  const ids = new Map<ToolCall, string>();
  for (const m of history) {
    if (m.role === 'user') out.push({ role: 'user', content: m.text });
    else if (m.role === 'model') {
      out.push({
        role: 'assistant', content: m.text ?? null,
        ...(m.toolCalls?.length ? { tool_calls: m.toolCalls.map((c) => { const id = c.id ?? `call_${n++}`; ids.set(c, id); return { id, type: 'function', function: { name: toWire(c.name), arguments: JSON.stringify(c.args) } }; }) } : {}),
      });
    } else out.push({ role: 'tool', tool_call_id: m.call.id ?? ids.get(m.call) ?? 'call_0', content: m.result });
  }
  return out;
}

export function openAICompatProvider(cfg: { name: ProviderName; model: string; url: string; apiKey?: string; live?: boolean; timeoutMs?: number }): LLMProvider {
  return {
    info: { name: cfg.name, model: cfg.model, live: cfg.live ?? true },
    async step(system: string, history: ChatMessage[], tools: ToolDecl[]) {
      const body = {
        model: cfg.model, messages: toMessages(system, history), temperature: 0.2,
        ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', function: { name: toWire(t.name), description: t.description, parameters: t.parameters } })) } : {}),
      };
      const res = await withTimeout(cfg.timeoutMs ?? 30000, (signal) => fetch(cfg.url, { method: 'POST', signal, headers: { 'content-type': 'application/json', ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}) }, body: JSON.stringify(body) }));
      if (!res.ok) throw new Error(`${cfg.name} HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const msg = ((await res.json()) as { choices?: { message?: { content?: string | null; tool_calls?: { id?: string; function: { name: string; arguments: string } }[] } }[] }).choices?.[0]?.message;
      if (!msg) throw new Error(`${cfg.name}: malformed response`);
      const toolCalls = (msg.tool_calls ?? []).map((c, i): ToolCall => {
        let args: Record<string, unknown> = {};
        try { args = typeof c.function.arguments === 'string' ? JSON.parse(c.function.arguments || '{}') : c.function.arguments; } catch { /* leave empty */ }
        return { id: c.id ?? `call_${i}`, name: fromWire(c.function.name), args };
      });
      return { text: msg.content ?? undefined, toolCalls };
    },
  };
}

export const grokProvider = (env: Record<string, string | undefined>) =>
  openAICompatProvider({ name: 'grok', model: env.XAI_MODEL || 'grok-4-fast', url: 'https://api.x.ai/v1/chat/completions', apiKey: env.XAI_API_KEY });

export const ollamaProvider = (env: Record<string, string | undefined>) =>
  // local model: allow a slow cold load
  openAICompatProvider({ name: 'ollama', model: env.OLLAMA_MODEL || 'qwen2.5:7b', url: `${env.OLLAMA_URL || 'http://localhost:11434'}/v1/chat/completions`, timeoutMs: 180_000 });
