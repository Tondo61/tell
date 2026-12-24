# Phase 1 protocol (written before any signal was computed)

Question: does something a team does early in an attacking round tell us which site it will attack?

**Unit.** One attacking round of the team with a completed plant. The outcome is the plant site (nearest site callout to the planter). Rounds without a plant have no observed site. They are counted and reported, never guessed.

**Lead time.** Signals use only what happened in the first 25 s after the barriers drop, or before the round. A round is eligible only if the plant came at least 10 s after that cutoff (35 s or later). Otherwise the "signal" could be the attack itself.

**Exclusions.** Rounds rolled back or partly rewritten, sessions GRID marks invalid, unfinished games, rounds with no known site.

**Split, by date only.** Oldest 70% of series = discovery. Newest 30% = holdout. The holdout is opened once, after the list of signals is frozen to disk.
Secondary check: the same procedure inside the 2026 roster alone, because three of five players changed between November 2025 and February 2026.

**Signals.** Per map: zone of the first smoke, recon, flash and first ability of any kind; first ability of each agent by zone; zone and result of the first kill; two or more casters in a zone; no utility or no smoke by the cutoff; loadout bucket; Operator held; site and result of the previous attacking plant in the same half. Zones are callout super-regions (A, B, C, Mid, Attacker Side, Defender Side).
Pooled over maps: does the zone letter of the first smoke, recon, flash, kill or cast equal the plant site?

**Discovery.** At least 10 rounds with the signal. Two-sided Fisher exact test against the other eligible rounds on that map. Benjamini-Hochberg over every test run, keep q <= 0.10 and a lift of at least 15 points. A permutation null (site labels shuffled within each game) shows how many signals the same search finds in noise.

**Holdout.** One-sided Fisher exact test in the direction found, Holm correction over all frozen signals.
A signal is **strong** only if, in the holdout: Holm p < 0.05, at least 10 rounds, and lift of at least 15 points.

**Decision.** At least 3 strong map-specific signals: go on with Tell as designed. Fewer: stop and propose another path.

## Added after discovery, before opening the holdout

The date split landed exactly on the roster change (all discovery games are 2025, all holdout games are 2026). A third run searches and tests inside the June-November 2025 roster alone, so a failure can be read as either "no stable tells" or "the roster changed". Its test games are part of the main discovery set, so it is a diagnostic, not a second chance to pass. The decision rule above is unchanged and uses the main split.
