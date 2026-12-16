// OpenAI function names disallow dots; map '.' <-> '__' on the wire.
export const toWire = (n: string) => n.replace(/\./g, '__');
export const fromWire = (n: string) => n.replace(/__/g, '.');

export async function withTimeout<T>(ms: number, f: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await f(ac.signal); } finally { clearTimeout(t); }
}

/** Client-safe reason for a provider failure; the full error goes to server logs only. */
export function publicReason(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  console.error('[provider error]', m.slice(0, 500));
  if (/429|quota|rate.?limit|resource.?exhausted/i.test(m)) return 'live model rate-limited or out of quota';
  if (/abort|timeout|timed out/i.test(m)) return 'live model timed out';
  if (/api.?key|401|403|permission|unauth/i.test(m)) return 'live model not authorised';
  return 'live model error';
}
