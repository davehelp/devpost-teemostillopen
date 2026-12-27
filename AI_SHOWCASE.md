# AI Showcase — TeemoStillOpen workflow story

## Project

- **Name:** TeemoStillOpen (developed earlier in the hackathon as DraftForge)
- **Hackathon:** Cloud9 x JetBrains: Sky's The Limit 2026
- **Category:** 2 — LoL Macro Scouting & Draft Management
- **One-line product:** Visual Fearless draft organizer and automated macro scouting studio for coaching staff.

## Tools used

- [x] JetBrains IDE: **WebStorm 2026.3.2** (All Products Pack license from the hackathon)
- [ ] JetBrains Air: not used in this session
- [x] AI Coding Agent Junie: used inside WebStorm (JetBrains AI Ultimate license from the hackathon)
- [ ] Other JetBrains tools: none

## 1. Starting point

The Cloud9 brief for Category 2 asks for a coaching platform that speeds up pre-match preparation, including a modular draft organizer that supports Fearless Draft rules. Before this WebStorm session, the project (then called DraftForge) already had a working MVP: a 20-step Bo5 draft board, Fearless lockouts (`G1`–`G4` badges), comfort-pool gauges, a live win-rate estimate, macro scouting views and a Markdown/JSON prep brief, with 12 unit tests.

The source was copied to the Windows desktop at `WebstormProjects/draftforge-studio` with its git history, and opened in WebStorm 2026.3.2. On that machine, `npm ci`, `npm test` (12/12) and `npm run build` passed, and the 6 Fearless lockout tests were run on their own and passed.

## 2. How the JetBrains IDE was used

- Opened the project in WebStorm, which created the `.idea` project files (`.idea/teemostillopen.iml (originally draftforge-studio.iml)`, `modules.xml`, `vcs.xml`). These are committed as evidence; the personal `.idea/workspace.xml` stays ignored by `.idea/.gitignore`.
- Used WebStorm's Git integration to review Junie's changes as diffs before accepting them.
- Ran the test suite and the production build to verify each step.

## 3. How Junie was used

Junie ran one session in WebStorm on 24 December 2026, from about 10:47 to 11:07 (Paris time). The prompts below are the exact prompts sent to Junie.

1. **Fearless edge-case tests**
   > Add unit tests in tests/fearless.test.ts for these Fearless edge cases: undoing a pick in the current game makes that champion selectable again; a champion banned in an earlier game but never picked stays available in Games 3-5; after Game 5 is committed no champion picked in Games 1-5 can be selected. Do not change production code unless a test reveals a real bug, and run npm test.

   Junie added the tests, and the Game 5 test exposed a real bug: Game 5 could not be committed (`Series is already on Game 5`). Junie fixed it so Game 5 can be locked, the finished Game 5 board stays visible, and the series moves to a "Series complete" state with undo, reset, side swap and role assignment disabled.

2. **Accessible lock explanation**
   > In the draft board champion grid, when a champion is Fearless-locked with a G1-G4 badge, add an accessible tooltip and aria-label saying "Picked in Game N, locked by Fearless". Keep the existing styling and run npm test and npm run build.

   Locked badges now show a hover/focus tooltip and an `aria-label`. Locked buttons stay keyboard-focusable (`aria-disabled` instead of `disabled`) but ignore clicks.

3. **Keyboard shortcuts**
   > Add keyboard shortcuts to the DraftForge draft room: Ctrl+Z (Cmd+Z on macOS) triggers the existing undo action, and "/" focuses the champion search input. Ignore shortcuts while typing in an input, and show the shortcuts in the button tooltips.

   Junie added guarded shortcuts scoped to the loaded draft room, ignored inside inputs and editable elements, with the shortcuts shown in the Undo and search tooltips, plus tests.

4. **Rules review, no edits**
   > Review src/lib/draft/fearless.ts, engine.ts and presets.ts against Fearless Draft rules: only champions picked in earlier games are locked for both teams, bans never lock. List any inconsistencies or untested behaviors. Do not edit files.

5. **Save the findings**
   > can you store all this findings in a thinker.md file

   The review is saved in [`thinker.md`](thinker.md).

After the session, the suite had grown from 12 to 42 passing tests.

## 4. How JetBrains Air was used

Not used in this session.

## 5. Human decisions that stayed with the team

- The Fearless rule itself: only champions **picked** in earlier games are locked for both teams; bans never lock a champion for later games.
- Which Junie tasks to run, and in which order.
- Reviewing Junie's findings in `thinker.md` against the code, and deciding which ones to fix:
  - **Confirmed and fixed:** after Game 5 is committed, the pool footnote still said "Available now: N champions".
  - **Confirmed and fixed:** the "Fearless Pool Depth Pressure" factor counted current-game bans and picks, so it could move in Game 1 while its summary said pressure was idle.
  - **Confirmed and fixed:** the "Jump to Game 4" preset kept the Game 1 Blue team on Blue side, while normal advancement swaps sides after each game, so Game 4 should start with the Game 1 Red team on Blue side.
- Keeping the live "Remaining comfort pool" gauges counting current-game usage, because coaches want to see what is left right now, while the Fearless pressure factor now uses earlier games only.

## 6. What got faster or clearer

- Junie wrote edge-case tests and, because the prompt allowed production changes only for real bugs, found and fixed the Game 5 completion bug in the same step.
- The accessibility tooltip and the keyboard shortcuts, with their tests, were each done in one prompt.
- The read-only review produced a written list of inconsistencies that became the next fix list.

## 7. What did not work

- The Game 5 edge-case test could not pass without a production change, because the engine refused to commit Game 5.
- Junie's review found three issues that its own earlier changes had not addressed (completed-series availability text, Fearless pressure including current-game actions, Game 4 preset sides). They were fixed afterwards, with three new tests, bringing the suite to 45 passing tests.

## 8. Evidence

- [`thinker.md`](thinker.md): Junie's Fearless review findings.
- `.idea/`: WebStorm project files.
- Git history: the commit that adds the Junie changes, the review fixes, `.idea`, `thinker.md` and this file.
- Tests: `tests/fearless.test.ts`, `tests/champion-badge.test.ts`, `tests/draft-shortcuts.test.ts`.

## 9. Reproducible setup

```bash
npm install
npm test
npm run build
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Open the folder in WebStorm to use the committed `.idea` project.

## 10. Closing

WebStorm and Junie turned a working MVP into a better-tested coaching tool in one short session: Junie added Fearless edge-case tests, fixed the Game 5 completion bug those tests exposed, added accessible lock explanations and keyboard shortcuts, and wrote a rules review. The review was then checked by hand, and the three confirmed issues were fixed and covered by tests. The coaching rules, the choice of tasks and the final review stayed human decisions.

## 11. TeemoStillOpen rebrand and official GRID starter dataset

Later in the hackathon the project was renamed **TeemoStillOpen** and upgraded to the official GRID starter dataset (`cloud9esports/stl-hackathon-2026-grid-starter`). The work was done with an AI coding assistant on a Linux build machine, then verified with the same checks used in WebStorm:

- `npm run sync:grid-data` downloads only the 7 metadata CSV files (~5.3 MB) into `.grid-data/`, which is git-ignored together with `*.zst` and `*.jsonl`, following the starter repository rule that GRID data must never be committed.
- `src/lib/grid-starter.ts` keeps only League of Legends games that are finished and valid, and falls back to the Sample Pro Dataset when the data folder is missing.
- New coach-facing analytics: **Comfort Cliff Scouting** (Top 3 comfort picks vs picks 4+, cliff delta, projected cliff game, vulnerability), **Bo5 Draft Debt & Series Traps** (debt score, Pool Collapse Curve, trap callouts) and **Real Pro Series What-If Replay** with **Fork What-If from Game N**.
- Unit tests cover the CSV loader, the missing-data fallback, Comfort Cliff, Draft Debt and the replay/fork logic, alongside the existing Fearless tests.

Human decisions: the name TeemoStillOpen, the choice of the official starter dataset instead of the GRID "Professional Teams" access tier, and keeping all GRID files out of git.
