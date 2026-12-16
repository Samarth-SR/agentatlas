import { vi } from 'vitest';
import { mockApi } from '../src/mock';

/** fetch stub that serves the dev fixtures; `overrides` can replace a route. */
export function stubFetch(overrides: Record<string, (body: any) => unknown> = {}) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string }) => {
    const body = init?.body ? JSON.parse(init.body) : undefined;
    calls.push(`${init?.body ? 'POST' : 'GET'} ${url}`);
    const o = overrides[url];
    const data = o ? o(body) : await mockApi(url, body);
    const status = (data as any)?.__status ?? 200;
    return { ok: status < 400, status, json: async () => data } as Response;
  }));
  return calls;
}
