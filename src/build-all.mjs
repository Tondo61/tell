// From downloaded match files to page data, for both leagues. Usage: npm run build
import process from 'node:process';
import { spawn } from 'node:child_process';
import { PROJECT_DIR } from './config.mjs';

const SETS = ['gcna', 'vct'];

const run = (script, set) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [`src/${script}.mjs`], {
    cwd: PROJECT_DIR,
    env: { ...process.env, TELL_SET: set },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  let out = '';
  child.stdout.on('data', chunk => { out += chunk; });
  child.on('error', reject);
  child.on('close', code => {
    if (code) return reject(new Error(`${script} (${set}) failed`));
    console.log(`${script} ${set}: ${out.trim().split('\n').at(script === 'validate' ? -1 : 0)}`);
    resolve();
  });
});

for (const set of SETS) await run('extract', set); // already uses several cores
await Promise.all(SETS.flatMap(set => [run('validate', set), run('robustness', set)]));
await run('build-app', SETS[0]);
