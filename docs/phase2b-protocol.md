# Phase 2b protocol: whose habit is it, and does it survive per-game statistics?

Written before these numbers were computed, but after phase 2. The same games are used again, so this is a stricter re-check and a breakdown, not a new confirmation.

**Same agent, map and side.** Every placed ability belongs to one agent and only defending rounds are used, so the "generic" group in phase 2 already is other players on the same agent, map and side.

**Player, team or agent.** Compare setups from two different series, same map and ability, and ask how often they fall in the same 5 m square. Four kinds of pair:
- same player, same team;
- same player, different team;
- same team, different player;
- different player, different team (the agent and map baseline).

Teams are GRID team IDs, so a renamed team stays the same team. Each kind is compared with the baseline on the same maps and abilities only. Intervals resample whole series. If the player keeps the habit after changing team, it is the player's. If a teammate on the same agent shows it, it is the team's.

A second view uses earlier games only: top three squares of the player, of other players on the same team, and of everyone else on that agent, scored on the same setups.

**Single habits, per game.** The unit is the game, not the round. For a habit scored in k later games, draw k games of other players on that map and ability (100,000 times) and count how often their share in that square is at least as high. Benjamini-Hochberg over all 26 habits; Holm is also reported. A habit survives at q <= 0.05 with a lift of at least 15 points, as before.

**Margins.** Rounds in a game are alike. The correlation within a game is estimated over all tested habits, the number of rounds is reduced to match, and the 95% interval uses that smaller number.
