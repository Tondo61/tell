# Phase 4 protocol: do the habits survive a different way of measuring?

Written and committed before any of these numbers were computed.

**Why.** Tell groups positions in 5 m squares. On one confirmed habit, other players often use the square right next to it, and the page did not count them. The edge of a square may be creating habits, or hiding what others do.

## Identities, settled first

Only what IDs prove is joined.

- One team appears under two team IDs with the same name. All five players of the first ID also play under the second. The two IDs are joined. Before this, those players counted as having changed team, which was wrong.
- Two pairs of players share a name but have different player IDs. IDs do not prove they are the same person. They stay apart and the page tells them apart.
- Where the feed adds a number to a team name, or gives a player a placeholder name, the ID does not change. Only the label on the page does.

**A new team must really be new.** When a whole lineup moves to another organization, its habits cannot be separated from the team's. A pair of games counts as "same player, new team" only when the team is different and the two lineups share at most two of five players, counting the player.

## Single habits

The candidates stay the ones already chosen in phases 2b and 3 (first 70% of games, original squares). No new candidate can enter. This check can only remove habits.

The habit's center is the average position of the player's early setups inside the original square. Later games are then scored in six ways:

1. the original square;
2. the grid moved 2.5 m along x;
3. the grid moved 2.5 m along y;
4. the grid moved 2.5 m along both (moving it the other way gives the same grids);
5. within 5 m of the center;
6. within 7.5 m of the center.

For a moved grid, the square is the one that holds the center. Other players are counted in exactly the same way each time.

Each way repeats the full test: whole games shuffled 100,000 times, correction for all habits tested in that league, q at most 0.05 and a lift of at least 15 points. **A habit stays confirmed only if it passes all six.** Everything else that was tested becomes weak.

## The three numbers at the top of the page

Repeated for both leagues with the four grids, and with "same spot" meaning at most 5 m and at most 7.5 m apart. Margins come from resampling series.

The sentence "habits follow the player, not the team" stays only if, in Game Changers NA and in all six ways:

- the margin for "same player, new team" is above zero; and
- the margin for "same player, new team" minus "teammate, same agent" is above zero.

If the teammate margin is above zero in any way, the page must say that teammates share a little.

The "three usual squares" result is repeated with the four grids and reported.

## What the page will show

Whatever the result, tested habits will be shown by distance: rounds within 5 m of the center, for the player and for others, with the 7.5 m numbers beside them. This removes the edge of a square from the main number.

## Correction, after the results

The two team IDs were joined for the first run. The data's README says they are two different teams with one name, so they were separated and everything was run again. No habit changed level and the sentence at the top of the page still meets the rule above. Nothing else in this protocol changed.
