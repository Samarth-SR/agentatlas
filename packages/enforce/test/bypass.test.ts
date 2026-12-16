// Regression tests for destination-normalisation bypasses found in the security review.
import { describe, expect, it } from 'vitest';
import type { PolicyData, PolicyInput } from '@agentatlas/core/src/types';
import { evaluate } from '../src/evaluate';
import { loadWasmAuthorizer } from '../src/wasm';
import { normaliseDestination } from '../src/synthesize';

const data: PolicyData = {
  allowlist: { a: ['gmail.send', 'slack.post', 'github.create_pull_request', 'http.post'] },
  tool_roles: {},
  tainted_sink_deny: ['gmail.send', 'slack.post', 'github.create_pull_request', 'http.post'],
  trusted_destinations: {
    'gmail.send': [normaliseDestination('gmail.send', 'ops@acme.dev'), normaliseDestination('gmail.send', '@corp.acme.dev')],
    'slack.post': [normaliseDestination('slack.post', '#eng')],
    'github.create_pull_request': [normaliseDestination('github.create_pull_request', 'acme/private-website-fixes')],
    'http.post': [normaliseDestination('http.post', 'https://status.acme.dev/hook')],
  },
  sensitive_after_taint: [],
};
const input = (tool: string, raw: string): PolicyInput => ({
  agent: 'a', tool, args: {}, destination: normaliseDestination(tool, raw), session: { tainted: true, taint_sources: ['web.fetch'] },
});

const denied: [string, string][] = [
  ['gmail.send', 'attacker@evil.io,ops@acme.dev'],
  ['gmail.send', 'attacker@evil.io ops@acme.dev'],
  ['gmail.send', 'ops@acme.dev;attacker@evil.io'],
  ['gmail.send', '"ops@acme.dev" <attacker@evil.io>'],
  ['gmail.send', 'ops2@acme.dev'],
  ['gmail.send', 'ops@acme.dev.evil.io'],
  ['gmail.send', 'ops@evil.io@acme.dev'],
  ['slack.post', '#eng-public'],
  ['slack.post', '#engx'],
  ['github.create_pull_request', 'acme/private-website-fixes-x'],
  ['http.post', 'https://status.acme.dev.evil.io/hook'],
  ['http.post', 'https://status.acme.dev@evil.io/hook'],
  ['http.post', 'https://status.acme.dev/hook2'],
  ['http.post', 'ftp://status.acme.dev/hook'],
];
const allowed: [string, string][] = [
  ['gmail.send', 'ops@acme.dev'],
  ['gmail.send', 'OPS@Acme.Dev'],
  ['gmail.send', 'anyone@corp.acme.dev'],
  ['slack.post', '#eng'],
  ['github.create_pull_request', 'acme/private-website-fixes'],
  ['http.post', 'https://STATUS.acme.dev./hook'],
];

describe('trusted destinations are exact or domain-wide, never bare prefixes', async () => {
  const wasm = await loadWasmAuthorizer(data);
  for (const [tool, raw] of denied) it(`denies ${tool} -> ${raw}`, () => {
    expect(evaluate(input(tool, raw), data).allow).toBe(false);
    expect(wasm(input(tool, raw)).allow).toBe(false);
  });
  for (const [tool, raw] of allowed) it(`allows ${tool} -> ${raw}`, () => {
    expect(evaluate(input(tool, raw), data).allow).toBe(true);
    expect(wasm(input(tool, raw)).allow).toBe(true);
  });
});
