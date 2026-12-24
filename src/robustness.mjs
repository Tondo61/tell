// Phase 4. See docs/phase4-protocol.md. Usage: TELL_SET=gcna node src/robustness.mjs
// Repeats the habit tests with moved grids and with distances. A habit must pass all six ways.
import process from 'node:process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { DERIVED_DIR } from './config.mjs';
import { SET } from './sets.mjs';
import { loadGames } from './analysis.mjs';
import { bySource, clusterInterval, perGameP, withinGameCorrelation } from './attribution.mjs';
import { CELL, cellAt, compareWithGeneric, HABIT, setups, summarise, testHabits } from './habits.mjs';
import { benjaminiHochberg, rng } from './stats.mjs';

const HALF = CELL / 2;
export const WAYS = [
  { id: 'square', label: 'Original square', dx: 0, dy: 0 },
  { id: 'grid-x', label: 'Grid moved 2.5 m along x', dx: HALF, dy: 0 },
  { id: 'grid-y', label: 'Grid moved 2.5 m along y', dx: 0, dy: HALF },
  { id: 'grid-xy', label: 'Grid moved 2.5 m along both', dx: HALF, dy: HALF },
  { id: 'near-5', label: 'Within 5 m', radius: 500 },
  { id: 'near-7.5', label: 'Within 7.5 m', radius: 750 },
];

const groupBy = (rows, key) => Map.groupBy(rows, key);
const sum = (list, k) => list.reduce((a, g) => a + g[k], 0);

/** Average position of the early setups inside the original square. */
export function centerOf(habit, mine) {
  const early = mine.filter(r => !habit.laterGames.has(r.game) && r.cell === habit.spot);
  return {
    x: Math.round(early.reduce((a, r) => a + r.pos.x, 0) / early.length),
    y: Math.round(early.reduce((a, r) => a + r.pos.y, 0) / early.length)
  };
}

/** Whether a position counts as the habit's spot, for one way of measuring. */
export function isNear(way, center) {
  if (way.radius) return p => Math.hypot(p.x - center.x, p.y - center.y) <= way.radius;
  const spot = cellAt(center, way.dx, way.dy);
  return p => cellAt(p, way.dx, way.dy) === spot;
}

/** The candidates of phases 2b and 3, with their center. Nothing new can enter here. */
export function candidates(rows) {
  return testHabits(rows).map(h => {
    const same = rows.filter(r => r.map === h.map && r.ability === h.ability), mine = same.filter(r => r.player === h.player);
    const games = [...groupBy(mine, r => r.game).values()].sort((a, b) => a[0].at.localeCompare(b[0].at));
    const habit = { ...h, laterGames: new Set(games.slice(-h.games).map(g => g[0].game)) };
    return { ...habit, center: centerOf(habit, mine), mine, others: same.filter(r => r.player !== h.player) };
  });
}

/** One way of measuring, for every candidate: the full per-game test and the correction for all of them. */
export function scoreWay(list, way, runs) {
  const rand = rng(23);
  const scored = list.map(h => {
    // The center lies in the original square, unless rounding puts it on an edge. That way keeps the stored square.
    const near = way.id === 'square' ? p => cellAt(p) === h.spot : isNear(way, h.center);
    const games = rows => [...groupBy(rows, r => `${r.player}|${r.game}`).values()].map(g => ({
      x: g.filter(r => near(r.pos)).length,
      n: g.length
    }));
    const later = games(h.mine.filter(r => h.laterGames.has(r.game))), early = games(h.mine.filter(r => !h.laterGames.has(r.game))),
      others = games(h.others);
    const x = sum(later, 'x'), n = sum(later, 'n'), ox = sum(others, 'x'), on = sum(others, 'n');
    return {
      x,
      n,
      others: { x: ox, n: on },
      early: { x: sum(early, 'x'), n: sum(early, 'n') },
      lift: x / n - (ox + 1) / (on + 2),
      p: perGameP(later, others, rand, runs),
      games: { later, early }
    };
  });
  const q = benjaminiHochberg(scored.map(s => s.p));
  const icc = Math.max(0, ...[scored.map(s => s.games.later), scored.map(s => s.games.early)].map(withinGameCorrelation).filter(Number.isFinite));
  return {
    icc,
    habits: scored.map(({ games, ...s }, i) => ({
      ...s,
      q: q[i],
      ci: clusterInterval(games.later, icc),
      pass: q[i] <= HABIT.maxQ && s.lift >= HABIT.minLift
    }))
  };
}

const regrid = (rows, way) => (way.radius ? rows : rows.map(r => ({ ...r, cell: cellAt(r.pos, way.dx, way.dy) })));

export function measure(rows, way) {
  const moved = regrid(rows, way);
  return {
    ...way, ...scoreWay(candidates(rows), way),
    source: bySource(moved, rng(23), 500, way.radius),
    usual: way.radius ? null : summarise(compareWithGeneric(moved))
  };
}

if (!isMainThread) {
  if (workerData?.robustness) {
    const rows = setups(loadGames());
    parentPort.on('message', i => parentPort.postMessage([i, measure(rows, WAYS[i])]));
  }
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const queue = WAYS.map((_, i) => i), ways = [], size = Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 2) - 1));
  await Promise.all(Array.from({ length: size }, () => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { robustness: true } });
    const next = () => (queue.length ? w.postMessage(queue.shift()) : w.terminate().then(resolve));
    w.on('message', ([i, result]) => {
      ways[i] = result;
      next();
    });
    w.on('error', reject);
    next();
  })));
  const habits = candidates(setups(loadGames())).map(({ mine, others, laterGames, oldGames, ...h }, i) => ({
    ...h, otherPlayers: new Set(others.map(r => r.player)).size, earlyGames: new Set(mine.map(r => r.game)).size - laterGames.size,
    passes: ways.map(w => w.habits[i].pass), confirmed: ways.every(w => w.habits[i].pass),
  }));
  const pts = v => (100 * v).toFixed(1), pct = v => `${Math.round(100 * v)}%`;
  console.log(`${SET}: ${habits.filter(h => h.confirmed).length} of ${habits.length} habits pass all ${WAYS.length} ways`);
  for (const w of ways) {
    console.log(`${w.label}: ${w.habits.filter(h => h.pass).length} pass${w.usual ? `; usual squares ${pct(w.usual.own / w.usual.n)} against ${pct(w.usual.generic / w.usual.n)}, +${pts(w.usual.diff)} (${w.usual.diffCi.map(pts).join(' to ')})` : ''}`);
    for (const s of w.source) console.log(`   ${s.kind}: ${s.pairs ? `${pct(s.mine)} against ${pct(s.base)}, +${pts(s.diff)} (${pts(s.lo)} to ${pts(s.hi)}), ${s.players} players${s.overMates ? `; minus teammates +${pts(s.overMates.diff)} (${pts(s.overMates.lo)} to ${pts(s.overMates.hi)})` : ''}` : 'no such pairs'}`);
  }
  habits.forEach((h, i) => console.log(`${h.confirmed ? 'KEEP' : h.passes[0] ? 'DROP' : 'weak'} ${h.name} ${h.map} ${h.ability}: ${ways.map(w => {
    const s = w.habits[i];
    return `${s.x}/${s.n} v ${pct(s.others.x / s.others.n)} q${s.q.toFixed(3)}${s.pass ? '' : '*'}`;
  }).join(' | ')}`));
  fs.writeFileSync(path.join(DERIVED_DIR, `robustness-${SET}.json`), JSON.stringify({ ways, habits }, null, 1));
}
