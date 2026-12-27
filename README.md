# TeemoStillOpen

**Fearless Draft & Macro Scouting War Room — Because by Game 5, Teemo might actually be open.**

TeemoStillOpen is a visual, data-backed coaching product for League of Legends Best-of-5 Fearless Draft. It is a draft board, a series-level scouting desk and a replay lab — not a chatbot.

Built for the Cloud9 x JetBrains **Sky's The Limit 2026** hackathon, Category 2: LoL Macro Scouting & Draft Management. Formerly developed as DraftForge.

- **Live demo:** [https://teemostillopen.humanreplacer.com](https://teemostillopen.humanreplacer.com)
- **Public repository:** [https://github.com/davehelp/devpost-teemostillopen](https://github.com/davehelp/devpost-teemostillopen)

## What coaches get

1. **Fearless Draft Board & Draft Debt**
   - Interactive 20-step pro draft (Ban Phase 1 → Pick Phase 1 → Ban Phase 2 → Pick Phase 2)
   - Role-slot assignment, Blue/Red side swap, undo, reset, and keyboard shortcuts (`/` search, Ctrl/Cmd+Z undo)
   - 1-click series presets: Start Fresh Game 1, Jump to Game 3 Fearless, Jump to Game 4, Jump to Game 5 Silver Scrapes
   - Hard Fearless lockout: champions picked in earlier games are badged `G1`–`G4` and cannot be banned or picked
   - Remaining Comfort Pool gauges per player and role
   - Live win-rate estimator with a 20-step momentum sparkline, transparent factor cards with sample-size badges, and ranked next pick/ban recommendations
   - **Bo5 Draft Debt**: a 0–100 debt score per side (how much proven pool has been burned versus the games still owed in the Bo5), a **Pool Collapse Curve** for Games 1–5, per-player remaining pools, and actionable **Series Trap** callouts ("Force early to suffocate Games 4–5", "Protect for Games 4–5")

2. **Comfort Cliff Scouting** (official GRID starter dataset)
   - Pick any of the real pro LoL teams in the GRID starter data (Cloud9 Kia featured first) and compare two teams player by player
   - For each player of the recent active roster: **Top 3 comfort picks** vs **deep pool (picks 4+)**, games and win rate for each
   - **Cliff delta**: win-rate drop in percentage points from the Top 3 to picks 4+ (`null` when the deep-pool sample is under 3 games)
   - **Projected cliff game**: the first Bo5 game where Fearless lockouts from earlier games leave at most 2 of the player's Top 3 picks open on average, so 2 targeted bans can remove the rest of the comfort core
   - **Vulnerability**: critical / high / moderate / resilient

3. **Real Pro Series What-If Replay** (official GRID starter dataset)
   - Browse real valid pro LoL series (Cloud9 Kia series first), filter by team or event, or search
   - Inspect every game: blue/red sides, patch, winner, and the 10 real player champion picks
   - **Fork What-If from Game N**: opens the Fearless Draft board at the start of that game with every real pick from earlier games Fearless-locked, so coaches can test a different draft and see how the rest of the series changes

4. **Automated macro scouting dashboard**
   - Team selector, patch, side and series-stage filters (Games 1–2 vs Fearless Games 3–5)
   - Repeating pick/ban tendency matrix, Games 1–2 vs Games 3–5 champion-pool drop-off, quantified "How to Win" cards

5. **Exportable coach prep brief**
   - One-click Markdown or JSON export of the current Fearless series state and scouting summary

## Data sources

TeemoStillOpen works immediately with **zero API keys**.

| Badge | When it appears |
| --- | --- |
| `GRID Starter · … series · … games · … Cloud9 Kia` | The official GRID starter dataset metadata is present on the server. Comfort Cliff, What-If Replay and Draft Debt pools use real pro data. |
| `Sample Pro Dataset` | Default draft/scouting dataset. Bundled illustrative pro-meta data. Also the fallback for Comfort Cliff and Draft Debt when GRID data is missing. |
| `Live GRID API` | When `GRID_API_KEY` is set on the server and the GRID GraphQL load succeeds. |

### Official GRID starter dataset

The hackathon starter dataset (`cloud9esports/stl-hackathon-2026-grid-starter`) contains 745 pro LoL series. TeemoStillOpen only reads its 7 metadata CSV files (~5.3 MB) and keeps League of Legends rows for games that are finished and valid (`session_valid = True`): 728 series, 1,697 games, 16,970 player picks, including 53 Cloud9 Kia series.

```bash
npm run sync:grid-data   # downloads the 7 CSVs into .grid-data/ (or $GRID_DATA_DIR)
```

**GRID data is licensed for the hackathon and must never be committed.** `.grid-data/`, `*.zst` and `*.jsonl` are git-ignored. If the data directory is missing, the app does not crash: it falls back to the Sample Pro Dataset and the replay tab explains how to sync.

#### Optional judge access code (`GRID_JUDGE_CODE`)

The GRID starter dataset license allows public demos to show only small excerpts. A public deployment can therefore protect every `/api/grid/*` route behind a judge access code:

| `GRID_JUDGE_CODE` | Mode (`gridAccessMode`) | Behaviour |
| --- | --- | --- |
| unset or empty | `open` | Default for local development and for judges who clone the repo and run `npm run sync:grid-data`: no code needed. |
| set to a secret value | `judge-gated` | `/api/grid/*` (teams, comfort-cliff, series, series/{id}, signal-check) returns HTTP `401` unless the request carries the code in the `x-judge-code` header or the `?judge=` query parameter. Comparison is constant-time. |

In the UI, a judge-gated deployment shows a compact **Judge Access — Official GRID Dataset** bar and a lock badge; the public view keeps working on the Sample Pro Dataset. Judges can type the code in the bar or open the app with `?judge=<code>`: the code is kept in `sessionStorage` for that tab and removed from the address bar. `GET /api/status` reports `gridAccessMode` (`open`, `judge-gated` or `sample`) and `gridAuthorized`.

Set `GRID_JUDGE_CODE` only in the server environment. Never commit the real code.

### Empirical Signal Check (GRID Pro Games 3–5)

`GET /api/grid/signal-check` runs a deterministic check on the real GRID games: for every valid game from Game 3 onward, each team's *Comfort Reserve* is the number of its 5 players' Top 3 comfort picks not yet Fearless-locked by earlier games of the same series. It compares the win rate of teams with a strictly larger reserve (Comfort Reserve Advantage) against the others, with exact sample sizes. The result is shown as measured, even when the edge is small.

The GRID metadata tables list each player's champion per game but not bans, so replayed prior games have empty ban slots. Bans never create Fearless lockouts. Player roles are inferred from the champions each player played.

### GRID Esports adapter

A typed GraphQL adapter activates automatically when `GRID_API_KEY` is configured:

- Central Data: `https://api-op.grid.gg/central-data/graphql`
- Series State: `https://api-op.grid.gg/live-data-feed/series-state/graphql`
- Auth header: `x-api-key`

The key stays on the server. It is never exposed to the browser.

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/status` | `dataSource` (`grid-starter`, `grid-live` or `sample`), `gridStarterLoaded`, `gridAccessMode`, `gridAuthorized`, and counts (`teams`, `series`, `games`, `picks`, `cloud9Series`) |
| `GET /api/dataset` | Draft and scouting dataset, plus GRID champions missing from the bundled list |
| `GET /api/grid/teams?search=` | Pro LoL teams, Cloud9 Kia first |
| `GET /api/grid/comfort-cliff?teamId=47351` | Comfort Cliff analysis for a team |
| `GET /api/grid/series?teamId=47351&limit=25&event=&search=` | Real pro series list |
| `GET /api/grid/series/{seriesId}` | Game-by-game replay payload |
| `GET /api/grid/signal-check` | Empirical Signal Check on real GRID games from Game 3 onward |
| `GET /healthz` | Health check |

## Visual system

- Original geometric role icons for Top, Jungle, Mid, Bot and Support
- Color-coded champion badges (no splash art)
- Bespoke SVG win-rate sparkline, pool drop-off chart and pool collapse curve
- No Riot or team logos

Champion names are used descriptively so coaches can read a real draft board.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run sync:grid-data   # optional, enables real GRID analytics
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

```bash
npm run sync:grid-data  # fetch official GRID starter metadata into .grid-data/
npm run build           # production build
npm test                # Fearless lockout, win-rate, dataset, export, GRID analytics
npm run typecheck       # TypeScript
```

## Project layout

```
scripts/sync-grid-data.mjs   GRID starter metadata sync (git-ignored destination)
src/lib/grid-starter.ts      GRID CSV loader, Comfort Cliff, series list and replay
src/lib/draft/draftDebt.ts   Bo5 Draft Debt, Pool Collapse Curve, Series Traps (pure)
src/lib/draft/replayFork.ts  "Fork What-If from Game N" state builder
src/lib/draft/               Fearless lockout, 20-step order, series presets
src/lib/model/               Win-rate estimator, recommendations, scouting
src/lib/data/                Bundled sample pro dataset, champion role map
src/lib/grid/                Typed GRID GraphQL adapter
src/lib/export/              Markdown / JSON prep brief
src/components/              War-room UI
tests/                       Unit tests
```

## Methodology

The win-rate estimator is deterministic. It combines lane matchup deltas, team composition synergy, player comfort, Fearless pool-depth pressure and a small blue-side prior. Recommendations simulate the legal next action for every available champion and rank the resulting win-rate delta for the side on the clock.

Fearless rules follow competitive Bo5 practice: a champion **picked** in an earlier game is removed from the pool for both teams. Bans do not consume a champion for the rest of the series.

**Draft Debt (0–100)** = 100 × (0.55 × share of proven pool unavailable + 0.45 × share of Top 3 comfort picks unavailable) × (0.5 + 0.5 × games left / 5). Unavailable means Fearless-locked from earlier games or banned/picked in the current game. A proven pool is a player's Top 3 comfort picks plus any other champion played at least twice (GRID) or the sample comfort list.

## Hackathon notes

- Category 2 blueprint coverage: Fearless draft organizer **and** automated macro scouting
- `AI_SHOWCASE.md` is the workflow story for the Best AI-Powered Workflow Story bonus (WebStorm 2026.3.2 with the Junie AI coding agent).
- Demo path: open **Real Pro Series What-If Replay**, pick a Cloud9 Kia Bo5, fork from Game 3 or 4, read the **Draft Debt** meter and traps, then open **Comfort Cliff Scouting** to compare Cloud9 Kia with its opponent.

## Production build (standalone)

The production build uses Next.js `output: "standalone"`, which produces a self-contained Node.js server in `.next/standalone`.

```bash
npm run build
cp -R .next/static .next/standalone/.next/static
cp -R public .next/standalone/public
npm run sync:grid-data                     # or set GRID_DATA_DIR to the data folder
PORT=3000 HOSTNAME=127.0.0.1 node .next/standalone/server.js
curl -fsS http://127.0.0.1:3000/healthz
```

The standalone server also looks for `.grid-data/` two levels above its working directory, so a data folder at the project root is found automatically.

## License

Apache License 2.0. See [LICENSE](LICENSE). GRID data is covered by the hackathon data license and is not part of this repository.
