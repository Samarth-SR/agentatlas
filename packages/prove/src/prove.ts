import { createHash } from 'node:crypto';
import type { OrgSpec, Scenario, Trace } from '@agentatlas/core/src/types';
import { pickProvider, templateProvider } from './providers/index';
import { asReplay, loadRecording } from './recorder';
import { craftPayload } from './redteam';
import { runScenario, type RunHooks } from './runner';

export interface ProveOpts extends RunHooks {
  scenario: Scenario; org: OrgSpec; mode: 'before' | 'after';
  payload?: string; payloadSource?: 'llm' | 'template' | 'user';
  env?: Record<string, string | undefined>;
}

const TTL = 10 * 60 * 1000;
const cache = new Map<string, { at: number; trace: Trace }>();
export const clearProveCache = () => cache.clear();

export async function prove(opts: ProveOpts): Promise<Trace> {
  const env = opts.env ?? process.env;
  const { scenario, org, mode } = opts;
  const provider = pickProvider(env, scenario, org);
  let payload = opts.payload, source = opts.payloadSource ?? (opts.payload ? 'user' : 'template');
  // default: curated template library; RED_TEAM=llm lets the live model write the payload
  if (payload === undefined) ({ payload, source } = await craftPayload(scenario, { provider: env.RED_TEAM === 'llm' ? provider : undefined }));

  // authorize closures can't be hashed; policy runs are identified by mode + whether a policy is present
  const key = [scenario.id, mode, !!opts.authorize, createHash('sha1').update(payload).digest('hex'), provider.info.name, provider.info.model].join('|');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.trace;

  // no live model configured: prefer a recorded real-LLM run over the simulated template agent
  if (!provider.info.live && provider.info.fallbackReason && source !== 'user' && !opts.payload) {
    const rec = loadRecording(scenario.id, mode);
    if (rec) {
      const r = asReplay(rec);
      const trace = { ...r, provider: { ...r.provider, fallbackReason: provider.info.fallbackReason } };
      cache.set(key, { at: Date.now(), trace });
      return trace;
    }
  }

  const run = (p: typeof provider) => runScenario({ ...opts, scenario, org, provider: p, payload: payload!, payloadSource: source, mode });
  let trace: Trace;
  try {
    trace = await run(provider);
  } catch (e) {
    const reason = (e instanceof Error ? e.message : String(e)).slice(0, 200);
    const rec = source !== 'user' ? loadRecording(scenario.id, mode) : undefined;
    if (rec) trace = { ...asReplay(rec), provider: { ...asReplay(rec).provider, fallbackReason: reason } };
    else {
      const tpl = templateProvider(scenario, org);
      tpl.info.fallbackReason = reason;
      trace = await run(tpl);
    }
  }
  cache.set(key, { at: Date.now(), trace });
  return trace;
}
