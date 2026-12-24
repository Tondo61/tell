# How Tell was tested

This page explains the method. It holds no results: the repository is code only. Build the page (see the [README](../README.md)) and open **How it was tested** to see every number, with its margin.

## Data

Two leagues from the hackathon data: Game Changers NA 2025-26 and VCT Americas 2025. Series marked invalid by GRID are left out. Rounds that were rolled back and replayed are counted once. `npm run build` compares every game with the official scores, sides and rounds, and prints how many match.

## What counts as a setup

The first time a player uses one of ten placed devices in a defending round, up to 15 seconds after the barriers drop. The position is the player's, not the device's: the feed does not say where a device lands. Positions are grouped in 5 m squares.

## Is there a habit at all?

For each game, a player's three most used squares are taken from earlier games only, and so are the three most used squares of everyone else on that map and ability. Then we count how many of the game's setups each set catches. Margins come from resampling whole series.

## Player or team?

We take pairs of setups from two different series and ask how often they are in the same spot, against unrelated players on the same maps and abilities. There are three kinds of pair: same player on the same team, same player after changing team, and teammates on the same agent.

When most of a lineup moves together, its habits cannot be told apart from the team's. Those pairs are left out of the middle group.

## When is a single habit confirmed?

1. Take the first 70% of a player's games on a map with one ability. The most used square is the candidate. It needs at least 30% of those rounds, 15 early rounds, 10 later rounds and 2 later games.
2. Score that spot on the later games only.
3. Compare with other players by shuffling whole games, not rounds, because rounds in one game are alike.
4. Correct for the number of habits tested in that league (Benjamini-Hochberg, q at most 0.05) and ask for a lift of at least 15 points.
5. Repeat steps 2 to 4 in six ways: the original square, the grid moved half a square along x, along y and along both, and within 5 m and 7.5 m of the spot's center. The center comes from the early games only. **The habit must pass all six.**

Step 5 is there because a fixed grid can create a habit by accident: other players may stand just across the edge of the square.

**Levels on the page.** *Confirmed* passed all six. *Weak* was tested and did not. *Count only* was never tested, so it is a plain count. Attack-side setups and Operator use are always count only.

The margin of a habit is a Wilson interval widened for rounds in the same game being alike.

## What did not work

- **Guessing the attacked site from early actions.** The signals that looked good in older games did not hold up in newer ones. The idea was dropped.
- **Counting single rounds as independent.** It confirmed too many habits. Whole games are the unit now.
- **One fixed grid.** It also confirmed too many. The six ways replaced it.
- **A slip in the margins.** The correlation within a game was first computed with the wrong grouping. It was fixed, and no habit changed level.
- **Joining two teams with one name.** We did this for a short while, because the lineup was the same. The data says they are different teams, so they were separated again. No habit changed level.

## Limits

- Each single habit rests on a few later games. The margins are wide.
- The six ways reuse the same games. They show that a habit does not depend on the grid. They are not six separate confirmations.
- We did not test whether countering a habit wins rounds. The page gives no advice on that.
- VCT positions come once per second, against five times per second in Game Changers, so its squares are less exact.
- Players who change agent, role or team plan can drop a habit at any time.

## Teams and players

Teams and players are followed by ID, never by name. Two teams in the data share a name but have different IDs, and the data's README calls them different teams. They stay two teams here, with the year in the name. Two pairs of players also share a name but not an ID. They stay separate, with team and year. Numbers the feed adds to a team name are not shown.

## Operator

Counts only. A player "holds" one if it is in their loadout when the barriers drop. "Changes hands" compares two rounds in a row, on the same side of the same game, that both had one, and counts the pairs where nobody held it in both.

## Maps

Each map is drawn from the 2 m squares where players stood, turned so that attackers start at the bottom, and never mirrored. Plant areas are groups of real plant positions. The code only says in which order the letters A, B and C go. That order was written by hand, and checked once against a public list of map locations that is not part of the product.

## Data license and privacy

The [data license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md) forbids redistributing the data. The organizers [confirmed](https://cloud9.devpost.com/forum_topics/46150) that a public demo may show aggregate statistics. So:

- no data, positions or results are in this repository, or in its history;
- the page is built on the reader's machine from the official data;
- the page's own data file holds totals per 5 m square, with no games, rounds, times or exact positions;
- a hosted copy holds that file and the page, nothing else: [what is in it](HOSTING.md).

The rules were written before each new set of games was downloaded: [phase 1](phase1-protocol.md), [phase 2](phase2-protocol.md), [phase 3](phase3-protocol.md). [Phase 2b](phase2b-protocol.md) is a stricter second look at the phase 2 games, and [phase 4](phase4-protocol.md) holds the six ways of measuring.
