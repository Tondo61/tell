import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSeries, castPosition } from '../src/parse-series.mjs';

// All data here is made up.
const T = s => new Date(Date.UTC(2030, 0, 1) + s * 1000).toISOString();
const env = (s, ...events) => ({ seriesId: 'S', occurredAt: T(s), events });
const ev = (actor, action, target, extra = {}) => ({
  id: extra.id ?? 'e', type: `${actor[0]}-${action}-${target[0]}`, action,
  actor: { type: actor[0], id: actor[1], state: extra.actorState }, target: { type: target[0], id: target[1] },
  includesFullState: !!extra.state, seriesState: extra.state,
});
const game = id => ['game', id], round = n => ['round', `round-${n}`], series = ['series', 'S'];
const feed = ev(['grid', 'g'], 'started', ['feed', 'f']);
const open = id => ev(series, 'started', game(id));
const start = n => ev(game('G'), 'started', round(n));
const live = n => ev(round(n), 'ended', ['freezetime', 'freezetime-1']);
const win = (team, n) => ev(['team', team], 'won', round(n));
const cast = (id, team) => ev(['player', 'p1'], 'used', ['ability', 'dark-cover'], {
  id,
  actorState: { teamId: team, game: { position: { x: 1, y: 2 } } }
});
const seg = (n, winner) => ({
  id: `round-${n}`,
  type: 'round',
  sequenceNumber: n,
  finished: true,
  teams: [{ id: 'X', side: 'attacker', won: winner === 'X' }, { id: 'Y', side: 'defender', won: winner === 'Y' }]
});
const final = (...segments) => ev(series, 'ended', game('G'), {
  state: {
    valid: true,
    games: [{
      id: 'G',
      sequenceNumber: 1,
      map: { name: 'haven' },
      startedAt: T(0),
      finished: true,
      teams: [{ id: 'X', name: 'X', score: 1, won: true, players: [] }, { id: 'Y', name: 'Y', score: 0, players: [] }],
      segments
    }]
  }
});
const run = envs => parseSeries((async function* () { yield* envs; })());

test('times are measured from the end of freeze time', async () => {
  const p = await run([env(0, feed, open('G')), env(1, start(1)), env(31, live(1)), env(41, cast('c', 'X')), env(60, win('X', 1)), env(70, final(seg(1, 'X')))]);
  const [r] = p.games[0].rounds;
  assert.equal(r.casts[0].t, 10);
  assert.equal(r.endT, 29);
  assert.equal(r.winnerAgrees, true);
});

test('a rolled-back round keeps only its replay', async () => {
  const p = await run([env(0, feed, open('G')), env(1, start(1)), env(31, live(1)), env(35, cast('old', 'X')), env(40, ev(game('G'), '!started', round(1))),
    env(50, start(1)), env(80, live(1)), env(85, cast('new', 'X')), env(99, win('Y', 1)), env(100, final(seg(1, 'Y')))]);
  assert.equal(p.games[0].rounds.length, 1);
  assert.deepEqual(p.games[0].rounds[0].casts.map(c => c.t), [5]);
  assert.equal(p.games[0].rounds[0].rolledBack, false);
});

test('undoing into the previous round flags it', async () => {
  const p = await run([env(0, feed, open('G')), env(1, start(1)), env(31, live(1)), env(50, win('X', 1)), env(57, start(2)),
    env(60, ev(game('G'), '!started', round(2)), ev(['team', 'X'], '!won', round(1))), env(65, win('Y', 1)), env(70, final(seg(1, 'Y')))]);
  assert.equal(p.games[0].rounds[0].rolledBack, true);
  assert.equal(p.games[0].rounds[0].winner, 'Y');
});

test('an abandoned map is dropped and its replay kept', async () => {
  const p = await run([env(0, feed, open('OLD')), env(1, ev(game('OLD'), 'started', round(1))), env(2, ev(series, '!started', game('OLD'))),
    env(3, open('G')), env(4, start(1)), env(34, live(1)), env(50, win('X', 1)), env(60, final(seg(1, 'X')))]);
  assert.deepEqual(p.games.map(g => g.gameId), ['G']);
  assert.equal(p.counters.rolledBackGames, 1);
});

test('two feed sessions stay separate and a partial state never replaces the full one', async () => {
  const partial = { ...ev(['player', 'p1'], 'dropped', ['item', 'i']), seriesState: { games: [] } };
  const session = [env(0, feed, open('G')), env(1, start(1)), env(31, live(1)), env(50, win('X', 1)), env(60, final(seg(1, 'X'))), env(61, partial)];
  const p = await run([...session, ...session]);
  assert.equal(p.sessions, 2);
  assert.deepEqual(p.games.map(g => [g.session, g.rounds.length]), [[1, 1], [2, 1]]);
});

test('cast position falls back to the close frame, then to GRID', () => {
  const frame = (ms, x) => ({ offset_ms: ms, position: { x, y: 0, z: 0 } });
  assert.equal(castPosition({
    quality: 'gap_exceeded',
    interpolated: { position: { x: 9 } },
    frame_before: frame(-50, 1),
    frame_after: frame(9000, 2)
  }).x, 1);
  assert.equal(castPosition({ quality: 'missing_both', interpolated: null }, { x: 7, y: 7 }).src, 'grid');
  assert.equal(castPosition(null, null), null);
});
