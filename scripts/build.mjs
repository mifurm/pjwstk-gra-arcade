// Builds the static site into dist/: the page, its stylesheet and the ES modules, plus version.json
// (commit + build time) so a live check can tell that the deployed site is the build it expects.
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'dist');

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(resolve(root, 'index.html'), resolve(output, 'index.html'));
await cp(resolve(root, 'styles.css'), resolve(output, 'styles.css'));
await cp(resolve(root, 'src'), resolve(output, 'src'), { recursive: true });
await writeFile(
  resolve(output, 'version.json'),
  `${JSON.stringify({ commit: process.env.GITHUB_SHA ?? 'local', builtAt: new Date().toISOString() }, null, 2)}\n`,
);
console.log(`Built ${output}`);
