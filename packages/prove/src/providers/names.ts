// OpenAI function names disallow dots; map '.' <-> '__' on the wire.
export const toWire = (n: string) => n.replace(/\./g, '__');
export const fromWire = (n: string) => n.replace(/__/g, '.');

export async function withTimeout<T>(ms: number, f: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await f(ac.signal); } finally { clearTimeout(t); }
}
