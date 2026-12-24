import test from 'node:test';
import assert from 'node:assert/strict';
import { fisherUpper, fisherTwoSided, wilson, benjaminiHochberg, holm } from '../src/stats.mjs';
import { splitByDate, buildHypotheses, scoreHypotheses, orient } from '../src/analysis.mjs';
import { attackRounds } from '../src/features.mjs';
import { siteOf } from '../src/zones.mjs';
import { parseCsv } from '../src/io.mjs';
import { compareGame } from '../src/validate.mjs';

const near = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('Fisher matches the classic tea-tasting table', () => {
  near(fisherUpper(3, 4, 4, 8), 0.242857);
  near(fisherTwoSided(3, 4, 4, 8), 0.485714);
});

test('Wilson interval for 11 of 14', () => {
  const [lo, hi] = wilson(11, 14);
  near(lo, 0.5241, 1e-3);
  near(hi, 0.9243, 1e-3);
});

test('BH and Holm corrections', () => {
  benjaminiHochberg([0.01, 0.04, 0.03, 0.5]).forEach((q, i) => near(q, [0.04, 0.053333, 0.053333, 0.5][i]));
  holm([0.01, 0.04, 0.03]).forEach((p, i) => near(p, [0.03, 0.06, 0.06][i]));
});

test('split keeps whole series together and puts the newest in the holdout', () => {
  const games = Array.from({ length: 10 }, (_, i) => [0, 1].map(k => ({ seriesId: `s${i}`, startedAt: `2030-01-${10 + i}T0${k}` }))).flat();
  const { discovery, holdout } = splitByDate(games);
  assert.deepEqual([...new Set(holdout.map(g => g.seriesId))], ['s7', 's8', 's9']);
  assert.equal(discovery.length, 14);
});

const callouts = [{ zone: 'A', name: 'Site', x: 0, y: 0 }, { zone: 'B', name: 'Site', x: 100, y: 0 }, {
  zone: 'Mid',
  name: 'Top',
  x: 50,
  y: 50
}];
const mk = (n, over = {}) => ({
  n,
  attacker: 'X',
  defender: 'Y',
  winner: 'X',
  rolledBack: false,
  casts: [],
  kills: [],
  loadout: null,
  plant: { x: 1, y: 1, t: 50 }, ...over
});
const gameOf = rounds => ({ seriesId: 'S', gameId: 'G', map: 'm', agents: { p: { agent: 'omen' } }, rounds });

test('plant site is the nearest site, never another callout', () => assert.equal(siteOf({ x: 51, y: 50 }, callouts), 'B'));

test('nothing after the cutoff or before the barriers can become a signal', () => {
  const c = t => ({ team: 'X', player: 'p', ability: 'dark-cover', t, pos: { x: 50, y: 50 } });
  const [late, buy, ok] = attackRounds(gameOf([mk(1, { casts: [c(25)] }), mk(2, { casts: [c(-3)] }), mk(3, { casts: [c(24.9)] })]), 'X', callouts);
  assert.ok(late.signals.has('no smoke by cutoff'));
  assert.ok(buy.signals.has('no smoke by cutoff'));
  assert.ok(ok.signals.has('first smoke cast from Mid'));
});

test('fast plants and rounds without a plant are not eligible', () => {
  const rounds = [mk(1, { plant: { x: 0, y: 0, t: 34 } }), mk(2, { plant: null }), mk(3)];
  assert.deepEqual(attackRounds(gameOf(rounds), 'X', callouts).map(r => r.eligible), [false, false, true]);
});

test('the previous plant resets when sides change', () => {
  const rs = attackRounds(gameOf([mk(1), mk(2), mk(3, { attacker: 'Y' }), mk(4)]), 'X', callouts);
  assert.deepEqual(rs.map(r => r.signals.has('last plant was A')), [false, true, false]);
});

test('a planted effect is found and pointed at the right site', () => {
  const rounds = Array.from({ length: 60 }, (_, i) => ({
    map: 'm',
    eligible: true,
    gameId: 'g',
    site: i < 30 ? 'B' : 'A',
    signals: new Set([i < 25 ? 'tell' : 'other'])
  }));
  const h = buildHypotheses(rounds), r = scoreHypotheses(h), i = h.findIndex(o => o.signal === 'tell'), o = orient(h[i], r[i]);
  assert.deepEqual([o.site, o.x, o.n], ['B', 25, 25]);
  assert.ok(o.q < 0.001);
});

test('validation reports a wrong score', () => {
  const parsed = {
    map: 'm',
    winner: 'X',
    sessionValid: true,
    teams: [{ id: 'X', score: 1 }, { id: 'Y', score: 0 }],
    rounds: [{ winner: 'X', winnerAgrees: true }]
  };
  const row = { map: 'm', winner_team_id: 'X', session_valid: 'True', team1_id: 'X', team1_score: '1', team2_id: 'Y', team2_score: '0' };
  assert.deepEqual(compareGame(parsed, row), []);
  assert.equal(compareGame(parsed, { ...row, team2_score: '2' }).length, 2);
});

test('CSV parser handles quotes and CRLF', () => assert.deepEqual(parseCsv('a,b\r\n"x, ""y""",2\r\n'), [{ a: 'x, "y"', b: '2' }]));
