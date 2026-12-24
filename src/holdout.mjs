// Opens the recent games and scores the frozen signals. Usage: node src/holdout.mjs [all|roster-2026]
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { DERIVED_DIR, TEAM_ID } from './config.mjs';
import { loadGames, roundsFor, RULES } from './analysis.mjs';
import { fisherUpper, holm, wilson } from './stats.mjs';

const tag = process.argv[2] ?? 'all';
const frozen = JSON.parse(fs.readFileSync(path.join(DERIVED_DIR, `frozen-${tag}.json`), 'utf8'));
const held = new Set(frozen.holdoutSeries);
const all = loadGames(), games = all.filter(g => held.has(g.seriesId));
const rounds = roundsFor(games, TEAM_ID).filter(r => r.eligible);
// Context only: do opponents in the same series show the same pattern?
const others = all.flatMap(g => roundsFor([g], g.teams.find(t => t.id !== TEAM_ID).id)).filter(r => r.eligible);
const pct = (x, n) => (n ? `${(100 * x / n).toFixed(0)}%` : 'n/a');

const rows = frozen.signals.map(s => {
  const is = r => (r.site === s.site) === (s.direction === 'more');
  const tally = source => {
    const pool = source.filter(r => r.map === s.map), hit = pool.filter(r => r.signals.has(s.signal));
    return { x: hit.filter(is).length, n: hit.length, K: pool.filter(is).length, N: pool.length };
  };
  const h = tally(rounds);
  return { ...s, holdout: h, opponents: tally(others), holdoutP: h.n ? fisherUpper(h.x, h.n, h.K, h.N) : 1 };
});
const adjusted = holm(rows.map(r => r.holdoutP));
rows.forEach((r, i) => {
  const h = r.holdout;
  r.holmP = adjusted[i];
  r.strong = h.n >= RULES.minRounds && r.holmP < 0.05 && h.x / h.n - h.K / h.N >= RULES.minLift;
});

console.log(`[${tag}] holdout: ${held.size} series, ${games.length} games, ${rounds.length} eligible attacking rounds; ${rows.length} frozen signals`);
for (const r of rows) {
  const h = r.holdout, o = r.opponents, [lo, hi] = wilson(h.x, h.n);
  console.log(`${r.strong ? 'STRONG' : 'weak  '} ${r.map} | ${r.signal} | ${r.direction} ${r.site}: ${h.x}/${h.n} (${pct(h.x, h.n)}, 95% CI ${pct(lo, 1)}-${pct(hi, 1)}) vs normal ${h.K}/${h.N} (${pct(h.K, h.N)}); p=${r.holdoutP.toFixed(3)}, Holm=${r.holmP.toFixed(3)} | opponents ${o.x}/${o.n} (${pct(o.x, o.n)}) vs their normal ${pct(o.K, o.N)}`);
}
console.log(`strong signals: ${rows.filter(r => r.strong).length}`);
fs.writeFileSync(path.join(DERIVED_DIR, `holdout-${tag}.json`), JSON.stringify(rows, null, 1));
