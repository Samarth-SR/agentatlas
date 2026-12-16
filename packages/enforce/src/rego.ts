import { readFileSync } from 'node:fs';
import { resolveAsset } from './wasm';

/** Policy source text (shown in the UI / evidence pack). Empty string if the file is not shipped. */
export function readRego(): string {
  const p = resolveAsset('agentatlas.rego');
  return p ? readFileSync(p, 'utf8') : '';
}
export const REGO_SOURCE: string = readRego();
