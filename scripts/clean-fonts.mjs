// 默认清理 dist/ 里的字体；也可以传入别的构建目录，例如：node scripts/clean-fonts.mjs dist-pages
import { readdir, readFile, writeFile, unlink, stat } from 'node:fs/promises';
import path from 'node:path';

const assetsDir = path.join(path.resolve(process.argv[2] || 'dist'), 'assets');
const files = await readdir(assetsDir);
let removed = 0;
let saved = 0;
let cssTouched = 0;

for (const file of files) {
  if (!file.endsWith('.css')) continue;
  const full = path.join(assetsDir, file);
  const css = await readFile(full, 'utf8');
  const next = css.replace(/,url\([^)]+\.woff\)\s*format\(["']woff["']\)/g, '');
  if (next !== css) {
    await writeFile(full, next, 'utf8');
    cssTouched += 1;
  }
}

for (const file of files) {
  if (!file.endsWith('.woff')) continue;
  const full = path.join(assetsDir, file);
  const info = await stat(full);
  saved += info.size;
  await unlink(full);
  removed += 1;
}

console.log(`fonts cleaned: removed ${removed} legacy .woff files (${(saved / 1024 / 1024).toFixed(2)} MB) from ${cssTouched} css bundles`);
