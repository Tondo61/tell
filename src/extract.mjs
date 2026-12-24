// Usage: node src/extract.mjs [seriesId ...]   (default: every series of the set, see sets.mjs)
// Parses series in parallel workers and writes derived/{set}/{id}.json (git-ignored).
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { PROJECT_DIR, DATA_DIR, EXCLUDED_SERIES } from './config.mjs';
import { readJsonlZst } from './io.mjs';
import { parseSeries } from './parse-series.mjs';
import { SET_DIR, seriesIds } from './sets.mjs';

const outDir = SET_DIR;

export async function extractOne(id) {
  const supplement = path.join(DATA_DIR, 'val-ability-supplements', `${id}.jsonl.zst`);
  const casts = new Map();
  if (fs.existsSync(supplement)) for await (const c of readJsonlZst(supplement)) if (c.in_grid) casts.set(c.grid_event_id, c);
  const parsed = await parseSeries(readJsonlZst(path.join(DATA_DIR, 'val', `events_${id}_grid.jsonl.zst`)), casts);
  fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify(parsed));
  return {
    id,
    sessions: parsed.sessions,
    counters: parsed.counters,
    games: parsed.games.length,
    rounds: parsed.games.reduce((a, g) => a + g.rounds.length, 0)
  };
}

if (!isMainThread) {
  parentPort.on('message', async id => parentPort.postMessage(await extractOne(id)));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(outDir, { recursive: true });
  let ids = process.argv.slice(2);
  if (!ids.length) ids = seriesIds();
  ids = ids.filter(i => !EXCLUDED_SERIES.has(i));
  // Reuse an extract unless the parser is newer than it.
  const parserTime = fs.statSync(path.join(PROJECT_DIR, 'src', 'parse-series.mjs')).mtimeMs;
  const isFresh = id => {
    const f = path.join(outDir, `${id}.json`);
    return fs.existsSync(f) && fs.statSync(f).mtimeMs > parserTime;
  };
  const todo = ids.filter(id => !isFresh(id));
  if (todo.length < ids.length) console.log(`${ids.length - todo.length} series already extracted`);
  const queue = [...todo], results = [], t0 = Date.now();
  const size = Math.min(queue.length, Math.max(1, Math.min(8, os.availableParallelism() - 4))); // leave cores free
  await Promise.all(Array.from({ length: size }, () => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url));
    const next = () => {
      const id = queue.shift();
      id ? w.postMessage(id) : w.terminate().then(resolve);
    };
    w.on('message', r => {
      results.push(r);
      next();
    });
    w.on('error', reject);
    next();
  })));
  const undo = {};
  for (const r of results) for (const [k, v] of Object.entries(r.counters.undoEvents)) undo[k] = (undo[k] ?? 0) + v;
  const sum = k => results.reduce((a, r) => a + r.counters[k], 0);
  console.log(`${results.length} series, ${results.reduce((a, r) => a + r.games, 0)} games, ${results.reduce((a, r) => a + r.rounds, 0)} rounds in ${((Date.now() - t0) / 1000).toFixed(1)}s (${size} workers)`);
  console.log({
    undo,
    restartedRounds: sum('restartedRounds'),
    rolledBackGames: sum('rolledBackGames'),
    droppedRounds: sum('droppedRounds'),
    castsJoined: sum('castsJoined'),
    castsUnjoined: sum('castsUnjoined'),
    twoSessions: results.filter(r => r.sessions > 1).map(r => r.id)
  });
}
