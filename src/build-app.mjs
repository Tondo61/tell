// Builds derived/app.json, the only file the page loads. Usage: node src/build-app.mjs
// The output holds per-player results made from licensed data: it stays on this machine and out of Git.
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DERIVED_DIR } from './config.mjs';
import { loadGames } from './analysis.mjs';
import { readTable } from './io.mjs';
import { CELL, setups } from './habits.mjs';
import { labelPlayers, labelTeams } from './identities.mjs';
import { aggregate } from './aggregate.mjs';
import { siteLetters } from './sites.mjs';
import { rounds } from '../web/logic.js';

export const LEAGUES = [
  { id: 'gcna', name: 'Game Changers NA 2025-26' },
  { id: 'vct', name: 'VCT Americas 2025' },
];
export const CLOUD9 = ['79', '3429'];
const NEAR = 500; // 5 m: the page's main measure of "the same spot"
const OUTLINE = 200; // 2 m squares for the map outline
const cellNo = v => Math.floor(v / CELL);

const median = list => list.sort((a, b) => a - b)[list.length >> 1];
// Dead players are parked far outside the map.
const onMap = p => p && p.x != null && Math.abs(p.x) < 20000 && Math.abs(p.y) < 20000;

/** Quarter turns that put the attackers at the bottom of the drawing. See project() in web/logic.js. */
export function quarterTurns(attack, defence) {
  let v = [defence[1] - attack[1], attack[0] - defence[0]], best = 0, up = -Infinity;
  for (let k = 0; k < 4; k++) {
    if (-v[1] > up) {
      up = -v[1];
      best = k;
    }
    v = [-v[1], v[0]];
  }
  return best;
}

/** Keeps groups of at least `min` touching squares, so a few stray readings cannot shrink the drawing. */
export function dropStrays(squares, min = 20) {
  const left = new Set(squares), kept = [];
  for (const first of squares) {
    if (!left.delete(first)) continue;
    const group = [first];
    for (const k of group) {
      const [x, y] = k.split(',').map(Number);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const next = `${x + dx},${y + dy}`;
        if (left.delete(next)) group.push(next);
      }
    }
    if (group.length >= min) kept.push(...group);
  }
  return kept;
}

/** Every map is drawn from where players stood: no game images and no game coordinates files. */
export function drawMap(name, games) {
  const seen = new Set(), plants = [], early = { attack: [[], []], defence: [[], []] };
  const mark = p => {
    if (!onMap(p)) return;
    seen.add(`${Math.floor(p.x / OUTLINE)},${Math.floor(p.y / OUTLINE)}`);
  };
  for (const r of games.flatMap(g => g.rounds)) {
    if (onMap(r.plant)) plants.push(r.plant);
    for (const c of r.casts) {
      mark(c.pos);
      if (c.t < -15 && onMap(c.pos)) {
        const side = early[c.team === r.attacker ? 'attack' : 'defence'];
        side[0].push(c.pos.x);
        side[1].push(c.pos.y);
      }
    }
    for (const k of r.kills) {
      mark(k.killerPos);
      mark(k.victimPos);
    }
  }
  return {
    name, games: games.length,
    turn: quarterTurns(early.attack.map(median), early.defence.map(median)),
    outline: dropStrays([...seen]).flatMap(k => k.split(',').map(Number)),
    sites: siteLetters(name, plants),
  };
}

/** Hands out small numbers for long IDs. */
function indexer() {
  const at = new Map(), list = [];
  return {
    list, of(id, make) {
      if (!at.has(id)) {
        at.set(id, list.length);
        list.push(make());
      }
      return at.get(id);
    }
  };
}

/** `own` are the IDs of the teams the Cloud9 view is about. */
export function build(sets, patches, own = CLOUD9) {
  const players = indexer(), teams = indexer(), maps = indexer(), abilities = indexer(), agents = indexer(), patchList = indexer();
  const data = { leagues: [], games: [], rows: [], habits: [], held: [], kills: [], ops: [] };
  sets.forEach(({ league, games, tested }, l) => {
    const gameNo = new Map(), defence = setups(games), attack = setups(games, 'first', 'attacker');
    const team = (id, name) => {
      const i = teams.of(id, () => ({ id }));
      if (name) teams.list[i].name = name;
      return i;
    };
    const player = (id, name) => {
      const i = players.of(id, () => ({ id }));
      if (name) players.list[i].name = name;
      return i;
    };
    const map = name => maps.of(name, () => name), agent = id => agents.of(id, () => id);
    for (const g of games) {
      gameNo.set(g.gameId, data.games.length);
      const patch = patches.get(g.gameId);
      data.games.push([map(g.map), l, patchList.of(patch, () => patch), g.teams.map(t => team(t.id, t.name)), g.startedAt.slice(0, 10)]);
      const counts = new Map(), sharing = new Map();
      for (const [no, r] of g.rounds.filter(x => !x.rolledBack).entries()) {
        for (const t of g.teams) {
          const holders = r.loadout?.[t.id]?.operators.filter(id => g.agents[id]) ?? [], side = t.id === r.defender ? 0 : 1,
            k = `${t.id}|${side}`;
          if (!holders.length) continue;
          if (!sharing.has(k)) sharing.set(k, { row: [gameNo.get(g.gameId), team(t.id), side, 0, 0, 0], held: new Map(), last: null });
          const s = sharing.get(k);
          s.row[3]++;
          for (const id of holders) s.held.set(id, (s.held.get(id) ?? 0) + 1);
          if (s.last?.no === no - 1) {
            s.row[4]++;
            if (!holders.some(id => s.last.holders.includes(id))) s.row[5]++;
          }
          s.last = { no, holders };
        }
        for (const [id, a] of Object.entries(g.agents)) {
          const side = a.team === r.defender ? 0 : 1, k = `${id}|${side}`;
          if (!counts.has(k)) counts.set(k, [player(id, a.name), gameNo.get(g.gameId), side, 0, 0, team(a.team), agent(a.agent)]);
          const c = counts.get(k);
          c[3]++;
          if (r.loadout?.[a.team]?.operators.includes(id)) c[4]++;
        }
        for (const k of r.kills) {
          const a = g.agents[k.killer];
          if (k.weapon !== 'operator' || !a || !onMap(k.killerPos)) continue;
          data.kills.push([player(k.killer, a.name), gameNo.get(g.gameId), a.team === r.defender ? 0 : 1, cellNo(k.killerPos.x), cellNo(k.killerPos.y), team(a.team), agent(a.agent)]);
        }
      }
      data.held.push(...counts.values());
      for (const s of sharing.values()) data.ops.push([...s.row, [...s.held].map(([id, n]) => [player(id, g.agents[id].name), n])]);
    }
    const near = new Map(), firstHabit = data.habits.length;
    tested.habits.forEach((h, i) => {
      const k = `${h.map}|${h.ability}`;
      if (!near.has(k)) near.set(k, []);
      near.get(k).push([firstHabit + i, h.center]);
    });
    const closeTo = r => (near.get(`${r.map}|${r.ability}`) ?? []).filter(([, c]) => Math.hypot(r.pos.x - c.x, r.pos.y - c.y) <= NEAR).map(([i]) => i);
    const agentOf = new Map(games.map(g => [g.gameId, g.agents]));
    [defence, attack].forEach((rows, side) => {
      for (const r of rows) {
        const user = agentOf.get(r.game)[r.player];
        const ability = abilities.of(r.ability, () => ({ id: r.ability, agent: agent(user.agent) }));
        const row = [player(r.player, r.name), gameNo.get(r.game), ability, side, cellNo(r.pos.x), cellNo(r.pos.y), team(r.teamId)],
          close = side ? [] : closeTo(r);
        data.rows.push(close.length ? [...row, close] : row);
      }
    });
    const way = id => tested.ways.findIndex(w => w.id === id), square = tested.ways[way('square')];
    tested.habits.forEach((h, i) => {
      const at = id => {
        const { x, n, ci, q, early, others } = tested.ways[way(id)].habits[i];
        return { x, n, ci, q, earlier: early, others };
      };
      data.habits.push({
        player: player(h.player),
        map: map(h.map),
        ability: abilities.of(h.ability, () => { throw new Error(h.ability); }),
        league: l,
        level: h.confirmed ? 'confirmed' : 'weak',
        center: [h.center.x, h.center.y],
        games: h.games,
        earlierGames: h.earlyGames,
        otherPlayers: h.otherPlayers,
        ...at('near-5'),
        wide: at('near-7.5'),
        ways: tested.ways.map(({ habits }) => ({
          x: habits[i].x,
          n: habits[i].n,
          others: habits[i].others,
          q: habits[i].q,
          pass: habits[i].pass
        })),
      });
    });
    const s = square.usual;
    data.leagues.push({
      ...league,
      series: new Set(games.map(g => g.seriesId)).size,
      games: games.length,
      setups: defence.length,
      players: new Set(defence.map(r => r.player)).size,
      own: s.own / s.n,
      ownCi: s.ownCi,
      generic: s.generic / s.n,
      scored: s.n,
      diff: s.diff,
      diffCi: s.diffCi,
      source: square.source,
      ways: tested.ways.map(({ label, source, usual, habits }) => ({
        label,
        source,
        usual: usual && { diff: usual.diff, diffCi: usual.diffCi },
        passed: habits.filter(h => h.pass).length
      })),
      tested: tested.habits.length,
      squareOnly: square.habits.filter(h => h.pass).length,
      confirmed: tested.habits.filter(h => h.confirmed).length,
    });
  });
  const all = sets.flatMap(s => s.games);
  labelTeams(teams.list, data.games);
  labelPlayers(players.list, data, teams.list);
  return aggregate({
    ...data,
    players: players.list,
    teams: teams.list,
    abilities: abilities.list,
    agents: agents.list,
    patches: patchList.list,
    maps: maps.list.map(name => drawMap(name, all.filter(g => g.map === name))),
    cloud9: own.map(id => teams.list.findIndex(t => t.id === id)),
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const patches = new Map(readTable('meta/games.csv').filter(g => g.title === 'val').map(g => [g.game_id, g.patch]));
  const sets = LEAGUES.map(league => {
    const file = path.join(DERIVED_DIR, `robustness-${league.id}.json`);
    if (!fs.existsSync(file)) throw new Error(`${file} is missing. Run src/robustness.mjs with TELL_SET=${league.id} first.`);
    return { league, games: loadGames(path.join(DERIVED_DIR, league.id)), tested: JSON.parse(fs.readFileSync(file, 'utf8')) };
  });
  const app = build(sets, patches), out = path.join(DERIVED_DIR, 'app.json');
  fs.writeFileSync(out, JSON.stringify(app));
  console.log(`${rounds(app.rows)} setups and ${rounds(app.kills)} Operator kills in ${app.rows.length + app.kills.length} totals, ${app.habits.length} tested habits, ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
}
