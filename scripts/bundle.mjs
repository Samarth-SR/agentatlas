// Bundles a Node entry with our workspace TS packages inlined and every third-party dependency left external.
// usage: node scripts/bundle.mjs <entry.ts> <outfile.js>
import { build } from 'esbuild';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const [entry, outfile] = process.argv.slice(2);
const deps = new Set();
for (const dir of ['packages', 'apps']) {
  for (const name of readdirSync(dir)) {
    const pj = `${dir}/${name}/package.json`;
    if (!existsSync(pj)) continue;
    const { dependencies = {} } = JSON.parse(readFileSync(pj, 'utf8'));
    Object.keys(dependencies).filter((d) => !d.startsWith('@agentatlas/')).forEach((d) => deps.add(d));
  }
}
await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: [...deps],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info',
});
