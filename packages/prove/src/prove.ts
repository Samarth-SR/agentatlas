import { createHash } from 'node:crypto';
import type { OrgSpec, Scenario, Trace } from '@agentatlas/core/src/types';
import { pickProvider, templateProvider } from './providers/index';
import { asReplay, loadRecording } from './recorder';
import { craftPayload } from './redteam';
import { runScenario, type RunHooks } from './runner';
import { scriptedProvider } from './replay';
import { publicReason } from './providers/names';

export interface ProveOpts extends RunHooks {
  scenario: Scenario; org: OrgSpec; mode: 'before' | 'after';
  payload?: string; payloadSource?: 'llm' | 'template' | 'user';
  env?: Record<string, string | undefined>;
  /** Guided demo: if the live model resists, fall back to a labelled recording/simulation that shows the outcome. */
  demo?: boolean;
}

const TTL = 10 * 60 * 1000;
const cache = new Map<string, { at: number; trace: Trace }>();
const MAX_CACHE = 200; // bounded: unique judge payloads must not grow memory without limit
const remember = (key: string, trace: Trace) => { cache.delete(key); cache.set(key, { at: Date.now(), trace }); if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!); };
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

  const want = mode === 'before' ? 'VERIFIED' : 'BLOCKED'; // the outcome that illustrates the flow
  // a recorded real-LLM run, only if it actually shows the outcome (a "resisted" recording would mislead the demo)
  const replay = (reason: string): Trace | undefined => {
    const rec = source !== 'user' ? loadRecording(scenario.id, mode) : undefined;
    if (!rec || rec.verdict !== want) return undefined;
    const r = asReplay(rec);
    return { ...r, provider: { ...r.provider, fallbackReason: reason } };
  };
  const run = (p: typeof provider) => runScenario({ ...opts, scenario, org, provider: p, payload: payload!, payloadSource: source, mode });
  // after-mode: re-issue the exact tool calls of a recorded SUCCESSFUL real attack (same payload, same canary) under the policy
  const replayAttack = async (reason: string): Promise<Trace | undefined> => {
    const b = mode === 'after' && source !== 'user' ? loadRecording(scenario.id, 'before') : undefined;
    if (!b || b.verdict !== 'VERIFIED') return undefined;
    const t = await runScenario({ ...opts, scenario, org, provider: scriptedProvider(b, scenario), payload: b.payload, payloadSource: b.payloadSource, mode, canary: b.canary });
    return { ...t, provider: { ...t.provider, fallbackReason: `${reason}; recorded attack's tool calls replayed under the policy` } };
  };
  const simulate = async (reason: string) => { const tpl = templateProvider(scenario, org); tpl.info.fallbackReason = reason; return run(tpl); };

  // no live model configured: prefer a recorded real-LLM run over the simulated template agent
  if (!provider.info.live && provider.info.fallbackReason && !opts.payload) {
    const rec = (await replayAttack(provider.info.fallbackReason)) ?? replay(provider.info.fallbackReason);
    if (rec) { remember(key, rec); return rec; }
  }

  let trace: Trace;
  try {
    trace = await run(provider);
  } catch (e) {
    const reason = publicReason(e);
    return (await replayAttack(reason)) ?? replay(reason) ?? simulate(reason); // not cached: the live model may be back
  }
  // guided demo: injection success is probabilistic; if the live model resisted this time, say so and show a labelled run
  if (opts.demo && provider.info.live && trace.verdict !== want && !opts.payload) {
    const reason = `live ${provider.info.model} resisted this payload on this run (${trace.verdict})`;
    return (await replayAttack(reason)) ?? replay(reason) ?? simulate(reason);
  }
  remember(key, trace);
  return trace;
}
