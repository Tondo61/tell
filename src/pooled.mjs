// Pooled over maps: does the zone letter of an early action equal the plant site?
// Expected hits come from shuffling sites inside each map, so map habits are removed.
// Usage: node src/pooled.mjs
import process from 'node:process';
import { TEAM_ID } from './config.mjs';
import { loadGames, splitByDate, roundsFor } from './analysis.mjs';
import { holm, rng, wilson } from './stats.mjs';

const KINDS = ['smoke', 'recon', 'flash', 'kill', 'any'];
const SITES = new Set(['A', 'B', 'C']);
const RUNS = 4000;

export function pooledMatch(rounds, kind, rand, runs = RUNS) {
  const byMap = new Map();
  for (const r of rounds) byMap.set(r.map, [...(byMap.get(r.map) ?? []), r]);
  const groups = [...byMap.values()].map(rs => ({ sites: rs.map(r => r.site), zones: rs.map(r => r.zones[kind]) }));
  const count = g => g.zones.reduce((a, z, i) => a + (SITES.has(z) && z === g.sites[i] ? 1 : 0), 0);
  const n = groups.reduce((a, g) => a + g.zones.filter(z => SITES.has(z)).length, 0);
  const x = groups.reduce((a, g) => a + count(g), 0);
  let atLeast = 0, total = 0;
  for (let k = 0; k < runs; k++) {
    let c = 0;
    for (const g of groups) {
      const s = [...g.sites];
      for (let i = s.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [s[i], s[j]] = [s[j], s[i]];
      }
      c += count({ sites: s, zones: g.zones });
    }
    total += c;
    if (c >= x) atLeast++;
  }
  return { kind, x, n, expected: total / runs, p: (atLeast + 1) / (runs + 1) };
}

if (process.argv[1]?.endsWith('pooled.mjs')) {
  const games = loadGames(), { discovery, holdout } = splitByDate(games);
  const opponents = gs => gs.flatMap(g => roundsFor([g], g.teams.find(t => t.id !== TEAM_ID).id));
  const sets = {
    'team, old games': roundsFor(discovery, TEAM_ID),
    'team, recent games': roundsFor(holdout, TEAM_ID),
    'all opponents': opponents(games)
  };
  for (const [name, all] of Object.entries(sets)) {
    const rounds = all.filter(r => r.eligible), rand = rng(7);
    const rows = KINDS.map(k => pooledMatch(rounds, k, rand)), adj = holm(rows.map(r => r.p));
    console.log(`${name}: ${rounds.length} eligible rounds`);
    rows.forEach((r, i) => {
      const [lo, hi] = wilson(r.x, r.n);
      console.log(`  first ${r.kind} in a site zone -> that site: ${r.x}/${r.n} (${(100 * r.x / r.n).toFixed(0)}%, 95% CI ${(100 * lo).toFixed(0)}-${(100 * hi).toFixed(0)}%) vs normal ${(100 * r.expected / r.n).toFixed(0)}%, Holm=${adj[i].toFixed(4)}`);
    });
  }
}
