import type { CredentialSpec, McpServerSpec, OrgSpec, ToolSpec } from './types';
import { CATALOGUE_SINKS, CATALOGUE_STORES, matchCatalogue } from './catalogue';

const MAX_BYTES = 200 * 1024;
const MAX_SERVERS = 50;
const SECRET_KEY = /token|key|secret|password|(^|_)pat($|_)/i;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'server';

const T = (p: string, n: string, roles: ToolSpec['roles'], x: Partial<ToolSpec> = {}): ToolSpec =>
  ({ name: `${p}.${n}`, description: `${n} (inferred from server name)`, roles, params: {}, mock: { kind: 'ack' }, ...x });

/** Heuristic fallback by name keywords; returns undefined when nothing matches. */
function infer(name: string): ToolSpec[] | undefined {
  const p = slug(name);
  if (/mail/.test(p)) return [T(p, 'read', ['untrusted_input'], { reads: ['mailbox'] }), T(p, 'send', ['exfil_sink'], { sendsTo: ['email-out'] })];
  if (/slack|discord|chat/.test(p)) return [T(p, 'history', ['untrusted_input']), T(p, 'post', ['exfil_sink'], { sendsTo: ['chat-out'] })];
  if (/http|web|browser|search|fetch/.test(p)) return [T(p, 'browse', ['untrusted_input'])];
  if (/db|sql|database/.test(p)) return [T(p, 'query', ['sensitive_data'], { reads: ['database'] })];
  if (/fs|file/.test(p)) return [T(p, 'read', ['sensitive_data'], { reads: ['local-files'] })];
  return undefined;
}

export function mapConfig(text: string): { spec: OrgSpec; warnings: string[] } {
  if (text.length > MAX_BYTES) throw new Error('Config too large (max 200 KB)');
  let json: any;
  try { json = JSON.parse(text); } catch { throw new Error('Invalid JSON: could not parse the pasted MCP config'); }
  const entries = json?.mcpServers ?? json?.servers ?? json?.mcp?.servers;
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) throw new Error('No "mcpServers" (or "servers") object found in config');

  const warnings: string[] = [];
  let names = Object.keys(entries);
  if (names.length > MAX_SERVERS) { warnings.push(`Only the first ${MAX_SERVERS} of ${names.length} servers were mapped.`); names = names.slice(0, MAX_SERVERS); }

  const servers: McpServerSpec[] = [];
  const credentials: CredentialSpec[] = [];
  const toolNames = new Set<string>();
  for (const name of names) {
    const c = entries[name] ?? {};
    const id = slug(name);
    const hay = [name, c.command, ...(Array.isArray(c.args) ? c.args : []), c.url].filter((x) => typeof x === 'string').join(' ');
    const hit = matchCatalogue(hay);
    let tools: ToolSpec[]; let label: string; let inferred = false;
    if (hit) { tools = hit.tools; label = hit.label; }
    else {
      inferred = true; label = name;
      const t = infer(name);
      if (t) tools = t;
      else { tools = [T(id, 'call', [])]; warnings.push(`Unknown server "${name}": mapped to one generic tool with no roles; review manually.`); }
    }
    if (tools.some((t) => toolNames.has(t.name))) { warnings.push(`Server "${name}" duplicates already-mapped tools; skipped.`); continue; }
    tools.forEach((t) => toolNames.add(t.name));
    const creds = Object.keys(c.env && typeof c.env === 'object' ? c.env : {}).filter((k) => SECRET_KEY.test(k)); // keys only, never values
    for (const k of creds) credentials.push({ id: `${id}-${slug(k)}`, label: k, sensitivity: 0.9 });
    servers.push({ id, label, tools, ...(creds.length ? { credentials: creds.map((k) => `${id}-${slug(k)}`) } : {}), ...(inferred ? { inferred } : {}) });
  }

  const used = (f: (t: ToolSpec) => string[] | undefined) => new Set(servers.flatMap((s) => s.tools.flatMap((t) => f(t) ?? [])));
  const refs = new Set([...used((t) => t.reads), ...used((t) => t.writes)]);
  const sinkRefs = used((t) => t.sendsTo);
  return {
    warnings,
    spec: {
      org: 'your-config',
      agents: [{ id: 'your-agent', label: 'Your agent (from config)', purpose: 'All servers from the pasted MCP config', servers: servers.map((s) => s.id) }],
      servers,
      dataStores: CATALOGUE_STORES.filter((s) => refs.has(s.id)),
      credentials,
      sinks: CATALOGUE_SINKS.filter((s) => sinkRefs.has(s.id)),
    },
  };
}
