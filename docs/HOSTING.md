# Open copy for a web host

For judges who do not want to run anything. The organizers confirmed that a public demo may show aggregate statistics, as long as the GRID files themselves are not republished ([forum answer](https://cloud9.devpost.com/forum_topics/46150)).

```
npm run hosted
node src/serve.mjs derived/hosted
```

The first command writes `derived/hosted/`. The second lets you try it at <http://localhost:4173> (stop the normal page first, or set `PORT`).

To put it online, upload only the contents of `derived/hosted/` to a static host. Do not commit that folder: this repository is code only. Keep the page online until judging ends, then take it down, because the data license ends with the hackathon.

## What the folder holds

| File | What it is |
|---|---|
| `index.html`, `app.js`, `logic.js`, `style.css`, `icon.svg` | The page, the same files as in `web/` |
| `data/app.json` | Totals made from the match data, about 1.1 MB |

`data/app.json` has:

- player, team, map, agent, league and patch names, and each team's number of games, first and last date, and latest lineup;
- how many rounds a player used an ability from each 5 m square, per map, patch, side and team;
- how many rounds a player held an Operator, and Operator kills per 5 m square;
- the tested habits, their margins, and the center of each one (the average of at least 15 rounds);
- map shapes in 2 m squares and plant areas.

It has **no** GRID file, series or game ID, round number, time, score, exact position or path of a player. Rows are not linked to a game, so the match files cannot be rebuilt from it. Many totals are small, though: a square used once shows as 1.
