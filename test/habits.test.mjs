import test from 'node:test';
import assert from 'node:assert/strict';
import { setups, compareWithGeneric, summarise, testHabits } from '../src/habits.mjs';
import { binomUpper } from '../src/stats.mjs';

// All data here is made up.
const row = (player, g, cell) => ({
  player,
  name: player,
  team: 'T',
  map: 'm',
  ability: 'turret',
  key: 'm|turret',
  cell,
  game: `g${g}`,
  series: `s${g}`,
  at: `2030-01-${10 + g}`
});
const many = (n, ...a) => Array.from({ length: n }, () => row(...a));

test('binomial upper tail', () => {
  assert.ok(Math.abs(binomUpper(8, 10, 0.5) - 56 / 1024) < 1e-12);
  assert.equal(binomUpper(0, 10, 0.5), 1);
});

test('first and last setup of a round, defenders only', () => {
  const c = (t, x, team = 'D') => ({ t, team, player: 'p', ability: 'turret', pos: { x, y: 0 } });
  const g = {
    map: 'm',
    gameId: 'g',
    seriesId: 's',
    startedAt: 'x',
    agents: {},
    teams: [],
    rounds: [{ defender: 'D', rolledBack: false, casts: [c(-20, 100), c(-5, 600), c(10, 1100), c(-9, 100, 'A')] }]
  };
  assert.deepEqual(setups([g]).map(r => r.cell), ['0,0']);
  assert.deepEqual(setups([g], 'last').map(r => r.cell), ['1,0']);
});

test('personal and generic squares use earlier games only', () => {
  const rows = [...many(12, 'p', 1, 'mine'), ...many(12, 'q', 1, 'usual'), ...many(5, 'p', 2, 'mine'), ...many(50, 'q', 3, 'mine')];
  const p = compareWithGeneric(rows).find(r => r.series === 's2');
  assert.deepEqual([p.n, p.own, p.generic], [5, 5, 0]);
  assert.equal(summarise([p], 50).diff, 1);
});

test('a kept habit is confirmed; one that stops, or that everyone shares, is not', () => {
  const others = [1, 2, 3, 4].flatMap(g => many(20, 'q', g, 'x'));
  const hist = (p, old, recent) => [1, 2, 3, 4, 5].flatMap(g => many(8, p, g, old)).concat([6, 7].flatMap(g => many(8, p, g, recent)));
  const confirmed = rows => testHabits(rows).find(h => h.name === 'p').confirmed;
  assert.equal(confirmed([...others, ...hist('p', 'own', 'own')]), true);
  assert.equal(confirmed([...others, ...hist('p', 'own', 'gone')]), false);
  assert.equal(confirmed([...others, ...hist('p', 'x', 'x')]), false);
});
