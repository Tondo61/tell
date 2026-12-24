import test from 'node:test';
import assert from 'node:assert/strict';
import { build, dropStrays, quarterTurns } from '../src/build-app.mjs';
import { fileFor } from '../src/serve.mjs';
import { siteLetters } from '../src/sites.mjs';
import { labelTeams } from '../src/identities.mjs';
import {
  HELD,
  SETUPS,
  bestAgainst,
  listHabits,
  nearSite,
  operatorTeam,
  operatorUsers,
  scoutTeam,
  operatorOptions,
  opponentsOf,
  options,
  othersOf,
  project,
  projectSquare,
  rounds,
  select,
  title
} from '../web/logic.js';

// All data here is made up. Two teams, two games, on a map called "m".
const cast = (player, team, x, t = -10) => ({ player, team, ability: 'turret', t, pos: { x, y: 100 } });
const round = (over = {}) => ({
  attacker: 'A',
  defender: 'D',
  rolledBack: false,
  casts: [],
  kills: [],
  plant: null,
  loadout: { A: { operators: [] }, D: { operators: ['d1'] } }, ...over
});
const game = (id, rounds) => ({
  gameId: id,
  seriesId: `s${id}`,
  map: 'm',
  startedAt: `2030-01-0${id}`,
  teams: [{ id: 'A', name: 'Att' }, { id: 'D', name: 'Def' }],
  agents: { d1: { team: 'D', name: 'dee', agent: 'killjoy' }, a1: { team: 'A', name: 'ay', agent: 'killjoy' } },
  rounds
});
const kill = { killer: 'd1', killerTeam: 'D', weapon: 'operator', killerPos: { x: 700, y: 100 }, victimPos: { x: 900, y: 100 } };
const many = (n, make) => Array.from({ length: n }, make);
const games = [
  game('1', many(6, (_, i) => round({ casts: [cast('d1', 'D', i < 4 ? 100 : 1600), cast('a1', 'A', 5000, 40)], kills: i ? [] : [kill] }))),
  game('2', many(6, () => round({ attacker: 'D', defender: 'A', casts: [cast('a1', 'A', 100)] }))),
];
const habit = {
  player: 'd1',
  map: 'm',
  ability: 'turret',
  confirmed: true,
  center: { x: 100, y: 100 },
  games: 1,
  earlyGames: 1,
  otherPlayers: 1
};
const way = id => ({
  id, label: id, source: [], usual: id === 'square' ? { own: 1, n: 2, generic: 1 } : null,
  habits: [{ x: 4, n: 6, ci: [0.3, 0.9], q: 0.01, pass: true, early: { x: 0, n: 0 }, others: { x: 6, n: 6 } }]
});
const app = build([{
  league: { id: 'l', name: 'L' },
  games,
  tested: { habits: [habit], ways: ['square', 'near-5', 'near-7.5'].map(way) }
}], new Map([['1', '10.0'], ['2', '11.0']]), ['A', 'D']);
const P = id => app.players.findIndex(p => p.id === id), patch = v => app.patches.indexOf(v);

test('setups on both sides reach the page, in 5 m squares', () => {
  assert.equal(rounds(select(app, SETUPS, { side: 0 })), 12);
  assert.equal(rounds(select(app, SETUPS, { side: 1 })), 6);
  assert.deepEqual(select(app, SETUPS, { player: P('a1'), side: 1 })[0].slice(4, 6), [10, 0]);
});

test('tested habits keep the test numbers; the selection follows the filters', () => {
  const [first] = listHabits(app, {});
  assert.equal(first.level, 'confirmed');
  assert.deepEqual([first.test.x, first.test.n, first.selection.x, first.selection.n, first.cut], [4, 6, 4, 6, false]);
  assert.equal(listHabits(app, { patch: patch('11.0') }).some(h => h.level === 'confirmed'), false);
  assert.ok(listHabits(app, { side: 1 }).every(h => h.level === 'count'));
});

test('other players are counted on the same map, ability and side only', () => {
  const h = listHabits(app, {})[0], others = othersOf(app, h, {});
  assert.deepEqual([others.x, others.n, others.players], [6, 6, 1]);
  assert.equal(othersOf(app, h, { patch: patch('10.0') }).n, 0);
});

test('filter options never lead to an empty page', () => {
  const filters = { player: P('d1') }, open = options(app, SETUPS, filters);
  assert.deepEqual([...open.side], [0]);
  assert.equal(open.player.size, 2); // the filter itself can still be changed
  for (const f in open) for (const v of open[f]) assert.ok(select(app, SETUPS, { ...filters, [f]: v }).length);
  assert.ok(options(app, HELD, {}).agent.size);
  assert.deepEqual([...operatorOptions(app, {}).player], [P('d1')]); // the other player never held one
  assert.deepEqual([...options(app, SETUPS, {}, v => v.side === 1).player], [P('a1')]);
});

test('Operator counts: rounds held, rounds played and kills', () => {
  const [u] = operatorUsers(app, {});
  assert.equal(u.player, P('d1'));
  assert.deepEqual(u.sides, [{ rounds: 6, held: 6, games: 1, kills: 1 }, { rounds: 6, held: 6, games: 1, kills: 0 }]);
  assert.deepEqual(operatorUsers(app, { side: 1 })[0].sides.map(s => s.held), [0, 6]);
});

test('an Operator changes hands only between rounds in a row, on the same side of the same game', () => {
  const held = (...who) => round({ loadout: { A: { operators: [] }, D: { operators: who } } });
  const g = game('1', [held('d1'), held('d2'), held(), held('d1'), held('d1', 'd2'), held('d2'), {
    ...held('d1'),
    attacker: 'D',
    defender: 'A'
  }]);
  g.agents.d2 = { team: 'D', name: 'dot', agent: 'cypher' };
  const d = build([{
    league: { id: 'l', name: 'L' },
    games: [g],
    tested: { habits: [], ways: [way('square')] }
  }], new Map([['1', '10.0']]));
  const team = d.teams.findIndex(t => t.id === 'D'), [defence, attack] = operatorTeam(d, team, {});
  assert.deepEqual([defence.rounds, defence.had, defence.next, defence.moved], [6, 5, 3, 1]);
  assert.deepEqual([attack.rounds, attack.had, attack.next], [1, 1, 0]);
  assert.deepEqual([...defence.holders.values()], [3, 3]);
  assert.equal(operatorTeam(d, null, {})[0].next, 3);
});

test('a scouting sheet holds the team\'s latest players and their habits', () => {
  const team = app.teams.findIndex(t => t.id === 'D'), s = scoutTeam(app, team);
  assert.deepEqual([s.lineup, s.games, s.maps.length], [[P('d1')], 2, 1]);
  assert.deepEqual([s.maps[0].confirmed.length, s.maps[0].usual.length, s.maps[0].operator.length], [1, 0, 1]);
});

test('the Cloud9 finding comes from an opponent they met', () => {
  const team = id => app.teams.findIndex(t => t.id === id), h = bestAgainst(app, [team('A')]);
  assert.deepEqual([h.player, h.facing], [P('d1'), [{ counted: true, x: 4, n: 6, games: 1 }]]);
  assert.equal(bestAgainst(app, [team('D')]), null);
});

test('opponents are the players who faced the team', () => {
  assert.deepEqual([...opponentsOf(app, [app.teams.findIndex(t => t.id === 'D')])], [P('a1')]);
});

test('maps are drawn with attackers at the bottom and are never mirrored', () => {
  for (const [a, d] of [[[0, 0], [50, 3]], [[0, 0], [-50, 3]], [[0, 0], [3, 50]], [[0, 0], [3, -50]]]) {
    const turn = quarterTurns(a, d);
    assert.ok(project(turn, ...d)[1] < project(turn, ...a)[1]);
    const [ox, oy] = project(turn, 0, 0), [x1, y1] = project(turn, 1, 0), [x2, y2] = project(turn, 0, 1);
    assert.equal((x1 - ox) * (y2 - oy) - (y1 - oy) * (x2 - ox), 1);
  }
  assert.deepEqual(projectSquare(0, 1, 2, 5), [10, -10, 5]);
});

test('stray squares are dropped, connected ones stay', () => {
  const block = many(25, (_, i) => `${i % 5},${Math.floor(i / 5)}`);
  assert.equal(dropStrays([...block, '99,99']).length, 25);
});

test('plant areas are groups of plants, lettered by their order on the map', () => {
  const near = (x, y) => many(9, (_, i) => ({ x: x + 100 * (i % 3), y: y + 100 * Math.floor(i / 3) }));
  const sites = siteLetters('ascent', [...near(5000, -7000), ...near(-3000, -7000), { x: 0, y: 9000 }]);
  assert.deepEqual(sites.map(s => [s.letter, Math.round(s.x), Math.round(s.y), s.plants]), [['A', 51, -69, 9], ['B', -29, -69, 9]]);
  assert.equal(nearSite({ sites }, [50, -68]).letter, 'A');
  assert.deepEqual(siteLetters('unknown', near(0, 0)), []);
});

test('the server only gives out the page and its data', () => {
  assert.ok(fileFor('/').endsWith('index.html'));
  assert.ok(fileFor('/data/app.json').endsWith('app.json'));
  for (const url of ['/CLAUDE.md', '/data/callouts.json', '/%2e%2e/package.json', '/src/serve.mjs', '/.git/config']) assert.equal(fileFor(url), null);
});

test('two teams with one name stay two teams, told apart by year', () => {
  const teams = [{ id: '1', name: 'Same' }, { id: '2', name: 'Same' }, { id: '3', name: 'Other (1)' }],
    game = (who, date) => ['m', 0, 0, who, date];
  labelTeams(teams, [game([0, 2], '2025-05-01'), game([1, 2], '2025-12-01'), game([1, 2], '2026-01-01')]);
  assert.deepEqual(teams.map(x => x.name), ['Same (2025)', 'Same (2025-2026)', 'Other']);
});

test('the page data is totals in 5 m squares: no games, series, rounds, times or exact positions', () => {
  assert.deepEqual(Object.keys(app).sort(), 'abilities agents cloud9 facing habits held kills leagues maps met ops patches players rows teams visits where'.split(' '));
  assert.equal(app.rows.length, 4); // 18 setups became 4 totals
  assert.equal(/"s?1"|startedAt|gameId|seriesId/.test(JSON.stringify(app)), false);
  for (const [name, x] of [['rows', 4], ['kills', 3]]) for (const r of app[name]) assert.ok([r[x], r[x + 1]].every(v => Number.isInteger(v) && Math.abs(v) <= 40));
});

test('names read well', () => {
  assert.equal(title('sonic-sensor'), 'Sonic Sensor');
  assert.equal(title('kay/o'), 'Kay/O');
});
