// Recounts the page's numbers from the extracted rounds with separate, plain code.
// Skipped when the licensed data has not been built on this machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DERIVED_DIR } from '../src/config.mjs';
import { listHabits, operatorUsers, othersOf } from '../web/logic.js';

const file = name => path.join(DERIVED_DIR, name), read = name => JSON.parse(fs.readFileSync(file(name), 'utf8'));
const skip = !fs.existsSync(file('app.json')) && 'no page data on this machine';
const DEVICES = 'trapwire spycam turret alarmbot nanoswarm razorvine shear trademark sonic-sensor barrier-mesh'.split(' ');

function loadLeague(id) {
  const games = [];
  for (const name of fs.readdirSync(file(id))) for (const g of read(`${id}/${name}`).games) if (g.sessionValid && g.finished && g.seriesId !== '2855902') games.push(g);
  return games;
}

/** Defending rounds in which the player used the ability, with the position of its first use. */
function uses(games, keep, map, ability) {
  const out = [];
  for (const g of games) {
    if (g.map !== map) continue;
    for (const r of g.rounds) {
      if (r.rolledBack) continue;
      for (const id of Object.keys(g.agents)) {
        if (!keep(id)) continue;
        const first = r.casts.find(c => c.player === id && c.ability === ability && c.team === r.defender && c.pos && c.t <= 15);
        if (first) out.push({ id, game: g.gameId, at: g.startedAt, x: Math.floor(first.pos.x), y: Math.floor(first.pos.y) });
      }
    }
  }
  return out;
}

const within = (list, [x, y], metres) => list.filter(u => (u.x - x) ** 2 + (u.y - y) ** 2 <= (metres * 100) ** 2).length;

test('page numbers match a separate recount of the rounds', { skip }, () => {
  const app = read('app.json'), leagues = app.leagues.map(l => loadLeague(l.id)), list = listHabits(app, {});
  let checked = 0;
  for (const h of list.filter((x, i) => x.side === 0 && (x.test || i % 10 === 0))) {
    const player = app.players[h.player].id, map = app.maps[h.map].name, ability = app.abilities[h.ability].id;
    const own = uses(leagues[h.league], id => id === player, map, ability), games = [...new Set(own.map(u => u.game))];
    assert.deepEqual([h.selection.n, h.selection.games], [own.length, games.length]);
    const [cx, cy] = h.spot.split(',').map(Number);
    assert.equal(h.most, own.filter(u => Math.floor(u.x / 500) === cx && Math.floor(u.y / 500) === cy).length);
    if (h.test) {
      const { center, wide, otherPlayers } = h.test;
      const order = own.toSorted((a, b) => a.at.localeCompare(b.at)), names = [...new Set(order.map(u => u.game))],
        recent = new Set(names.slice(-h.test.games));
      const later = own.filter(u => recent.has(u.game)), early = own.filter(u => !recent.has(u.game)),
        others = uses(leagues[h.league], id => id !== player, map, ability);
      for (const [t, metres] of [[h.test, 5], [wide, 7.5]]) {
        assert.deepEqual([t.x, t.n], [within(later, center, metres), later.length]);
        assert.deepEqual(t.earlier, { x: within(early, center, metres), n: early.length });
        assert.deepEqual(t.others, { x: within(others, center, metres), n: others.length });
      }
      assert.equal(h.selection.x, within(own, center, 5));
      assert.equal(otherPlayers, new Set(others.map(u => u.id)).size);
      const { x, n } = othersOf(app, h, {});
      assert.deepEqual({ x, n }, h.test.others);
    }
    checked++;
  }
  assert.ok(checked > 100);
});

test('the page shows the results of the six ways, and confirms only what passes all', { skip }, () => {
  const app = read('app.json');
  app.leagues.forEach((l, i) => {
    const source = read(`robustness-${l.id}.json`), shown = app.habits.filter(h => h.league === i);
    assert.equal(shown.length, source.habits.length);
    source.habits.forEach((h, k) => {
      const s = shown[k];
      assert.deepEqual([app.players[s.player].id, app.maps[s.map].name, app.abilities[s.ability].id], [h.player, h.map, h.ability]);
      assert.equal(s.ways.length, 6);
      s.ways.forEach((w, j) => {
        const { x, n, q, lift } = source.ways[j].habits[k];
        assert.deepEqual([w.x, w.n, w.q, w.pass], [x, n, q, q <= 0.05 && lift >= 0.15]);
      });
      assert.equal(s.level, s.ways.every(w => w.pass) ? 'confirmed' : 'weak');
    });
    assert.deepEqual(l.source, source.ways[0].source);
  });
});

test('the headline still meets the rule in docs/phase4-protocol.md', { skip }, () => {
  for (const { source: [, moved] } of read('app.json').leagues[0].ways) {
    assert.ok(moved.lo > 0);
    assert.ok(moved.overMates.lo > 0);
  }
});

test('no two teams or players share a name on the page', { skip }, () => {
  const app = read('app.json');
  for (const list of [app.teams, app.players]) assert.equal(new Set(list.map(x => x.name)).size, list.length);
  assert.equal(app.teams.some(t => /\(\d\)$/.test(t.name)), false);
});

test('Operator numbers match a separate recount', { skip }, () => {
  const app = read('app.json'), held = {}, kills = {};
  for (const l of app.leagues) for (const g of loadLeague(l.id)) for (const r of g.rounds) {
    if (r.rolledBack) continue;
    for (const t of Object.values(r.loadout ?? {})) for (const id of t.operators) held[id] = (held[id] ?? 0) + 1;
    for (const k of r.kills) if (k.weapon === 'operator' && k.killerPos && Math.abs(k.killerPos.x) < 20000 && Math.abs(k.killerPos.y) < 20000) kills[k.killer] = (kills[k.killer] ?? 0) + 1;
  }
  const users = operatorUsers(app, {});
  const sum = (u, k) => u.sides[0][k] + u.sides[1][k];
  for (const u of users) assert.deepEqual([sum(u, 'held'), sum(u, 'kills')], [held[app.players[u.player].id] ?? 0, kills[app.players[u.player].id] ?? 0]);
  assert.equal(users.length, new Set([...Object.keys(held), ...Object.keys(kills)]).size);
});

test('every device seen in the data is one the test covers', { skip }, () => {
  assert.deepEqual(read('app.json').abilities.map(a => a.id).sort(), [...DEVICES].sort());
});
