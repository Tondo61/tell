// EXPLORATORY, not part of the phase 1 protocol.
// Do a player's defensive setups repeat? Walk forward: before each game, take the player's three most used
// 5 m squares on that map and ability from EARLIER games only, then count how often the first cast of each
// round lands there. Reference: how often other players' first casts land in the same squares.
// Usage: node src/explore-setups.mjs
import process from 'node:process';
import { TEAM_ID } from './config.mjs';
import { loadGames } from './analysis.mjs';
import { rng } from './stats.mjs';

const PLACED = new Set(['trapwire', 'spycam', 'turret', 'alarmbot', 'nanoswarm', 'razorvine', 'shear', 'trademark', 'sonic-sensor', 'barrier-mesh']);
const CELL = 500, TOP = 3, MIN_OLD_ROUNDS = 10;
const cell = p => `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`;
const pct = (x, n) => `${(100 * x / n).toFixed(0)}%`;

/** First cast of each placed ability per player and defending round, from the buy phase to 15 s. */
export function setups(games) {
  return games.flatMap(g => g.rounds.filter(r => !r.rolledBack).flatMap(r => {
    const seen = new Set(), out = [];
    for (const c of r.casts) {
      const k = `${c.player}|${c.ability}`;
      if (c.team !== r.defender || !PLACED.has(c.ability) || !c.pos || c.t > 15 || seen.has(k)) continue;
      seen.add(k);
      out.push({
        player: c.player,
        key: `${g.map}|${c.ability}`,
        cell: cell(c.pos),
        game: g.gameId,
        at: g.startedAt,
        ours: c.team === TEAM_ID
      });
    }
    return out;
  }));
}

/** One row per player, map, ability and game that has enough earlier rounds. */
export function walkForward(rows) {
  const out = [], byPlayer = new Map(), byKey = new Map();
  for (const r of rows) {
    const k = `${r.player}|${r.key}`;
    byPlayer.set(k, [...(byPlayer.get(k) ?? []), r]);
    byKey.set(r.key, [...(byKey.get(r.key) ?? []), r]);
  }
  for (const list of byPlayer.values()) for (const game of new Set(list.map(r => r.game))) {
    const now = list.filter(r => r.game === game), before = list.filter(r => r.at < now[0].at);
    const others = byKey.get(now[0].key).filter(r => r.player !== now[0].player);
    if (before.length < MIN_OLD_ROUNDS || others.length < 10) continue;
    const freq = new Map();
    for (const r of before) freq.set(r.cell, (freq.get(r.cell) ?? 0) + 1);
    const top = new Set([...freq].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(e => e[0]));
    out.push({
      ...now[0],
      x: now.filter(r => top.has(r.cell)).length,
      n: now.length,
      ref: others.filter(r => top.has(r.cell)).length / others.length
    });
  }
  return out;
}

function report(name, rs) {
  const x = rs.reduce((a, r) => a + r.x, 0), n = rs.reduce((a, r) => a + r.n, 0), e = rs.reduce((a, r) => a + r.n * r.ref, 0);
  if (!n) return console.log(`${name}: not enough data`);
  // Rounds in a game are not independent, so the interval resamples whole games.
  const games = [...new Set(rs.map(r => r.game))].map(g => rs.filter(r => r.game === g)), rand = rng(5), boot = [];
  for (let b = 0; b < 2000; b++) {
    let bx = 0, bn = 0;
    for (let i = 0; i < games.length; i++) for (const r of games[Math.floor(rand() * games.length)]) {
      bx += r.x;
      bn += r.n;
    }
    boot.push(bx / bn);
  }
  boot.sort((a, b) => a - b);
  console.log(`${name}: ${x}/${n} setups (${pct(x, n)}, 95% CI ${pct(boot[50], 1)}-${pct(boot[1949], 1)}) in the player's usual squares, ${games.length} games; other players there ${pct(e, n)}`);
}

if (process.argv[1]?.endsWith('explore-setups.mjs')) {
  const rows = walkForward(setups(loadGames()));
  report('all players', rows);
  report('team', rows.filter(r => r.ours));
  for (const ability of [...new Set(rows.map(r => r.key.split('|')[1]))].sort()) report(`  ${ability}`, rows.filter(r => r.key.endsWith(`|${ability}`)));
}
