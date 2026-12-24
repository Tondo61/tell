import fs from 'node:fs';
import path from 'node:path';
import { EXCLUDED_SERIES } from './config.mjs';
import { SET_DIR } from './sets.mjs';
import { loadCallouts } from './zones.mjs';
import { attackRounds } from './features.mjs';
import { benjaminiHochberg, fisherTwoSided } from './stats.mjs';

export const RULES = { minRounds: 10, maxQ: 0.10, minLift: 0.15, holdoutShare: 0.30 };

export function loadGames(dir = SET_DIR) {
  return fs.readdirSync(dir).flatMap(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).games)
    .filter(g => g.sessionValid && g.finished && !EXCLUDED_SERIES.has(g.seriesId))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

/** Splits whole series by start date. No series is ever on both sides. */
export function splitByDate(games, share = RULES.holdoutShare) {
  const order = [...new Set(games.map(g => g.seriesId))];
  const old = new Set(order.slice(0, Math.round(order.length * (1 - share))));
  return { discovery: games.filter(g => old.has(g.seriesId)), holdout: games.filter(g => !old.has(g.seriesId)) };
}

export const roundsFor = (games, team, callouts = loadCallouts()) => games.flatMap(g => attackRounds(g, team, callouts.get(g.map)));

/** One hypothesis per map, signal and site. On two-site maps one site is enough (the test is two-sided). */
export function buildHypotheses(rounds) {
  const hyps = [];
  for (const map of [...new Set(rounds.map(r => r.map))].sort()) {
    const pool = rounds.filter(r => r.map === map && r.eligible);
    const sites = [...new Set(pool.map(r => r.site))].sort();
    const targets = sites.length === 2 ? sites.slice(0, 1) : sites;
    for (const signal of new Set(pool.flatMap(r => [...r.signals]))) {
      const idx = pool.flatMap((r, i) => (r.signals.has(signal) ? [i] : []));
      if (idx.length < RULES.minRounds || idx.length === pool.length) continue;
      for (const site of targets) hyps.push({ map, signal, site, sites, idx, pool });
    }
  }
  return hyps;
}

/** `labels(pool)` returns the site per round, so the permutation null reuses this exact path. */
export function scoreHypotheses(hyps, labels = pool => pool.map(r => r.site), cache = new Map()) {
  const perPool = new Map();
  const rows = hyps.map((h, i) => {
    if (!perPool.has(h.pool)) perPool.set(h.pool, labels(h.pool));
    const lab = perPool.get(h.pool), N = lab.length, n = h.idx.length;
    let K = 0, x = 0;
    for (const s of lab) if (s === h.site) K++;
    for (const j of h.idx) if (lab[j] === h.site) x++;
    const key = `${i}|${x}|${K}`;
    if (!cache.has(key)) cache.set(key, fisherTwoSided(x, n, K, N));
    return { x, n, K, N, p: cache.get(key) };
  });
  const q = benjaminiHochberg(rows.map(r => r.p));
  return rows.map((r, i) => ({ ...r, q: q[i], lift: r.x / r.n - r.K / r.N }));
}

export const passes = r => r.q <= RULES.maxQ && Math.abs(r.lift) >= RULES.minLift;

/** Points a two-site result at the site it favors, so it always reads "attacks S more". */
export function orient(h, r) {
  const base = { map: h.map, signal: h.signal };
  if (r.lift >= 0 || h.sites.length !== 2) return { ...base, site: h.site, direction: r.lift >= 0 ? 'more' : 'less', ...r };
  return { ...base, site: h.sites.find(s => s !== h.site), direction: 'more', ...r, x: r.n - r.x, K: r.N - r.K, lift: -r.lift };
}
