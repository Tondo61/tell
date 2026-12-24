// From nothing to the page in one command. Usage: npm run judge
// Gets what is missing from the official data repository, after asking, then builds and starts the page.
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline/promises';
import { DATA_COMMIT, DATA_DIR, DATA_REPO, DERIVED_DIR, PROJECT_DIR } from './config.mjs';
import { readTable } from './io.mjs';

const TABLES = ['LICENSE.md', 'meta/games.csv', 'val/series.csv'];
const local = f => path.join(DATA_DIR, f), missing = list => list.filter(f => !fs.existsSync(local(f)));

async function ask(question) {
  if (process.argv.includes('--yes')) return true;
  const line = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await line.question(`${question} [y/N] `);
  line.close();
  return /^y(es)?$/i.test(answer.trim());
}

function run(script, set, ...args) {
  const { status } = spawnSync(process.execPath, [path.join('src', script), ...args], {
    cwd: PROJECT_DIR,
    stdio: 'inherit',
    env: { ...process.env, ...(set && { TELL_SET: set }) }
  });
  if (status) process.exit(status);
}

if (!fs.existsSync(path.join(DERIVED_DIR, 'app.json'))) {
  console.log(`Hackathon data folder: ${DATA_DIR}\n(set STL_DATA_DIR to use another one)`);
  const tables = missing(TABLES);
  if (tables.length) {
    if (!await ask(`Get the tables Tell needs from github.com/${DATA_REPO} (under 10 MB)? Its data license applies.`)) process.exit(0);
    for (const f of tables) {
      const res = await fetch(`https://raw.githubusercontent.com/${DATA_REPO}/${DATA_COMMIT}/${f}`);
      if (!res.ok) throw new Error(`${f}: GitHub answered ${res.status}`);
      fs.mkdirSync(path.dirname(local(f)), { recursive: true });
      fs.writeFileSync(local(f), Buffer.from(await res.arrayBuffer()));
    }
  }
  const wanted = readTable('val/series.csv').filter(s => /^(Game Changers NA|VCT Americas)/.test(s.event)).flatMap(s => [s.file, s.ability_supplement].filter(Boolean));
  if (missing(wanted).length) {
    if (!await ask(`Download ${missing(wanted).length} match files (about 350 MB for all ${wanted.length})?`)) process.exit(0);
    for (const set of ['gcna', 'vct']) run('download.mjs', set, '--yes');
  }
  console.log('Building the page data. This takes a few minutes.');
  run('build-all.mjs');
}
console.log('Opening the page server. Press Ctrl+C to stop it.');
run('serve.mjs');
