// Phase 2 tests. See docs/phase2-protocol.md. Usage: TELL_SET=gcna node src/habits.mjs
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { DERIVED_DIR } from './config.mjs';
import { SET } from './sets.mjs';
import { loadGames } from './analysis.mjs';
import { benjaminiHochberg, binomUpper, rng, wilson } from './stats.mjs';

const PLACED = new Set(['trapwire', 'spycam', 'turret', 'alarmbot', 'nanoswarm', 'razorvine', 'shear', 'trademark', 'sonic-sensor', 'barrier-mesh']);
export const CELL = 500;
export const HABIT = { top: 3, minBefore: 10, share: 0.30, minOld: 15, minNew: 10, minNewGames: 2, maxQ: 0.05, minLift: 0.15 };
/** Name of the 5 m square that holds a position. dx and dy move the grid. */
export const cellAt = (p, dx = 0, dy = 0) => `${Math.floor((p.x + dx) / CELL)},${Math.floor((p.y + dy) / CELL)}`;
const groupBy = (rows, key) => rows.reduce((m, r) => {
  const k = key(r);
  m.has(k) ? m.get(k).push(r) : m.set(k, [r]);
  return m;
}, new Map());

/** One setup per player, ability and defending round. mode "first": first cast up to 15 s. "last": last cast before barriers drop.
 * Attackers place utility at any time, so for them the first cast of the round counts. */
export function setups(games, mode = 'first', side = 'defender') {
  const until = side === 'attacker' ? Infinity : mode === 'first' ? 15 : 0;
  return games.flatMap(g => g.rounds.filter(r => !r.rolledBack).flatMap(r => {
    const kept = new Map();
    let lineup;
    for (const c of r.casts) {
      if (c.team !== r[side] || !PLACED.has(c.ability) || !c.pos || c.t > until) continue;
      const k = `${c.player}|${c.ability}`;
      if (mode === 'first' && kept.has(k)) continue;
      lineup ??= Object.keys(g.agents).filter(id => g.agents[id].team === c.team);
      kept.set(k, {
        player: c.player,
        name: g.agents[c.player]?.name,
        team: g.teams.find(t => t.id === c.team)?.name,
        teamId: c.team,
        map: g.map,
        ability: c.ability,
        key: `${g.map}|${c.ability}`,
        cell: cellAt(c.pos),
        pos: { x: Math.floor(c.pos.x), y: Math.floor(c.pos.y) }, // whole centimetres
        lineup,
        game: g.gameId,
        series: g.seriesId,
        at: g.startedAt
      });
    }
    return [...kept.values()];
  }));
}

export function topCells(rows, n) {
  return new Set([...groupBy(rows, r => r.cell)].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(e => e[0]));
}

/** Test 1: per player, ability and game, hits in the personal and in the generic squares. */
export function compareWithGeneric(rows) {
  const out = [];
  for (const same of groupBy(rows, r => r.key).values()) for (const mine of groupBy(same, r => r.player).values()) for (const now of groupBy(mine, r => r.game).values()) {
    const before = mine.filter(r => r.at < now[0].at), others = same.filter(r => r.player !== now[0].player && r.at < now[0].at);
    if (before.length < HABIT.minBefore || others.length < HABIT.minBefore) continue;
    const own = topCells(before, HABIT.top), generic = topCells(others, HABIT.top);
    out.push({
      series: now[0].series,
      ability: now[0].ability,
      n: now.length,
      own: now.filter(r => own.has(r.cell)).length,
      generic: now.filter(r => generic.has(r.cell)).length
    });
  }
  return out;
}

export function summarise(rows, runs = 2000) {
  const total = rs => rs.reduce((a, r) => ({ n: a.n + r.n, own: a.own + r.own, generic: a.generic + r.generic }), {
    n: 0,
    own: 0,
    generic: 0
  });
  const t = total(rows), per = [...groupBy(rows, r => r.series).values()].map(total), rand = rng(11), own = [], diff = [];
  for (let b = 0; b < runs; b++) {
    const s = total(per.map(() => per[Math.floor(rand() * per.length)]));
    own.push(s.own / s.n);
    diff.push((s.own - s.generic) / s.n);
  }
  const ci = a => {
    a.sort((x, y) => x - y);
    return [a[Math.floor(runs * 0.025)], a[Math.floor(runs * 0.975)]];
  };
  return { ...t, series: per.length, ownCi: ci(own), diff: (t.own - t.generic) / t.n, diffCi: ci(diff) };
}

/** Test 2: the habit comes from the first 70% of a player's games and is scored on the rest. */
export function testHabits(rows) {
  const out = [];
  for (const same of groupBy(rows, r => r.key).values()) for (const mine of groupBy(same, r => r.player).values()) {
    const games = [...groupBy(mine, r => r.game).values()].sort((a, b) => a[0].at.localeCompare(b[0].at));
    const cut = Math.round(games.length * 0.7), old = games.slice(0, cut).flat(), recent = games.slice(cut).flat();
    if (old.length < HABIT.minOld || recent.length < HABIT.minNew || games.length - cut < HABIT.minNewGames) continue;
    const [spot] = topCells(old, 1), ox = old.filter(r => r.cell === spot).length;
    const others = same.filter(r => r.player !== mine[0].player);
    if (ox / old.length < HABIT.share || others.length < HABIT.minNew) continue;
    const x = recent.filter(r => r.cell === spot).length, rx = others.filter(r => r.cell === spot).length;
    const normal = (rx + 1) / (others.length + 2); // never exactly zero
    const last = recent.at(-1);
    out.push({
      player: last.player,
      name: last.name,
      team: last.team,
      teamId: last.teamId,
      map: last.map,
      ability: last.ability,
      spot,
      oldX: ox,
      oldN: old.length,
      x,
      n: recent.length,
      games: games.length - cut,
      normal,
      othersX: rx,
      othersN: others.length,
      lift: x / recent.length - normal,
      p: binomUpper(x, recent.length, normal)
    });
  }
  const q = benjaminiHochberg(out.map(r => r.p));
  return out.map((r, i) => ({ ...r, q: q[i], confirmed: q[i] <= HABIT.maxQ && r.lift >= HABIT.minLift }));
}

if (process.argv[1]?.endsWith('habits.mjs')) {
  const pct = v => `${(100 * v).toFixed(0)}%`, pts = v => (100 * v).toFixed(1);
  const show = (name, rs) => {
    const s = summarise(rs);
    console.log(`${name}: personal ${s.own}/${s.n} (${pct(s.own / s.n)}, 95% CI ${pct(s.ownCi[0])}-${pct(s.ownCi[1])}), generic ${s.generic}/${s.n} (${pct(s.generic / s.n)}), difference ${pts(s.diff)} points (${pts(s.diffCi[0])} to ${pts(s.diffCi[1])}), ${s.series} series`);
    return s;
  };
  const games = loadGames(), rows = setups(games), pairs = compareWithGeneric(rows);
  console.log(`${new Set(games.map(g => g.seriesId)).size} valid series, ${games.length} games, ${rows.length} setups, ${new Set(rows.map(r => r.player)).size} players`);
  const main = show('TEST 1', pairs);
  for (const [a, rs] of [...groupBy(pairs, r => r.ability)].sort()) show(`  ${a}`, rs);
  show('SENSITIVITY, last cast before barriers drop', compareWithGeneric(setups(games, 'last')));
  const habits = testHabits(rows), ok = habits.filter(h => h.confirmed).sort((a, b) => b.lift - a.lift);
  console.log(`TEST 2: ${ok.length} of ${habits.length} habits confirmed, for ${new Set(ok.map(h => h.name)).size} players`);
  const x = habits.reduce((a, h) => a + h.x, 0), n = habits.reduce((a, h) => a + h.n, 0), ox = habits.reduce((a, h) => a + h.oldX, 0),
    on = habits.reduce((a, h) => a + h.oldN, 0);
  if (n) console.log(`all tested habits: ${pct(ox / on)} of old rounds, ${x}/${n} (${pct(x / n)}) of later rounds, others ${pct(habits.reduce((a, h) => a + h.n * h.normal, 0) / n)}`);
  for (const h of ok.slice(0, 15)) {
    const [lo, hi] = wilson(h.x, h.n);
    console.log(`  ${h.name} (${h.team}) ${h.map} ${h.ability} [${h.spot}]: old ${h.oldX}/${h.oldN}, later ${h.x}/${h.n} (${pct(h.x / h.n)}, CI ${pct(lo)}-${pct(hi)}) in ${h.games} games, others ${pct(h.normal)}, q=${h.q.toExponential(1)}`);
  }
  const pass1 = main.diff >= 0.05 && main.diffCi[0] > 0, pass2 = ok.length >= 10 && ok.length >= habits.length / 3;
  console.log(`DECISION: test 1 ${pass1 ? 'pass' : 'fail'}, test 2 ${pass2 ? 'pass' : 'fail'} -> ${pass1 && pass2 ? 'GO' : 'NO-GO'}`);
  fs.writeFileSync(path.join(DERIVED_DIR, `habits-${SET}.json`), JSON.stringify(habits, null, 1));
}
