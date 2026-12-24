# Phase 2 protocol: do defensive setups repeat?

Written before any of this data was downloaded. The lead came from the MIBR series in phase 1, so it is tested on fresh data only.

**Data.** Every Game Changers NA series, 2025 and 2026 (189 series). None was used in phase 1. This is the league Cloud9 GC plays in. Same exclusions as before: invalid sessions, unfinished games, rolled-back rounds.

**Unit.** The first cast of each placed ability, per player and defending round, from the buy phase to 15 s. This is the definition used in phase 1, unchanged. The position is where the player stood, in 5 m squares.

**Test 1, all players together.** Before each game, using earlier games only (at least 10 rounds):
- personal: the player's three most used squares on that map with that ability;
- generic: the three most used squares of all other players.

The score is how often the next setups land in each set. The interval resamples whole series.

**Test 2, single habits.** For each player, map and ability, the first 70% of games define the habit: the most used square, if it holds at least 30% of at least 15 rounds. The later games test it (at least 10 rounds in 2 or more games). One-sided binomial test against the rate of other players in that square. Benjamini-Hochberg over all habits tested. A habit is **confirmed** at q <= 0.05 with a lift of at least 15 points.

**Sensitivity.** Test 1 again with the last cast before the barriers drop, because a player can pick a device up and place it again.

**Decision.** Go if both hold:
1. personal beats generic by at least 5 points and the 95% interval stays above 0;
2. at least 10 habits are confirmed, and they are at least a third of those tested.
