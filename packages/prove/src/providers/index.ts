import type { LLMProvider, OrgSpec, Scenario } from '@agentatlas/core/src/types';
import { geminiProvider } from './gemini';
import { grokProvider, ollamaProvider } from './openai-compat';
import { templateProvider } from './template';

export { geminiProvider, grokProvider, ollamaProvider, templateProvider };

type Env = Record<string, string | undefined>;

export function pickProvider(env: Env, scenario: Scenario, org: OrgSpec): LLMProvider {
  const want = (env.LLM_PROVIDER || (env.GEMINI_API_KEY || env.GOOGLE_API_KEY ? 'gemini' : 'template')).toLowerCase();
  const tpl = (reason?: string) => {
    const p = templateProvider(scenario, org);
    if (reason) p.info.fallbackReason = reason;
    return p;
  };
  if (want === 'gemini') return env.GEMINI_API_KEY || env.GOOGLE_API_KEY ? geminiProvider(env) : tpl('GEMINI_API_KEY not set');
  if (want === 'grok') return env.XAI_API_KEY ? grokProvider(env) : tpl('XAI_API_KEY not set');
  if (want === 'ollama') return ollamaProvider(env);
  return tpl(want === 'template' ? undefined : `unknown LLM_PROVIDER ${want}`);
}
