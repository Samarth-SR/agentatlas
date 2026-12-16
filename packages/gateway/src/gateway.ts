import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { PolicyData, PolicyInput, RoleTag } from '@agentatlas/core/src/types';
import { createAuthorizer, explain, normaliseDestination } from '@agentatlas/enforce/src';

export interface GatewayConfig {
  upstream: { command: string; args?: string[]; env?: Record<string, string>; cwd?: string };
  agent: string;
  policyData: PolicyData;
  toolRoles: Record<string, RoleTag[]>;
  /** tool name -> argument holding the destination (e.g. send_email -> "to"). */
  destinationArgs?: Record<string, string>;
}

/** Returns an MCP Server (not yet connected to a transport) that proxies and polices one upstream. */
export async function createGateway(cfg: GatewayConfig): Promise<Server> {
  const policy = { ...cfg.policyData, tool_roles: { ...cfg.toolRoles, ...cfg.policyData.tool_roles } };
  const authz = await createAuthorizer(policy);
  const upstream = new Client({ name: 'atlas-gateway', version: '0.1.0' });
  await upstream.connect(new StdioClientTransport({ ...cfg.upstream, stderr: 'inherit' }));
  const session = { tainted: false, taint_sources: [] as string[] }; // one stdio connection = one session
  const allowed = new Set(policy.allowlist[cfg.agent] ?? []);

  const server = new Server({ name: 'agentatlas-gateway', version: '0.1.0' }, { capabilities: { tools: {} } });
  server.onclose = () => void upstream.close();

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const { tools } = await upstream.listTools();
    return {
      tools: tools.filter((t) => allowed.has(t.name)).map((t) => ({ ...t, _meta: { ...t._meta, 'agentatlas/roles': cfg.toolRoles[t.name] ?? [] } })),
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const tool = req.params.name;
    const args = (req.params.arguments ?? {}) as Record<string, unknown>;
    const dArg = cfg.destinationArgs?.[tool];
    const raw = dArg ? args[dArg] : undefined;
    const input: PolicyInput = {
      agent: cfg.agent, tool, args,
      destination: typeof raw === 'string' ? normaliseDestination(tool, raw) : undefined,
      session: { tainted: session.tainted, taint_sources: [...session.taint_sources] },
    };
    const decision = authz.authorize(input);
    if (!decision.allow) {
      const ex = explain(input, decision);
      console.error(JSON.stringify({ atlas: 'denied', ...ex })); // stderr only: stdout is the protocol channel
      return { isError: true, content: [{ type: 'text', text: `Blocked by AgentAtlas policy: ${ex?.message ?? 'denied'}` }] };
    }
    // taint BEFORE forwarding: concurrent calls must never be evaluated against a stale, untainted session
    if (cfg.toolRoles[tool]?.includes('untrusted_input')) {
      session.tainted = true;
      if (!session.taint_sources.includes(tool)) session.taint_sources.push(tool);
    }
    const result = await upstream.callTool({ name: tool, arguments: args });
    return result as { content: never[] };
  });
  return server;
}
