import test from 'node:test';
import assert from 'node:assert/strict';
import { gamePairs, versusBaseline, perGameP, withinGameCorrelation, clusterInterval } from '../src/attribution.mjs';
import { rng, wilson } from '../src/stats.mjs';

// All data here is made up.
const row = (player, teamId, g, cell, lineup = [player]) => ({
  lineup, player, teamId, key: 'm|turret', cell, game: `g${g}`, series: `s${g}`
});

test('pairs are sorted by player and team, and never come from one series', () => {
  const pairs = gamePairs([row('p', 'T', 1, 'a'), row('p', 'T', 2, 'a'), row('p', 'U', 3, 'a'), row('q', 'T', 4, 'b'), row('z', 'V', 4, 'b')]);
  const count = k => pairs.filter(p => p.kind === k).length;
  assert.equal(count('same player, same team'), 1);
  assert.equal(count('same player, other team'), 2);
  assert.equal(count('same team, other player'), 2);
  assert.equal(pairs.length, 9); // 10 pairs minus the one inside series 4
});

test('a habit that follows the player is credited to the player, not the team', () => {
  const rows = [row('p', 'T', 1, 'a'), row('p', 'U', 2, 'a'), row('q', 'T', 3, 'b'), row('r', 'V', 4, 'c')], pairs = gamePairs(rows);
  assert.equal(versusBaseline(pairs, 'same player, other team').diff, 1);
  assert.equal(versusBaseline(pairs, 'same team, other player').diff, 0);
});

test('few games to compare against can never give a small p-value', () => {
  const own = Array(2).fill({ x: 10, n: 10 }), others = Array(3).fill({ x: 0, n: 10 });
  assert.ok(Math.abs(perGameP(own, others, rng(1), 20000) - 0.1) < 0.01); // 1 / C(5, 2)
});

test('rounds that move together widen the interval', () => {
  const lumpy = [{ x: 10, n: 10 }, { x: 0, n: 10 }], even = [{ x: 5, n: 10 }, { x: 5, n: 10 }];
  assert.equal(withinGameCorrelation([lumpy]), 1);
  assert.equal(withinGameCorrelation([even]), 0);
  assert.deepEqual(clusterInterval(even, 0), wilson(10, 20));
  assert.ok(clusterInterval(even, 0.5)[0] < wilson(10, 20)[0]);
});
