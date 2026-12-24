// Phase 2b. See docs/phase2b-protocol.md. Usage: TELL_SET=gcna node src/attribution.mjs
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { DERIVED_DIR } from './config.mjs';
import { SET } from './sets.mjs';
import { loadGames } from './analysis.mjs';
import { HABIT, setups, testHabits, topCells } from './habits.mjs';
import { benjaminiHochberg, holm, rng, wilson } from './stats.mjs';

const groupBy = (rows, key) => rows.reduce((m, r) => {
  const k = key(r);
  m.has(k) ? m.get(k).push(r) : m.set(k, [r]);
  return m;
}, new Map());
const KINDS = ['same player, same team', 'same player, other team', 'same team, other player', 'other player, other team'];
const MAX_SHARED = 2; // more of the same five players than this, and the whole lineup moved together

/** Null when a player changed teams together with most of the lineup: that cannot tell player from team. */
export function kindOf(a, b) {
  if (a.player !== b.player) return KINDS[a.teamId === b.teamId ? 2 : 3];
  if (a.teamId === b.teamId) return KINDS[0];
  return a.lineup.filter(id => b.lineup.includes(id)).length > MAX_SHARED ? null : KINDS[1];
}

/**
 * One record per pair of player-games from different series: chance that two setups share a square,
 * or lie within `radius` centimetres when it is given.
 */
export function gamePairs(rows, radius) {
  const out = [];
  for (const [key, same] of groupBy(rows, r => r.key)) {
    const units = [...groupBy(same, r => `${r.player}|${r.game}`).values()].map(rs => ({
      ...rs[0],
      n: rs.length,
      at: rs.map(r => r.pos),
      cells: new Map([...groupBy(rs, r => r.cell)].map(([c, x]) => [c, x.length]))
    }));
    for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
      const a = units[i], b = units[j];
      const kind = a.series === b.series ? null : kindOf(a, b);
      if (!kind) continue;
      let hit = 0;
      if (radius) {
        for (const p of a.at) for (const o of b.at) if (Math.hypot(p.x - o.x, p.y - o.y) <= radius) hit++;
      } else for (const [c, x] of a.cells) hit += x * (b.cells.get(c) ?? 0);
      out.push({ key, kind, rate: hit / (a.n * b.n), who: a.player, s1: a.series, s2: b.series });
    }
  }
  return out;
}

/** Mean match rate of one kind and of the baseline, over the same maps and abilities with the same weights. */
export function versusBaseline(pairs, kind, weight = () => 1) {
  const sums = new Map();
  for (const p of pairs) {
    const slot = p.kind === kind ? 0 : p.kind === KINDS[3] ? 2 : -1;
    if (slot < 0) continue;
    const w = weight(p.s1) * weight(p.s2);
    if (!w) continue;
    if (!sums.has(p.key)) sums.set(p.key, [0, 0, 0, 0]);
    const s = sums.get(p.key);
    s[slot] += w * p.rate;
    s[slot + 1] += w;
  }
  let W = 0, mine = 0, base = 0;
  for (const [x, w, bx, bw] of sums.values()) if (w && bw) {
    W += w;
    mine += x;
    base += w * bx / bw;
  }
  return { mine: mine / W, base: base / W, diff: (mine - base) / W };
}

/**
 * Randomisation test with the game as the unit. The player's own games are in the pool, so with few
 * games to compare against the p-value cannot become small: it is never below 1 / C(all games, k).
 */
export function perGameP(ownGames, otherGames, rand, runs = 100000) {
  const pool = [...ownGames, ...otherGames], k = ownGames.length;
  const rate = ownGames.reduce((a, g) => a + g.x, 0) / ownGames.reduce((a, g) => a + g.n, 0);
  let hits = 0;
  for (let r = 0; r < runs; r++) {
    let x = 0, n = 0;
    const used = new Set();
    while (used.size < k) {
      const i = Math.floor(rand() * pool.length);
      if (used.has(i)) continue;
      used.add(i);
      x += pool[i].x;
      n += pool[i].n;
    }
    if (x / n >= rate - 1e-12) hits++;
  }
  return (hits + 1) / (runs + 1);
}

/** Correlation of rounds within a game, pooled over habits (one-way ANOVA estimator). `sets`: per habit, games of {x, n}. */
export function withinGameCorrelation(sets) {
  let ssb = 0, ssw = 0, dfb = 0, dfw = 0, n0 = 0;
  for (const games of sets) {
    const N = games.reduce((a, g) => a + g.n, 0), p = games.reduce((a, g) => a + g.x, 0) / N;
    if (games.length < 2) continue;
    for (const g of games) {
      ssb += g.n * (g.x / g.n - p) ** 2;
      ssw += g.x * (1 - g.x / g.n);
    }
    dfb += games.length - 1;
    dfw += N - games.length;
    n0 += N - games.reduce((a, g) => a + g.n * g.n, 0) / N;
  }
  const msb = ssb / dfb, msw = ssw / dfw, m = n0 / dfb;
  return Math.max(0, (msb - msw) / (msb + (m - 1) * msw));
}

export function clusterInterval(games, icc) {
  const n = games.reduce((a, g) => a + g.n, 0), x = games.reduce((a, g) => a + g.x, 0);
  const size = games.reduce((a, g) => a + g.n * g.n, 0) / n; // average game size seen by a round
  const eff = n / (1 + (size - 1) * icc);
  return wilson(x / n * eff, eff);
}

/** Whose habit is it? Match rate for each kind of pair against unrelated players, with a series bootstrap. */
export function bySource(rows, rand, runs = 500, radius = undefined) {
  const pairs = gamePairs(rows, radius), series = [...new Set(rows.map(r => r.series))];
  const draws = Array.from({ length: runs }, () => {
    const w = new Map();
    for (let i = 0; i < series.length; i++) {
      const s = series[Math.floor(rand() * series.length)];
      w.set(s, (w.get(s) ?? 0) + 1);
    }
    return s => w.get(s) ?? 0;
  });
  const range = list => {
    const d = list.filter(Number.isFinite).sort((x, y) => x - y);
    return { lo: d[Math.floor(d.length * 0.025)], hi: d[Math.floor(d.length * 0.975)] };
  };
  const found = KINDS.slice(0, 3).map(kind => {
    const sub = pairs.filter(p => p.kind === kind), keys = new Set(sub.map(p => p.key));
    if (!sub.length) return { kind, pairs: 0 };
    const pool = pairs.filter(p => keys.has(p.key) && (p.kind === kind || p.kind === KINDS[3]));
    const drawn = draws.map(w => versusBaseline(pool, kind, w).diff);
    return {
      kind, ...versusBaseline(pool, kind), ...range(drawn), drawn, pairs: sub.length, keys: keys.size,
      series: new Set(sub.flatMap(p => [p.s1, p.s2])).size, players: new Set(sub.map(p => p.who)).size
    };
  });
  const [, moved, mates] = found;
  if (moved.pairs && mates.pairs) moved.overMates = { diff: moved.diff - mates.diff, ...range(moved.drawn.map((d, i) => d - mates.drawn[i])) };
  return found.map(({ drawn, ...f }) => f);
}

/** The same setups scored with the top three squares of the player, of teammates and of everyone else. */
export function topThree(rows, rand, runs = 2000) {
  const zero = () => ({ n: 0, player: 0, team: 0, agent: 0 }), add = (t, s) => { for (const k in t) t[k] += s[k]; };
  const view = zero(), series = new Set(), players = new Set(), bySeries = new Map();
  for (const same of groupBy(rows, r => r.key).values()) for (const now of groupBy(same, r => `${r.player}|${r.game}`).values()) {
    const me = now[0], before = same.filter(r => r.at < me.at && r.series !== me.series);
    const own = before.filter(r => r.player === me.player), mates = before.filter(r => r.player !== me.player && r.teamId === me.teamId),
      rest = before.filter(r => r.player !== me.player && r.teamId !== me.teamId);
    if ([own, mates, rest].some(g => g.length < HABIT.minBefore)) continue;
    const hit = g => {
      const t = topCells(g, HABIT.top);
      return now.filter(r => t.has(r.cell)).length;
    };
    const s = { n: now.length, player: hit(own), team: hit(mates), agent: hit(rest) };
    add(view, s);
    series.add(me.series);
    players.add(me.player);
    if (!bySeries.has(me.series)) bySeries.set(me.series, zero());
    add(bySeries.get(me.series), s);
  }
  if (!view.n) return null;
  const list = [...bySeries.values()], pt = [], ta = [];
  for (let b = 0; b < runs; b++) {
    const t = zero();
    for (let i = 0; i < list.length; i++) add(t, list[Math.floor(rand() * list.length)]);
    pt.push((t.player - t.team) / t.n);
    ta.push((t.team - t.agent) / t.n);
  }
  const ci = x => {
    x.sort((p, q) => p - q);
    return [x[Math.floor(runs * 0.025)], x[Math.ceil(runs * 0.975) - 1]];
  };
  return { ...view, series: series.size, players: players.size, playerMinusTeam: ci(pt), teamMinusOthers: ci(ta) };
}

/** Phase 2b: every tested habit again, with the game as the unit, corrected for the number of habits tested. */
export function perGameHabits(rows, rand, runs) {
  const habits = testHabits(rows);
  for (const h of habits) {
    const same = rows.filter(r => r.map === h.map && r.ability === h.ability);
    const games = rs => [...groupBy(rs, r => `${r.player}|${r.game}`).values()].map(g => ({
      x: g.filter(r => r.cell === h.spot).length,
      n: g.length,
      at: g[0].at
    }));
    const mine = games(same.filter(r => r.player === h.player)).sort((x, y) => x.at.localeCompare(y.at));
    const others = games(same.filter(r => r.player !== h.player)), mates = same.filter(r => r.player !== h.player && r.teamId === h.teamId);
    Object.assign(h, {
      oldGames: mine.slice(0, -h.games), newGames: mine.slice(-h.games), otherGames: others.length,
      gameP: perGameP(mine.slice(-h.games), others, rand, runs),
      otherPlayers: new Set(same.filter(r => r.player !== h.player).map(r => r.player)).size,
      mates: { x: mates.filter(r => r.cell === h.spot).length, n: mates.length, games: new Set(mates.map(r => r.game)).size },
    });
  }
  // Later games alone are few, so take the largest of three estimates (widest margins).
  const favourites = [...groupBy(rows, r => `${r.player}|${r.key}`).values()].map(rs => {
    const [spot] = topCells(rs, 1);
    return [...groupBy(rs, r => r.game).values()].map(g => ({ x: g.filter(r => r.cell === spot).length, n: g.length }));
  }).filter(g => g.length >= 3);
  const iccs = [habits.map(h => h.newGames), habits.map(h => h.oldGames), favourites].map(withinGameCorrelation),
    icc = Math.max(...iccs.filter(Number.isFinite));
  const q = benjaminiHochberg(habits.map(h => h.gameP)), hp = holm(habits.map(h => h.gameP));
  habits.forEach((h, i) => {
    h.gameQ = q[i];
    h.holm = hp[i];
    h.survives = q[i] <= HABIT.maxQ && h.lift >= HABIT.minLift;
    h.ci = clusterInterval(h.newGames, icc);
  });
  return { habits, icc, iccs };
}

if (process.argv[1]?.endsWith('attribution.mjs')) {
  const pct = v => `${(100 * v).toFixed(0)}%`, pts = v => (100 * v).toFixed(1), span = ([lo, hi]) => `${pts(lo)} to ${pts(hi)}`;
  const rows = setups(loadGames()), rand = rng(23);
  const source = bySource(rows, rand), top = topThree(rows, rand), { habits, icc, iccs } = perGameHabits(rows, rand);
  console.log('SAME SQUARE IN TWO DIFFERENT SERIES');
  for (const s of source) console.log(s.pairs ? `  ${s.kind}: ${pct(s.mine)} vs baseline ${pct(s.base)}, +${pts(s.diff)} points (${pts(s.lo)} to ${pts(s.hi)}); ${s.pairs} game pairs, ${s.keys} map-abilities, ${s.series} series, ${s.players} players` : `  ${s.kind}: no such pairs`);
  if (top) {
    console.log(`TOP 3 SQUARES, SAME ${top.n} SETUPS (${top.series} series, ${top.players} players): player ${pct(top.player / top.n)}, teammates on that agent ${pct(top.team / top.n)}, others on that agent ${pct(top.agent / top.n)}`);
    console.log(`  player minus team ${pts((top.player - top.team) / top.n)} (${span(top.playerMinusTeam)}); team minus others ${pts((top.team - top.agent) / top.n)} (${span(top.teamMinusOthers)})`);
  }
  const before = habits.filter(h => h.confirmed), after = habits.filter(h => h.survives);
  console.log(`PER GAME: ${after.length} of ${habits.length} habits survive (${new Set(after.map(h => h.player)).size} players); before, per round: ${before.length} (${new Set(before.map(h => h.player)).size} players). Holm < 0.05 as well: ${after.filter(h => h.holm < 0.05).length}. Correlation within a game: later ${iccs[0].toFixed(2)}, old ${iccs[1].toFixed(2)}, all players ${iccs[2].toFixed(2)}; used ${icc.toFixed(2)}`);
  for (const h of habits.filter(x => x.confirmed || x.survives).sort((x, y) => x.name.localeCompare(y.name) || y.lift - x.lift)) {
    console.log(`${h.survives ? 'KEEP' : 'DROP'} ${h.name} (${h.team}) ${h.map} ${h.ability}: later ${h.x}/${h.n} rounds, ${h.games} games [${h.newGames.map(g => `${g.x}/${g.n}`).join(' ')}] ${pct(h.x / h.n)} CI ${pct(h.ci[0])}-${pct(h.ci[1])}; old ${h.oldX}/${h.oldN}, ${h.oldGames.length} games; others ${h.othersX}/${h.othersN} (${pct(h.othersX / h.othersN)}, ${h.otherGames} player-games, ${h.otherPlayers} players); teammates ${h.mates.x}/${h.mates.n} in ${h.mates.games} games; q=${h.gameQ.toFixed(4)} holm=${h.holm.toFixed(4)}`);
  }
  fs.writeFileSync(path.join(DERIVED_DIR, `attribution-${SET}.json`), JSON.stringify({ source, top, icc, habits }, null, 1));
}
