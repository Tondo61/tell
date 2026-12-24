// Turns the game-by-game counts of src/build-app.mjs into totals, which is all the page needs.
// What leaves here has no games, series, rounds or times: only sums per player, map, patch and 5 m square.

/** Adds up `add` for rows that agree on `key`. Rows are ordered by the last game they come from, so a player's last row is on the latest team. */
function total(rows, key, add) {
  const groups = new Map();
  for (const r of rows) {
    const cells = key(r), k = JSON.stringify(cells), values = add(r);
    const g = groups.get(k) ?? { cells, values: values.map(() => 0), last: -1 };
    g.values = g.values.map((v, i) => v + values[i]);
    g.last = Math.max(g.last, r[1]);
    groups.set(k, g);
  }
  return [...groups].sort(([ka, a], [kb, b]) => a.last - b.last || (ka < kb ? -1 : 1)).map(([, g]) => g);
}

const LINEUP_GAMES = 5;

/** What the scouting sheet says about a team: its games, dates and latest players. */
function describeTeam(d, team, latest) {
  const games = d.games.flatMap((g, i) => (g[3].includes(team) ? [i] : [])), recent = new Set(games.slice(-LINEUP_GAMES)), maps = new Map();
  for (const g of games) maps.set(d.games[g][0], (maps.get(d.games[g][0]) ?? 0) + 1);
  return {
    games: games.length, from: d.games[games[0]][4], to: d.games[games.at(-1)][4], league: d.games[games.at(-1)][1], maps: [...maps],
    lineup: [...new Set(d.held.filter(r => r[5] === team && recent.has(r[1]) && latest.get(r[0]) === team).map(r => r[0]))],
  };
}

/** Players who faced this team, in any game. */
function facedBy(d, team) {
  const met = new Set(d.games.flatMap((g, i) => (g[3].includes(team) ? [i] : [])));
  return [...new Set(d.held.filter(r => met.has(r[1]) && r[5] !== team).map(r => r[0]))].sort((a, b) => a - b);
}

/** What one tested habit looked like against this team. `counted` says whether those rounds are already in the test. */
function against(d, team, h, no) {
  const all = d.rows.filter(r => r[0] === h.player && r[2] === h.ability && r[3] === 0 && d.games[r[1]][0] === h.map);
  const rows = all.filter(r => d.games[r[1]][3].includes(team) && r[6] !== team),
    later = new Set([...new Set(all.map(r => r[1]))].slice(-h.games));
  return {
    x: rows.filter(r => r[7]?.includes(no)).length,
    n: rows.length,
    games: new Set(rows.map(r => r[1])).size,
    counted: rows.every(r => later.has(r[1]))
  };
}

export function aggregate(d) {
  const where = new Map(), at = game => {
    const [map, league, patch] = d.games[game], k = `${map}|${league}|${patch}`;
    if (!where.has(k)) where.set(k, { no: where.size, row: [map, league, patch] });
    return where.get(k).no;
  };
  const latest = new Map(d.held.map(r => [r[0], r[5]]));
  const rows = total(d.rows, r => [r[0], at(r[1]), r[2], r[3], r[4], r[5], r[6], r[7] ?? []], () => [1])
    .map(({
            cells: [player, place, ability, side, x, y, team, near],
            values: [n]
          }) => [player, place, ability, side, x, y, team, n, ...(near.length ? [near] : [])]);
  // One visit per player, game, ability and side: the page shows how many games a count rests on.
  const visits = [...new Map(d.rows.map(r => [`${r.slice(0, 4)}`, r])).values()];
  // All rows of a team, game and side carry the same number of rounds played.
  const played = [...new Map(d.held.map(r => [`${r[1]}|${r[5]}|${r[2]}`, r])).values()].map(r => [null, r[1], r[5], r[2], r[3]]);
  const shared = d.ops.map(([game, team, side, ...n]) => [null, game, team, side, 0, ...n]), holders = new Map();
  for (const [game, team, side, , , , held] of d.ops) {
    const k = `${at(game)}|${team}|${side}`;
    if (!holders.has(k)) holders.set(k, new Map());
    for (const [p, n] of held) holders.get(k).set(p, (holders.get(k).get(p) ?? 0) + n);
  }
  const { leagues, habits, players, abilities, agents, patches, maps, cloud9 } = d;
  return {
    leagues, habits, players, abilities, agents, patches, maps, cloud9,
    rows,
    visits: total(visits, r => [r[0], at(r[1]), r[2], r[3], r[6]], () => [1]).map(g => [...g.cells, ...g.values]),
    held: total(d.held, r => [r[0], at(r[1]), r[2], r[5], r[6]], r => [r[3], r[4], r[4] ? 1 : 0])
      .map(({
              cells: [player, place, side, team, agent],
              values: [rounds, had, inGames]
            }) => [player, place, side, rounds, had, team, agent, inGames]),
    kills: total(d.kills, r => [r[0], at(r[1]), r[2], r[3], r[4], r[5], r[6]], () => [1]).map(g => [...g.cells, ...g.values]),
    ops: total([...played, ...shared], r => [at(r[1]), r[2], r[3]], r => [r[4], r[5] ?? 0, r[6] ?? 0, r[7] ?? 0])
      .map(({ cells, values }) => [...cells, ...values, [...holders.get(cells.join('|')) ?? []]]),
    teams: d.teams.map((t, i) => ({ ...t, ...describeTeam(d, i, latest) })),
    met: d.cloud9.map(team => facedBy(d, team)),
    facing: d.cloud9.map(team => d.habits.map((h, no) => (h.level === 'confirmed' ? against(d, team, h, no) : null))),
    where: [...where.values()].map(w => w.row),
  };
}
