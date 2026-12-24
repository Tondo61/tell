import test from 'node:test';
import assert from 'node:assert/strict';
import { walkForward } from '../src/explore-setups.mjs';
import { pooledMatch } from '../src/pooled.mjs';

test('setup check only learns from earlier games', () => {
  const row = (player, game, at, cell) => ({ player, key: 'm|turret', game, at, cell, ours: true });
  const rows = [...Array(12).fill(row('p', 'g1', '1', 'a')), ...Array(5).fill(row('p', 'g2', '2', 'a')), ...Array(12).fill(row('q', 'g1', '1', 'b'))];
  assert.deepEqual(walkForward(rows).map(r => [r.game, r.x, r.n, r.ref]), [['g2', 5, 5, 0]]);
});

test('pooled match compares with map habits, not with zero', () => {
  const rounds = Array.from({ length: 20 }, () => ({ map: 'm', site: 'A', zones: { smoke: 'A' } }));
  const r = pooledMatch(rounds, 'smoke', () => 0.5, 50);
  assert.deepEqual([r.x, r.expected, r.p], [20, 20, 1]);
});
