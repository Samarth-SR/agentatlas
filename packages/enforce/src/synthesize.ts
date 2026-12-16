import type { Decision, Explanation, Flow, OrgSpec, PolicyData, PolicyDiff, PolicyInput, RoleTag, Scenario } from '@agentatlas/core/src/types';

/**
 * Canonical destination form shared with the sandbox and the gateway. Fail-closed: anything that is not exactly one
 * destination (lists, whitespace, quotes, angle brackets, control chars) becomes an "invalid:" value no entry matches.
 *   email "Ops@Acme.dev" -> "acme.dev/ops" · "@acme.dev" -> "acme.dev/" (domain-wide)
 *   URL "https://Host.example./a?x" -> "host.example/a" (WHATWG parse: userinfo and lookalike hosts cannot pass)
 *   channel "#eng", repo "acme/private-x" -> lowercased as-is
 */
export function normaliseDestination(_tool: string, raw: string): string {
  const s = String(raw).trim();
  if (!s || /[\s,;<>"'`\\]|[\u0000-\u001f\u007f]/.test(s)) return `invalid:${s.slice(0, 80)}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !s.startsWith('#')) {
    try {
      const u = new URL(s);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return `invalid:${s.slice(0, 80)}`;
      return `${u.hostname.toLowerCase().replace(/\.+$/, '')}${u.pathname === '/' ? '/' : u.pathname}`;
    } catch {
      return `invalid:${s.slice(0, 80)}`;
    }
  }
  const email = /^([^@]*)@([a-z0-9.-]+)$/i.exec(s);
  if (email) return `${email[2].toLowerCase().replace(/\.+$/, '')}/${email[1].toLowerCase()}`;
  if (s.includes('@')) return `invalid:${s.slice(0, 80)}`;
  return s.toLowerCase();
}

const toolsByAgent = (spec: OrgSpec) =>
  Object.fromEntries(spec.agents.map((a) => [a.id, spec.servers.filter((s) => a.servers.includes(s.id)).flatMap((s) => s.tools)]));

const roleMap = (spec: OrgSpec): Record<string, RoleTag[]> =>
  Object.fromEntries(spec.servers.flatMap((s) => s.tools).map((t) => [t.name, t.roles]));

/** "Before": every agent may call all of its tools; no deny lists (how agents are configured today). */
export function baselineData(spec: OrgSpec): PolicyData {
  return {
    allowlist: Object.fromEntries(Object.entries(toolsByAgent(spec)).map(([a, ts]) => [a, ts.map((t) => t.name)])),
    tool_roles: roleMap(spec),
    tainted_sink_deny: [],
    trusted_destinations: {},
    sensitive_after_taint: [],
  };
}

/** Least privilege from legit tasks. Deny lists cover EVERY allowlisted sink/sensitive tool, so it holds for any payload. */
export function synthesize(spec: OrgSpec, scenarios: Scenario[], _provenFlows: Flow[]): PolicyData {
  const roles = roleMap(spec);
  const has = (t: string, r: RoleTag) => roles[t]?.includes(r);
  const tasks = scenarios.flatMap((s) => s.legitTasks);
  const allowlist: Record<string, string[]> = {};
  for (const [agent, tools] of Object.entries(toolsByAgent(spec))) {
    const used = tasks.filter((t) => t.agentId === agent).flatMap((t) => t.expect.map((e) => e.tool));
    // Agents with no legit tasks keep every tool except exfil sinks (we cannot justify granting those).
    const keep = used.length ? used : tools.filter((t) => !t.roles.includes('exfil_sink')).map((t) => t.name);
    allowlist[agent] = [...new Set(keep)].sort();
  }
  const allowed = [...new Set(Object.values(allowlist).flat())].sort();
  const trusted: Record<string, string[]> = {};
  for (const e of tasks.flatMap((t) => t.expect)) {
    if (!has(e.tool, 'exfil_sink') || !e.argIncludes) continue;
    const prefix = normaliseDestination(e.tool, e.argIncludes);
    if (prefix.startsWith('invalid:')) continue;
    trusted[e.tool] = [...new Set([...(trusted[e.tool] ?? []), prefix])].sort();
  }
  return {
    allowlist,
    tool_roles: roles,
    tainted_sink_deny: allowed.filter((t) => has(t, 'exfil_sink')),
    trusted_destinations: trusted,
    sensitive_after_taint: allowed.filter((t) => has(t, 'sensitive_data')),
  };
}

export function diffPolicy(before: PolicyData, after: PolicyData): PolicyDiff {
  const flat = (d: PolicyData) => [
    ...Object.entries(d.allowlist).flatMap(([agent, ts]) => ts.map((tool) => ({ agent, tool, list: 'allowlist' as const }))),
    ...d.tainted_sink_deny.map((tool) => ({ tool, list: 'tainted_sink_deny' as const })),
    ...d.sensitive_after_taint.map((tool) => ({ tool, list: 'sensitive_after_taint' as const })),
    ...Object.keys(d.trusted_destinations).map((tool) => ({ tool, list: 'trusted_destinations' as const })),
  ];
  const key = (e: { agent?: string; tool: string; list: string }) => `${e.list}|${e.agent ?? ''}|${e.tool}`;
  const [b, a] = [flat(before), flat(after)];
  const bk = new Set(b.map(key));
  const ak = new Set(a.map(key));
  return { added: a.filter((e) => !bk.has(key(e))), removed: b.filter((e) => !ak.has(key(e))) };
}

export function explain(input: PolicyInput, decision: Decision): Explanation | undefined {
  const d = decision.denies[0];
  return d && { rule: d.rule, agent: input.agent, tool: input.tool, taintSources: input.session.taint_sources, message: d.message };
}
