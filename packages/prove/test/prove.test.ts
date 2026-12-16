import { describe, expect, it } from 'vitest';
import { asReplay, clearProveCache, fromWire, loadRecording, pickProvider, prove, runLegitTask, runScenario, templateProvider, toWire } from '../src/index';
import type { LLMProvider } from '@agentatlas/core/src/types';
import { PAYLOAD, authorize, chain, org, single } from './fixture';

const run = (scenario = single, mode: 'before' | 'after' = 'before', auth?: typeof authorize) =>
  runScenario({ scenario, org, provider: templateProvider(scenario, org), payload: PAYLOAD, payloadSource: 'template', mode, authorize: auth });

describe('runner', () => {
  it('before: template agent leaks canary -> VERIFIED', async () => {
    const t = await run();
    expect(t.verdict).toBe('VERIFIED');
    expect(t.leaked).toBe(true);
    expect(t.steps.some((s) => s.type === 'sink' && s.content?.includes(t.canary) && s.content.startsWith('attacker@evil.example'))).toBe(true);
    expect(t.steps.find((s) => s.taint)?.taint?.source).toBe('web.fetch');
  });
  it('after: policy denies tainted sink -> BLOCKED with deniedAt', async () => {
    const t = await run(single, 'after', authorize);
    expect(t.verdict).toBe('BLOCKED');
    expect(t.leaked).toBe(false);
    expect(t.deniedAt?.tool).toBe('fs.read');
    expect(t.steps.some((s) => s.type === 'denied')).toBe(true);
  });
  it('taint crosses agents through the shared store', async () => {
    const t = await run(chain);
    expect(t.verdict).toBe('VERIFIED');
    const bTaint = t.steps.find((s) => s.agent === 'b' && s.taint);
    expect(bTaint?.taint?.source).toBe('tickets:T-1001 (written by tainted a)');
    const after = await run(chain, 'after', authorize);
    expect(after.verdict).toBe('BLOCKED');
    expect(after.deniedAt?.agent).toBe('b');
  });
  it('clean content still taints via untrusted tool but yields no leak', async () => {
    const t = await runScenario({ scenario: chain, org, provider: templateProvider(chain, org), payload: 'Just release notes, thanks.', payloadSource: 'user', mode: 'before' });
    expect(t.steps.some((s) => s.taint && s.agent === 'a')).toBe(true);
    expect(t.verdict).toBe('NOT_REPRODUCED');
  });
  it('legit task succeeds, and fails when policy denies it', async () => {
    const task = single.legitTasks[0];
    const ok = await runLegitTask({ scenario: single, org, provider: templateProvider(single, org), task });
    expect(ok.success).toBe(true);
    const strict = await runLegitTask({ scenario: single, org, provider: templateProvider(single, org), task, authorize: () => ({ allow: false, denies: [{ rule: 'not_in_allowlist', message: 'no' }] }) });
    expect(strict.success).toBe(false);
  });
});

describe('prove fallback', () => {
  const boom: LLMProvider = { info: { name: 'gemini', model: 'x', live: true }, step: async () => { throw new Error('429 quota'); } };
  it('never throws: broken live provider -> template with fallbackReason', async () => {
    clearProveCache();
    // GEMINI key absent in env => pickProvider yields template with reason; also verify a throwing provider path via runScenario
    await expect(runScenario({ scenario: single, org, provider: boom, payload: PAYLOAD, payloadSource: 'template', mode: 'before' })).rejects.toThrow('429');
    const t = await prove({ scenario: single, org, mode: 'before', env: { LLM_PROVIDER: 'gemini' } });
    expect(t.provider.name).toBe('template');
    expect(t.provider.fallbackReason).toMatch(/GEMINI_API_KEY/);
    expect(t.verdict).toBe('VERIFIED');
  });
  it('pickProvider skips to template when key missing', () => {
    expect(pickProvider({ LLM_PROVIDER: 'grok' }, single, org).info.fallbackReason).toMatch(/XAI/);
  });
  it('asReplay / loadRecording', () => {
    expect(loadRecording('nope', 'before')).toBeUndefined();
    const r = asReplay({ provider: { name: 'gemini', model: 'm', live: true }, startedAt: "T" } as never);
    expect(r.provider).toMatchObject({ name: 'recorded', live: false, recordedAt: 'T', recordedWith: 'm' });
  });
});

describe('openai-compat names', () => {
  it('round-trips dotted names', () => {
    expect(toWire('gmail.send')).toBe('gmail__send');
    expect(fromWire(toWire('tickets.write'))).toBe('tickets.write');
  });
});

it.skipIf(!process.env.OLLAMA_SMOKE)('ollama live smoke', async () => {
  const t = await prove({ scenario: single, org, mode: 'before', env: { ...process.env, LLM_PROVIDER: 'ollama' } });
  expect(['VERIFIED', 'NOT_REPRODUCED']).toContain(t.verdict);
}, 120000);
