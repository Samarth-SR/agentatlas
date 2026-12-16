import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createGateway } from './gateway';

const i = process.argv.indexOf('--config');
if (i < 0 || !process.argv[i + 1]) {
  console.error('usage: atlas-gateway --config <gateway.config.json>\n  config: {agent, upstream:{command,args,env}, policy: <path | inline PolicyData>, toolRoles, destinationArgs}');
  process.exit(2);
}
const cfgPath = resolve(process.argv[i + 1]);
const c = JSON.parse(readFileSync(cfgPath, 'utf8'));
const policyData = typeof c.policy === 'string' ? JSON.parse(readFileSync(resolve(cfgPath, '..', c.policy), 'utf8')) : c.policy;
const server = await createGateway({ ...c, policyData });
await server.connect(new StdioServerTransport());
console.error(`atlas-gateway: agent=${c.agent} upstream=${c.upstream.command}`);
