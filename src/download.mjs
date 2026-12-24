// Downloads the series of the active set to DATA_DIR, outside the project. Skips files already there.
// Usage: node src/download.mjs          prints the size only
//        node src/download.mjs --yes    downloads
import process from 'node:process';
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_COMMIT as COMMIT, DATA_DIR, DATA_REPO as REPO } from './config.mjs';
import { readTable } from './io.mjs';
import { seriesIds } from './sets.mjs';

const ids = new Set(seriesIds());
const wanted = readTable('val/series.csv').filter(s => ids.has(s.series_id)).flatMap(s => [s.file, s.ability_supplement].filter(Boolean));
const tree = (await (await fetch(`https://api.github.com/repos/${REPO}/git/trees/${COMMIT}?recursive=1`)).json()).tree;
const size = new Map(tree.map(t => [t.path, t.size]));
const local = f => path.join(DATA_DIR, f);
const queue = wanted.filter(f => !fs.existsSync(local(f)) || fs.statSync(local(f)).size !== size.get(f));
console.log(`${wanted.length} files in the set; ${queue.length} to download, ${(queue.reduce((a, f) => a + size.get(f), 0) / 2 ** 20).toFixed(1)} MB`);

if (process.argv.includes('--yes')) {
  let bad = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let f; (f = queue.shift());) {
      const res = await fetch(`https://raw.githubusercontent.com/${REPO}/${COMMIT}/${f}`);
      const body = Buffer.from(await res.arrayBuffer());
      if (!res.ok || body.length !== size.get(f)) {
        bad++;
        console.log(`failed: ${f} (${res.status})`);
        continue;
      }
      fs.mkdirSync(path.dirname(local(f)), { recursive: true });
      fs.writeFileSync(local(f), body);
    }
  }));
  console.log(bad ? `${bad} files failed` : 'all sizes match');
  process.exitCode = bad ? 1 : 0;
}
