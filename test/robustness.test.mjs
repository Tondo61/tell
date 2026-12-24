import test from 'node:test';
import assert from 'node:assert/strict';
import { gamePairs, kindOf } from '../src/attribution.mjs';
import { cellAt } from '../src/habits.mjs';
import { WAYS, candidates, isNear } from '../src/robustness.mjs';

const way = id => WAYS.find(w => w.id === id);

test('the edge of a square matters for squares, not for distances', () => {
  const center = { x: 490, y: 250 }, neighbour = { x: 510, y: 250 };
  assert.equal(isNear(way('square'), center)(neighbour), false);
  for (const id of ['grid-x', 'near-5', 'near-7.5']) assert.equal(isNear(way(id), center)(neighbour), true);
  assert.equal(isNear(way('near-5'), center)({ x: 991, y: 250 }), false);
  assert.equal(isNear(way('near-7.5'), center)({ x: 991, y: 250 }), true);
});

test('moving the grid by half a square moves the edges by half a square', () => {
  assert.equal(cellAt({ x: 260, y: 0 }), '0,0');
  assert.equal(cellAt({ x: 260, y: 0 }, 250), '1,0');
  assert.equal(cellAt({ x: -1, y: 0 }), '-1,0');
});

test('the center comes from the early games only', () => {
  const rows = [];
  const add = (player, game, x, n) => {
    for (let i = 0; i < n; i++) rows.push({
      player,
      name: player,
      team: 't',
      teamId: 't',
      map: 'm',
      ability: 'a',
      key: 'm|a',
      game: `${player}${game}`,
      series: `${player}${game}`,
      at: `2030-01-${10 + game}`,
      pos: { x, y: 100 },
      cell: cellAt({ x, y: 100 }),
      lineup: []
    });
  };
  for (let g = 0; g < 10; g++) add('p', g, g < 7 ? 100 : 400, 5);
  for (let g = 0; g < 5; g++) add('o', g, 3000 + 600 * g, 5);
  const h = candidates(rows).find(c => c.player === 'p');
  assert.deepEqual([h.center, h.games, h.laterGames.size], [{ x: 100, y: 100 }, 3, 3]);
});

test('a whole lineup moving together says nothing about player or team', () => {
  const a = { player: 'p', teamId: 'x', lineup: ['p', 'q', 'r', 's', 't'] };
  assert.equal(kindOf(a, { ...a, teamId: 'y' }), null);
  assert.equal(kindOf(a, { player: 'p', teamId: 'y', lineup: ['p', 'q', '1', '2', '3'] }), 'same player, other team');
});

test('pairs can be scored by distance', () => {
  const row = (game, x) => ({
    player: 'p',
    teamId: 'x',
    lineup: ['p'],
    key: 'k',
    game,
    series: game,
    pos: { x, y: 0 },
    cell: cellAt({ x, y: 0 })
  });
  const rows = [row('1', 490), row('2', 510), row('2', 2000)];
  assert.equal(gamePairs(rows)[0].rate, 0);
  assert.equal(gamePairs(rows, 500)[0].rate, 0.5);
});
