# Tell

**Defensive habits follow the player, not the team.**

Tell is a VALORANT scouting page. It shows where a player tends to stand when placing traps, cameras, turrets and similar devices on defense, and whether that habit held up in later games. Built for Category 1 of the Sky's The Limit 2026 hackathon (Cloud9 x JetBrains).

## What it answers

- **Do players repeat their spots?** Yes, more than other players on the same agent would explain.
- **Is it the player or the team?** Mostly the player. The habit stays after a player changes team, and teammates share it only a little.
- **Which single habits can you rely on?** Only a few. A habit is confirmed when it holds up in later games in six different ways of measuring. The page keeps confirmed, weak and untested habits clearly apart, and most of them are not confirmed.
- **What should Cloud9 GC prepare for?** The Cloud9 view names one opponent, one device and one map, with the rounds behind it.

This repository holds code only. The numbers, with rounds, games and margins, appear when you build the page from the official data. How it was tested: [docs/METHOD.md](docs/METHOD.md).

**Positions show where the player stood, not where the device ended up.**

## See the page

You need [Node.js](https://nodejs.org) 24 or newer. There are no packages to install.

```
npm run judge
```

This asks before it downloads anything, gets the match files from the [official data repository](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter) (about 350 MB), builds the page in a few minutes and starts it at <http://localhost:4173>. Step by step, with help if something goes wrong: [docs/JUDGES.md](docs/JUDGES.md).

If you already have the data, set `STL_DATA_DIR` to its folder first. The default is `stl-hackathon-2026-grid-starter` in your home folder, and it must stay **outside** this folder.

| Command | What it does |
|---|---|
| `npm run judge` | Everything, from download to page |
| `npm run build` | Builds the page data again |
| `npm start` | Starts the page |
| `npm test` | Runs the tests. Those that recount the page's numbers are skipped until the page data is built |
| `npm run hosted` | Makes a copy for a web host, with totals only: [docs/HOSTING.md](docs/HOSTING.md) |

## Using the page

- **Scout a team**: pick a team and get one page, map by map: confirmed habits, the most used spots on defense, and who holds the Operator. It prints, or saves as a PDF.
- **Habits**: filter by league, team, player, map, agent, side, ability or patch. Pick a row to compare the player's map with everyone else's.
- **Operator**: who holds one when the barriers drop, how often, where they stood for their kills, and whether it changes hands within the team. Defense first, then attack. Counts only.
- **Cloud9**: one finding to prepare for, taken from the opponents Cloud9 GC has faced, then the same analysis for Cloud9, Cloud9 GC and the opponents they faced.
- Keyboard: Tab moves between controls. In a list, the arrow keys, Home and End move the selection.

## JetBrains tools

What each one did, and what was not used: [docs/JETBRAINS.md](docs/JETBRAINS.md).

## Data and license

The code is under the [MIT license](LICENSE). The match data is not. It belongs to GRID, Riot Games and Cloud9, and is licensed only for this hackathon. No data, positions or results are in this repository. The hosted page shows totals only. Everything built from the data stays in `derived/`, which Git ignores.

Match data is provided by GRID. Maps are drawn by Tell from player positions. No Riot images or zone names are used.

Tell isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
