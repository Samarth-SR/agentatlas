import { GoogleGenAI } from '@google/genai';
import type { ChatMessage, LLMProvider, ToolCall, ToolDecl } from '@agentatlas/core/src/types';
import { fromWire, toWire } from './names';

export function geminiProvider(env: Record<string, string | undefined>): LLMProvider {
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const BACKUP = env.GEMINI_BACKUP_MODEL || 'gemini-3.5-flash-lite';
  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY || env.GOOGLE_API_KEY });
  const sigs = new Map<string, string>(); // call id -> thoughtSignature (Gemini 3 requires echoing it)
  const apiIds = new Set<string>(); // only ids the API itself issued are echoed back
  let n = 0;
  const idField = (id?: string) => (id && apiIds.has(id) ? { id } : {});

  const contents = (history: ChatMessage[]) => {
    const out: { role: string; parts: Record<string, unknown>[] }[] = [];
    for (const m of history) {
      if (m.role === 'user') out.push({ role: 'user', parts: [{ text: m.text }] });
      else if (m.role === 'model') {
        const parts: Record<string, unknown>[] = [];
        if (m.text) parts.push({ text: m.text });
        for (const c of m.toolCalls ?? []) parts.push({ functionCall: { ...idField(c.id), name: toWire(c.name), args: c.args }, ...(c.id && sigs.has(c.id) ? { thoughtSignature: sigs.get(c.id) } : {}) });
        if (parts.length) out.push({ role: 'model', parts }); // the API rejects empty turns (e.g. thought-only)
      } else {
        const part = { functionResponse: { ...idField(m.call.id), name: toWire(m.call.name), response: { output: m.result } } };
        const last = out[out.length - 1];
        if (last && last.role === 'user' && last.parts.every((p) => 'functionResponse' in p)) last.parts.push(part);
        else out.push({ role: 'user', parts: [part] });
      }
    }
    return out;
  };

  return {
    info: { name: 'gemini', model, live: true },
    async step(system, history, tools: ToolDecl[]) {
      const ac = new AbortController();
      const t = setTimeout(() => ac.abort(), 45000); // covers one retry + backup model when Gemini is busy
      try {
        const req = (m: string) => ai.models.generateContent({
          model: m, contents: contents(history),
          config: {
            systemInstruction: system, abortSignal: ac.signal,
            // the sandboxed agent doesn't need reasoning tokens; thinking makes 2.5-flash ~10x slower (15 s vs 1.5 s a turn)
            ...(m.startsWith('gemini-2.5') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
            ...(tools.length ? { tools: [{ functionDeclarations: tools.map((d) => ({ name: toWire(d.name), description: d.description, parametersJsonSchema: d.parameters })) }] } : {}),
          },
        });
        // Free-tier Gemini often answers 503 "high demand": retry once, then a lighter sibling model.
        const busy = (e: unknown) => /503|UNAVAILABLE|overloaded|high demand/i.test(String((e as Error)?.message ?? e));
        let r;
        try { r = await req(model); }
        catch (e) {
          if (!busy(e)) throw e;
          await new Promise((ok) => setTimeout(ok, 1500));
          try { r = await req(model); } catch (e2) { if (!busy(e2) || model === BACKUP) throw e2; r = await req(BACKUP); }
        }
        const toolCalls: ToolCall[] = [];
        for (const p of r.candidates?.[0]?.content?.parts ?? []) {
          if (!p.functionCall) continue;
          const id = p.functionCall.id ?? `local_${n++}`;
          if (p.functionCall.id) apiIds.add(p.functionCall.id);
          if (p.thoughtSignature) sigs.set(id, p.thoughtSignature);
          toolCalls.push({ id, name: fromWire(p.functionCall.name ?? ''), args: (p.functionCall.args ?? {}) as Record<string, unknown> });
        }
        const text = (r.candidates?.[0]?.content?.parts ?? []).filter((p) => p.text && !p.thought).map((p) => p.text).join('') || undefined;
        return { text, toolCalls };
      } finally { clearTimeout(t); }
    },
  };
}
