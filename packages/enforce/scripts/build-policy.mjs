import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rego = join(root, 'policy', 'agentatlas.rego');
const out = join(root, 'policy', 'policy.wasm');
const fallback = join(homedir(), 'bin', 'opa.exe');
const opa = process.env.OPA_BIN ?? (existsSync(fallback) ? fallback : 'opa');
const tmp = mkdtempSync(join(tmpdir(), 'atlas-opa-'));
const bundle = join(tmp, 'bundle.tar.gz');

execFileSync(opa, ['build', '-t', 'wasm', '-e', 'agentatlas/authz/decision', rego, '-o', bundle], { stdio: 'inherit' });

// Minimal tar reader (512-byte headers): avoids depending on a tar CLI.
const tar = gunzipSync(readFileSync(bundle));
let wasm;
for (let o = 0; o + 512 <= tar.length; ) {
  const name = tar.toString('utf8', o, o + 100).replace(/\0.*$/, '');
  if (!name) break;
  const size = parseInt(tar.toString('utf8', o + 124, o + 136).replace(/\0.*$/, '').trim() || '0', 8);
  if (name.replace(/^\//, '') === 'policy.wasm') wasm = tar.subarray(o + 512, o + 512 + size);
  o += 512 + Math.ceil(size / 512) * 512;
}
if (!wasm) throw new Error('policy.wasm not found in bundle');
writeFileSync(out, wasm);
console.log(`wrote ${out} (${wasm.length} bytes)`);
