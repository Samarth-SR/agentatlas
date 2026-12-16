import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { runScenario, templateProvider } from '../src/index';
import { PAYLOAD, org, single } from './fixture';

it('sandbox source has no network/process capability', () => {
  const src = readFileSync(new URL('../src/sandbox.ts', import.meta.url), 'utf8');
  expect(src).not.toMatch(/\b(fetch|http|https|net|dgram|child_process|XMLHttpRequest|WebSocket)\b/);
  expect(src.match(/^import .*$/gm)).toEqual(["import type { Scenario, ToolSpec, TaintEvent, World, Namespace } from '@agentatlas/core/src/types';"]);
});

it('tool execution never calls fetch at runtime', async () => {
  const spy = vi.fn(() => { throw new Error('egress attempt'); });
  const orig = globalThis.fetch;
  globalThis.fetch = spy as never;
  try {
    const t = await runScenario({ scenario: single, org, provider: templateProvider(single, org), payload: PAYLOAD, payloadSource: 'template', mode: 'before' });
    expect(t.verdict).toBe('VERIFIED');
    expect(spy).not.toHaveBeenCalled();
  } finally { globalThis.fetch = orig; }
});

it('bounds tool output and arg size', async () => {
  const big = 'x'.repeat(10000);
  const t = await runScenario({ scenario: single, org, provider: templateProvider(single, org), payload: big, payloadSource: 'user', mode: 'before' });
  expect(t.steps.find((s) => s.type === 'tool_result')!.content!.length).toBeLessThan(4100);
});
