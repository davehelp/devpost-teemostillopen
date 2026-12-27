# Fearless Draft review findings

## Findings

- **Core lockout rule is implemented correctly for normal active games:** `src/lib/draft/fearless.ts:15-22` combines both teams' committed picks and ignores bans. Current-game bans still make champions unavailable for that game only.
- **Availability can be misleading after a draft finishes:** `isChampionSelectable` and `availableChampions` do not check whether another action is possible, although `applyAction` rejects actions after Game 5. The UI can therefore report champions as “Available now” when none can be selected (`src/lib/draft/fearless.ts:31-35`, `src/lib/draft/engine.ts:26-33,122-128`, `src/components/DraftForgeApp.tsx:415-417`).
- **Fearless pressure includes current-game bans and picks:** `remainingComfortGauges` combines them with prior-game lockouts, and the win-rate model calls the result Fearless pressure—even in Game 1, whose summary says pressure is idle (`src/lib/draft/fearless.ts:46-67`, `src/lib/model/winrate.ts:164-183`). This does not create cross-game ban lockouts, but the metric and label are misleading.
- **Game 4 preset side history differs from normal advancement:** `applyPreset` assigns Game 3's blue team as the current blue team, whereas committing Game 3 swaps sides (`src/lib/draft/presets.ts:100-109`, `src/lib/draft/engine.ts:111-117`). This does not change lockouts because they apply to both teams.

## Untested behaviors

- Rejection of earlier picks on **both teams' pick turns**: the test named “pick or ban” exercises only the initial ban turn (`tests/fearless.test.ts:41-44`).
- Actually picking a previously banned, never-picked champion in a later game; existing tests check availability but do not perform that pick.
- Current-game ban availability after undo/reset, and Fearless lockouts after swapping sides.
- Unused-champion availability after draft/series completion, and the distinction between current-game unavailability and Fearless pressure.
- Preset side continuity and `G5` badge behavior after final commit.

These are findings from the previous review; no files were edited or tests run during that review. The preceding implementation session reported 42 tests passing.