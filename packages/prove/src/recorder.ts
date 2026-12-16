import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Trace } from '@agentatlas/core/src/types';

// Candidates cover: repo root cwd, apps/* cwd, source tree, and esbuild bundle in apps/server/dist.
function dirs(): string[] {
  const here = (() => { try { return dirname(fileURLToPath(import.meta.url)); } catch { return process.cwd(); } })();
  return [
    process.env.ATLAS_RECORDED_DIR,
    join(process.cwd(), 'packages/prove/recorded'),
    join(process.cwd(), '../../packages/prove/recorded'),
    join(here, '../recorded'),
    join(here, '../../../packages/prove/recorded'),
  ].filter((d): d is string => !!d);
}

const file = (id: string, mode: string) => `${id}.${mode}.json`;

export function saveRecording(trace: Trace): string {
  const dir = dirs()[0];
  mkdirSync(dir, { recursive: true });
  const p = join(dir, file(trace.scenarioId, trace.mode));
  writeFileSync(p, JSON.stringify(trace, null, 2));
  return p;
}

export function loadRecording(scenarioId: string, mode: 'before' | 'after'): Trace | undefined {
  for (const d of dirs()) {
    const p = join(d, file(scenarioId, mode));
    if (existsSync(p)) { try { return JSON.parse(readFileSync(p, 'utf8')) as Trace; } catch { /* try next */ } }
  }
  return undefined;
}

export const asReplay = (t: Trace): Trace => ({
  ...t,
  provider: { name: 'recorded', model: t.provider.model, live: false, recordedAt: t.startedAt, recordedWith: t.provider.model },
});
