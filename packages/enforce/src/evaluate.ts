import type { Decision, PolicyData, PolicyInput } from '@agentatlas/core/src/types';

/** Pure-TS mirror of policy/agentatlas.rego (same rules, same messages, same order). */
export function evaluate(input: PolicyInput, data: PolicyData): Decision {
  const denies: Decision['denies'] = [];
  const tainted = input.session?.tainted === true;
  const srcs = input.session?.taint_sources ?? [];
  const sources = srcs.length > 0 ? srcs.join(', ') : 'an untrusted source';
  const dest = input.destination ?? '(none)';

  if (!(data.allowlist[input.agent] ?? []).includes(input.tool)) {
    denies.push({ rule: 'not_in_allowlist', message: `${input.tool} denied: not in the allowlist for agent ${input.agent}` });
  }
  if (tainted && data.sensitive_after_taint.includes(input.tool)) {
    denies.push({ rule: 'sensitive_after_taint', message: `${input.tool} denied: sensitive data access after session was tainted by ${sources}` });
  }
  const d = input.destination ?? '';
  // exact match, or a domain-wide entry ending in "/"; mirrors the two `trusted` rules in the Rego
  const trusted = (data.trusted_destinations[input.tool] ?? []).some((t) => d === t || (t.endsWith('/') && d.startsWith(t)));
  if (tainted && data.tainted_sink_deny.includes(input.tool) && !trusted) {
    denies.push({ rule: 'tainted_sink', message: `${input.tool} denied: session tainted by ${sources}; destination ${dest} is not a trusted destination` });
  }
  return { allow: denies.length === 0, denies };
}
