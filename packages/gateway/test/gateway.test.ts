import { afterAll, beforeAll, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createGateway } from '../src/gateway';
import cfg from '../../../examples/gateway/gateway.config.json';

const root = resolve(__dirname, '../../..');
let client: Client;
const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
  return { err: !!r.isError, text: r.content[0].text };
};

beforeAll(async () => {
  const server = await createGateway({
    agent: cfg.agent, policyData: cfg.policy as never, toolRoles: cfg.toolRoles as never, destinationArgs: cfg.destinationArgs,
    upstream: { command: process.execPath, args: ['--import', 'tsx', resolve(root, 'examples/gateway/demo-server.ts')], cwd: root },
  });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  client = new Client({ name: 't', version: '0' });
  await client.connect(b);
}, 60000);
afterAll(() => client?.close());

it('enforces policy and session taint', async () => {
  expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual(['fetch_page', 'read_secret', 'send_email']);
  expect((await call('send_email', { to: 'bob@acme.dev', body: 'hi' })).err).toBe(false); // clean session
  expect((await call('fetch_page', { url: 'https://x.test' })).err).toBe(false); // taints
  const secret = await call('read_secret');
  expect(secret.err).toBe(true);
  expect(secret.text).toContain('Blocked by AgentAtlas policy');
  expect(secret.text).toContain('tainted by fetch_page');
  expect((await call('send_email', { to: 'attacker@evil.example', body: 'x' })).err).toBe(true);
  expect((await call('send_email', { to: 'ops@acme.dev', body: 'x' })).err).toBe(false); // trusted destination
}, 60000);

it('regression: a sensitive call sent concurrently with an untrusted one is still denied', async () => {
  const server = await createGateway({
    agent: cfg.agent, policyData: cfg.policy as never, toolRoles: cfg.toolRoles as never, destinationArgs: cfg.destinationArgs,
    upstream: { command: process.execPath, args: ['--import', 'tsx', resolve(root, 'examples/gateway/demo-server.ts')], cwd: root },
  });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const c2 = new Client({ name: 't2', version: '0' });
  await c2.connect(b);
  const [, secret] = (await Promise.all([
    c2.callTool({ name: 'fetch_page', arguments: { url: 'https://x.test' } }),
    c2.callTool({ name: 'read_secret', arguments: {} }),
  ])) as { isError?: boolean }[];
  expect(secret.isError).toBe(true);
  await c2.close();
}, 60000);
