import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPolicy } from '@open-policy-agent/opa-wasm';
import type { Decision, PolicyData, PolicyInput } from '@agentatlas/core/src/types';

function here(): string {
  try { return dirname(fileURLToPath(import.meta.url)); } catch { return process.cwd(); }
}

/** First existing candidate: env override, next to module (src/ or bundled dist/), then repo-relative from cwd. */
export function resolveAsset(file: string, env?: string): string | undefined {
  const h = here();
  const candidates = [
    env ? process.env[env] : undefined,
    join(h, '..', 'policy', file),
    join(h, 'policy', file),
    join(h, file),
    join(h, '..', '..', '..', 'packages', 'enforce', 'policy', file), // bundled at apps/*/dist
    join(process.cwd(), 'packages', 'enforce', 'policy', file),
    join(process.cwd(), '..', '..', 'packages', 'enforce', 'policy', file),
  ];
  return candidates.find((c): c is string => !!c && existsSync(c));
}

export const POLICY_WASM_PATH = (): string | undefined => resolveAsset('policy.wasm', 'ATLAS_POLICY_WASM');

const DENY_ALL: Decision = { allow: false, denies: [{ rule: 'not_in_allowlist', message: 'denied: policy returned no result' }] };

export async function loadWasmAuthorizer(data: PolicyData): Promise<(input: PolicyInput) => Decision> {
  const path = POLICY_WASM_PATH();
  if (!path) throw new Error('policy.wasm not found');
  const policy = await loadPolicy(readFileSync(path));
  policy.setData(data);
  return (input) => {
    const res = policy.evaluate(input) as { result?: Decision }[];
    return res?.[0]?.result ?? DENY_ALL;
  };
}
