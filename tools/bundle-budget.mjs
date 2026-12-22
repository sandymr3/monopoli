/**
 * The bundle budgets (docs/roadmap.md NFR), checked in CI after `pnpm build`:
 * - initial JS: what the first page load downloads, i.e. the entry and its static imports
 * - all JS: the same plus every lazy chunk (networking, Customise, Settings)
 * - offline: every file the installed app stores (raw bytes, no source maps)
 * Sizes come from Vite's manifest, so a lazy chunk can't pass as initial or the reverse.
 *
 *   node tools/bundle-budget.mjs [dist]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

export const BUDGET = { initial: 600 * 1024, all: 700 * 1024, offline: 8 * 1024 * 1024 };

const gz = (path) => gzipSync(readFileSync(path), { level: 9 }).length;

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
}

/** Measures a build. Throws when it finds no entry: nothing measured must never pass. */
export function measure(dist) {
  const path = join(dist, '.vite', 'manifest.json');
  if (!existsSync(path)) throw new Error(`no Vite manifest at ${path}: run pnpm build`);
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const seen = new Set();
  const visit = (key) => {
    if (seen.has(key)) return;
    if (!manifest[key]) throw new Error(`manifest has no chunk ${key}`);
    seen.add(key);
    for (const k of manifest[key].imports ?? []) visit(k);
  };
  for (const [key, chunk] of Object.entries(manifest)) if (chunk.isEntry) visit(key);
  const initialFiles = [...seen].map((k) => manifest[k].file).filter((f) => f.endsWith('.js'));
  if (initialFiles.length === 0) throw new Error('manifest has no JS entry');
  const shipped = files(dist).filter((f) => !f.endsWith('.map') && !f.startsWith(join(dist, '.vite')));
  const sum = (list, size) => list.reduce((n, f) => n + size(f), 0);
  return {
    initial: sum(initialFiles.map((f) => join(dist, f)), gz),
    all: sum(shipped.filter((f) => f.startsWith(join(dist, 'assets')) && f.endsWith('.js')), gz),
    offline: sum(shipped, (f) => statSync(f).size),
  };
}

/** The budgets a measurement breaks. */
export function over(sizes, budget = BUDGET) {
  return Object.keys(budget).filter((k) => sizes[k] > budget[k]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sizes = measure(process.argv[2] ?? 'apps/web/dist');
  const broken = over(sizes);
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  const label = { initial: 'initial JS (gzip)', all: 'all JS (gzip)', offline: 'offline download' };
  for (const k of Object.keys(BUDGET)) console.log(`[${broken.includes(k) ? 'FAIL' : 'PASS'}] ${label[k].padEnd(18)} ${kb(sizes[k])} of ${kb(BUDGET[k])}`);
  process.exit(broken.length ? 1 : 0);
}
