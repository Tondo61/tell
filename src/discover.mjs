// Searches the OLD games only and freezes what it finds. Usage: node src/discover.mjs [--roster 2026|2025b]
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { DERIVED_DIR, TEAM_ID } from './config.mjs';
import { loadGames, splitByDate, roundsFor, buildHypotheses, scoreHypotheses, passes, orient } from './analysis.mjs';
import { rng } from './stats.mjs';

const roster = process.argv.includes('--roster') ? process.argv[process.argv.indexOf('--roster') + 1] : null;
const tag = roster ? `roster-${roster}` : 'all';
const ROSTERS = { 2026: ['2026-01-01', '2026-12-31'], '2025b': ['2025-06-01', '2025-12-31'] }; // line-ups seen in meta/rosters.csv
const range = roster ? ROSTERS[roster] : ['', '9'];
const games = loadGames().filter(g => g.startedAt >= range[0] && g.startedAt <= range[1]);
const { discovery, holdout } = splitByDate(games);
const rounds = roundsFor(discovery, TEAM_ID);
const hyps = buildHypotheses(rounds);
const scored = scoreHypotheses(hyps);
const found = hyps.map((h, i) => ({ h, r: scored[i] })).filter(o => passes(o.r)).map(o => orient(o.h, o.r)).sort((a, b) => a.p - b.p);

// Null: shuffle sites within each game, run the same search, count what passes.
const RUNS = 1000, rand = rng(20261224), counts = [], cache = new Map(), groups = new Map();
for (const { pool } of hyps) {
  if (groups.has(pool)) continue;
  const byGame = new Map();
  pool.forEach((r, i) => byGame.set(r.gameId, [...(byGame.get(r.gameId) ?? []), i]));
  groups.set(pool, [...byGame.values()]);
}
const shuffled = pool => {
  const lab = pool.map(r => r.site);
  for (const ix of groups.get(pool)) for (let i = ix.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [lab[ix[i]], lab[ix[j]]] = [lab[ix[j]], lab[ix[i]]];
  }
  return lab;
};
for (let k = 0; k < RUNS; k++) counts.push(scoreHypotheses(hyps, shuffled, cache).filter(passes).length);

const span = gs => `${new Set(gs.map(g => g.seriesId)).size} series, ${gs.length} games, ${gs[0].startedAt.slice(0, 10)} to ${gs.at(-1).startedAt.slice(0, 10)}`;
console.log(`[${tag}] discovery: ${span(discovery)}\n[${tag}] holdout (not opened): ${span(holdout)}`);
console.log(`attacking rounds ${rounds.length}, planted ${rounds.filter(r => r.site).length}, eligible (plant >= 35 s) ${rounds.filter(r => r.eligible).length}`);
console.log(`tests run: ${hyps.length}; signals kept: ${found.length}; the same search on shuffled sites keeps ${(counts.reduce((a, b) => a + b, 0) / RUNS).toFixed(2)} on average; ${counts.filter(c => c >= found.length).length}/${RUNS} runs keep as many`);
for (const f of found) console.log(`${f.map} | ${f.signal} | ${f.direction} ${f.site}: ${f.x}/${f.n} (${(100 * f.x / f.n).toFixed(0)}%) vs normal ${f.K}/${f.N} (${(100 * f.K / f.N).toFixed(0)}%) p=${f.p.toExponential(1)} q=${f.q.toFixed(3)}`);
fs.writeFileSync(path.join(DERIVED_DIR, `frozen-${tag}.json`), JSON.stringify({
  frozenAt: new Date().toISOString(),
  tests: hyps.length,
  holdoutSeries: [...new Set(holdout.map(g => g.seriesId))],
  signals: found
}, null, 1));
