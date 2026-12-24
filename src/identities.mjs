// Names for the page. An ID is an identity and a name is not: nothing is joined here.
// The data's README warns that two different teams can share a name, so teams are followed by ID only.

/** The feed numbers some names, as in "Team (1)". The ID is the identity, so the number is only noise. */
const plain = name => name.replace(/\s*\(\d+\)$/, '');

/** Two team IDs with one name stay two teams, told apart by the years they played. `games` rows are [map, league, patch, teams, date]. */
export function labelTeams(teams, games) {
  const years = teams.map((_, i) => [...new Set(games.filter(g => g[3].includes(i)).map(g => g[4].slice(0, 4)))].sort());
  for (const t of teams) t.name = plain(t.name);
  for (const list of Map.groupBy(teams.keys(), i => teams[i].name).values()) {
    if (list.length > 1) for (const i of list) teams[i].name += ` (${years[i].length > 1 ? `${years[i][0]}-${years[i].at(-1)}` : years[i][0]})`;
  }
}

/**
 * Readable, distinct player names. Two IDs with one name stay two players, told apart by team and year.
 * `data.held` rows are [player, game, side, rounds, held, team, agent].
 */
export function labelPlayers(players, data, teams) {
  const last = new Map(data.held.map(r => [r[0], r])), same = Map.groupBy(players, p => p.name?.toLowerCase());
  const suffix = new Map(players.map((p, i) => {
    const r = last.get(i);
    return [p, r && [teams[r[5]].name, data.games[r[1]][4].slice(0, 4)]];
  }));
  for (const [name, list] of same) for (const p of list) {
    const from = suffix.get(p);
    if (!from) continue;
    if (/^player ?\d+$/.test(name)) p.name = `Unnamed player (${from[0]})`;
    else if (list.length > 1) p.name += ` (${from.join(', ')})`;
  }
}
