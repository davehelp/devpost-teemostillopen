import fs from "node:fs";
import path from "node:path";
import { SAMPLE_CHAMPIONS } from "./data/champions";
import { SAMPLE_TEAMS } from "./data/teams";
import { CHAMPION_ROLE, FLEX_ROLES, championIdFromName } from "./data/championRoles";
import type { Champion, Role, Side } from "./types";
import { ROLES } from "./types";
import {
  teamPoolFromProfile,
  type PoolChampionStat,
  type PoolPlayer,
  type TeamPool,
} from "./draft/draftDebt";

export { computeDraftDebt, teamPoolFromProfile } from "./draft/draftDebt";
export type { DraftDebtReport, TeamPool, PoolPlayer, PoolChampionStat } from "./draft/draftDebt";

/**
 * Official GRID starter dataset analytics (Sky's The Limit 2026, Cloud9 x
 * JetBrains hackathon). Reads the 7 metadata CSVs synced by
 * "npm run sync:grid-data" into GRID_DATA_DIR (default .grid-data/, git-ignored).
 *
 * Lean by design for a 512 MB server: each CSV is parsed once, only League of
 * Legends rows for valid, finished games are kept, and the raw text is released.
 * If the data directory is missing the module reports "not loaded" and callers
 * fall back to the Sample Pro Dataset.
 */

export const CLOUD9_KIA_TEAM_ID = "47351";

const GRID_FILES = [
  "meta/teams.csv",
  "meta/players.csv",
  "meta/characters.csv",
  "meta/tournaments.csv",
  "meta/games.csv",
  "meta/rosters.csv",
  "lol/series.csv",
] as const;

type Row = Record<string, string>;

export function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") field += char;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  const header = rows.shift();
  if (!header) return [];
  const keys = header.map((key) => key.trim().replace(/^\uFEFF/, ""));
  return rows
    .filter((cells) => cells.length > 1 || (cells.length === 1 && cells[0] !== ""))
    .map((cells) => {
      const record: Row = {};
      keys.forEach((key, index) => {
        record[key] = cells[index] ?? "";
      });
      return record;
    });
}

export function resolveGridDataDir(): string | null {
  const candidates: string[] = [];
  if (process.env.GRID_DATA_DIR) {
    // An explicit GRID_DATA_DIR is authoritative: no silent fallback to other folders.
    const dir = process.env.GRID_DATA_DIR;
    return GRID_FILES.every((file) => fs.existsSync(path.join(dir, file))) ? dir : null;
  }
  const cwd = process.cwd();
  candidates.push(path.join(cwd, ".grid-data"));
  // Standalone server started from .next/standalone
  candidates.push(path.resolve(cwd, "..", "..", ".grid-data"));
  candidates.push(path.resolve(cwd, "..", "stl-hackathon-2026-grid-starter"));
  for (const dir of candidates) {
    if (GRID_FILES.every((file) => fs.existsSync(path.join(dir, file)))) return dir;
  }
  return null;
}

interface GridGame {
  seriesId: string;
  gameId: string;
  gameNumber: number;
  patch: string;
  startedAt: string;
  winnerTeamId: string;
  blueTeamId: string;
  redTeamId: string;
}

interface GridPick {
  gameId: string;
  teamId: string;
  side: Side;
  playerId: string;
  playerName: string;
  championId: string;
  championName: string;
}

interface GridSeriesInfo {
  seriesId: string;
  event: string;
  stage: string;
  scheduledStart: string;
  label: string;
}

interface PlayerChampionCount {
  games: number;
  wins: number;
  roles: Partial<Record<Role, number>>;
}

interface GridIndex {
  dir: string;
  teams: Map<string, { teamId: string; name: string; otherNames: string; events: string[]; seriesCount: number; lastSeen: string }>;
  series: Map<string, GridSeriesInfo>;
  games: Map<string, GridGame>;
  gamesBySeries: Map<string, GridGame[]>;
  picksByGame: Map<string, GridPick[]>;
  picksByPlayer: Map<string, GridPick[]>;
  championNames: Map<string, string>;
  championIds: Map<string, string>;
  validSeriesIds: Set<string>;
  counts: { teams: number; series: number; games: number; picks: number; cloud9Series: number };
  championPickGames: Map<string, number>;
  roleCache: Map<string, Map<string, Role>>;
}

let cached: GridIndex | null | undefined;
let cachedDirKey: string | null = null;

export function resetGridStarterCache(): void {
  cached = undefined;
  cachedDirKey = null;
}

function readRows(dir: string, file: string): Row[] {
  return parseCsv(fs.readFileSync(path.join(dir, file), "utf8"));
}

const SAMPLE_ID_BY_NAME = new Map(SAMPLE_CHAMPIONS.map((champion) => [champion.name.toLowerCase(), champion.id]));

function championId(name: string): string {
  return SAMPLE_ID_BY_NAME.get(name.toLowerCase()) ?? championIdFromName(name);
}

function buildIndex(dir: string): GridIndex {
  const teamRows = readRows(dir, "meta/teams.csv").filter((row) => row.title === "lol");
  const seriesRows = readRows(dir, "lol/series.csv");
  const gameRows = readRows(dir, "meta/games.csv").filter(
    (row) => row.title === "lol" && row.session_valid === "True" && row.finished === "True",
  );
  const rosterRows = readRows(dir, "meta/rosters.csv").filter((row) => row.title === "lol");

  const teams: GridIndex["teams"] = new Map();
  for (const row of teamRows) {
    teams.set(row.team_id, {
      teamId: row.team_id,
      name: row.name.trim(),
      otherNames: row.other_names ?? "",
      events: (row.events ?? "").split(";").map((event) => event.trim()).filter(Boolean),
      seriesCount: Number(row.series_count) || 0,
      lastSeen: row.last_seen ?? "",
    });
  }

  const series: GridIndex["series"] = new Map();
  for (const row of seriesRows) {
    series.set(row.series_id, {
      seriesId: row.series_id,
      event: row.event ?? "",
      stage: row.stage ?? "",
      scheduledStart: row.scheduled_start ?? "",
      label: row.teams ?? "",
    });
  }

  const games: GridIndex["games"] = new Map();
  const gamesBySeries: GridIndex["gamesBySeries"] = new Map();
  for (const row of gameRows) {
    const team1Side: Side = row.team1_side === "red" ? "red" : "blue";
    const game: GridGame = {
      seriesId: row.series_id,
      gameId: row.game_id,
      gameNumber: Number(row.game_number) || 1,
      patch: row.patch ?? "",
      startedAt: row.started_at ?? "",
      winnerTeamId: row.winner_team_id ?? "",
      blueTeamId: team1Side === "blue" ? row.team1_id : row.team2_id,
      redTeamId: team1Side === "blue" ? row.team2_id : row.team1_id,
    };
    games.set(game.gameId, game);
    const list = gamesBySeries.get(game.seriesId) ?? [];
    list.push(game);
    gamesBySeries.set(game.seriesId, list);
  }
  for (const list of gamesBySeries.values()) list.sort((a, b) => a.gameNumber - b.gameNumber);

  const picksByGame: GridIndex["picksByGame"] = new Map();
  const picksByPlayer: GridIndex["picksByPlayer"] = new Map();
  const championNames = new Map<string, string>();
  const championIds = new Map<string, string>();
  const championPickGames = new Map<string, number>();
  let picks = 0;
  for (const row of rosterRows) {
    if (row.participation_status && row.participation_status !== "active") continue;
    const game = games.get(row.game_id);
    if (!game) continue;
    const name = (row.character_name ?? "").trim();
    if (!name) continue;
    const id = championId(name);
    championNames.set(id, name);
    championIds.set(name, id);
    const pick: GridPick = {
      gameId: row.game_id,
      teamId: row.team_id,
      side: row.side === "red" ? "red" : "blue",
      playerId: row.player_id,
      playerName: (row.player_name ?? "").trim(),
      championId: id,
      championName: name,
    };
    picks++;
    const gameList = picksByGame.get(pick.gameId) ?? [];
    gameList.push(pick);
    picksByGame.set(pick.gameId, gameList);
    const playerList = picksByPlayer.get(pick.playerId) ?? [];
    playerList.push(pick);
    picksByPlayer.set(pick.playerId, playerList);
    championPickGames.set(id, (championPickGames.get(id) ?? 0) + 1);
  }

  const validSeriesIds = new Set(gamesBySeries.keys());
  let cloud9Series = 0;
  for (const [seriesId, list] of gamesBySeries) {
    if (list.some((game) => game.blueTeamId === CLOUD9_KIA_TEAM_ID || game.redTeamId === CLOUD9_KIA_TEAM_ID)) cloud9Series++;
    void seriesId;
  }
  const activeTeams = new Set<string>();
  for (const game of games.values()) {
    activeTeams.add(game.blueTeamId);
    activeTeams.add(game.redTeamId);
  }

  return {
    dir,
    teams,
    series,
    games,
    gamesBySeries,
    picksByGame,
    picksByPlayer,
    championNames,
    championIds,
    validSeriesIds,
    counts: {
      teams: [...activeTeams].filter((id) => teams.has(id)).length,
      series: validSeriesIds.size,
      games: games.size,
      picks,
      cloud9Series,
    },
    championPickGames,
    roleCache: new Map(),
  };
}

function loadIndex(): GridIndex | null {
  const dir = resolveGridDataDir();
  const key = dir ? dir + ":" + GRID_FILES.map((file) => fs.statSync(path.join(dir, file)).mtimeMs).join(",") : null;
  if (cached !== undefined && key === cachedDirKey) return cached;
  cachedDirKey = key;
  if (!dir) {
    cached = null;
    return null;
  }
  try {
    cached = buildIndex(dir);
  } catch {
    cached = null;
  }
  return cached;
}

export function isGridStarterLoaded(): boolean {
  return loadIndex() !== null;
}

export interface GridStarterStatus {
  loaded: boolean;
  dir: string | null;
  counts: { teams: number; series: number; games: number; picks: number; cloud9Series: number } | null;
}

export function getGridStarterStatus(): GridStarterStatus {
  const index = loadIndex();
  if (!index) return { loaded: false, dir: null, counts: null };
  return { loaded: true, dir: index.dir, counts: { ...index.counts } };
}

function teamName(index: GridIndex, teamId: string): string {
  return index.teams.get(teamId)?.name ?? "Team " + teamId;
}

function seriesDate(index: GridIndex, seriesId: string): string {
  const info = index.series.get(seriesId);
  if (info?.scheduledStart) return info.scheduledStart;
  return index.gamesBySeries.get(seriesId)?.[0]?.startedAt ?? "";
}

// ---------------------------------------------------------------- roles

function championRoleVotes(pick: GridPick): Partial<Record<Role, number>> {
  const votes: Partial<Record<Role, number>> = {};
  const flex = FLEX_ROLES[pick.championName];
  const primary = CHAMPION_ROLE[pick.championName];
  if (flex) {
    for (const role of flex) votes[role] = (votes[role] ?? 0) + 1 / flex.length;
  } else if (primary) {
    votes[primary] = 1;
  }
  return votes;
}

/** Assigns one role per player of a team from the champions they played for it. */
function teamPlayerRoles(index: GridIndex, teamId: string): Map<string, Role> {
  const hit = index.roleCache.get(teamId);
  if (hit) return hit;
  const scores = new Map<string, Partial<Record<Role, number>>>();
  const games = new Map<string, number>();
  for (const list of index.picksByGame.values()) {
    for (const pick of list) {
      if (pick.teamId !== teamId) continue;
      const entry = scores.get(pick.playerId) ?? {};
      const votes = championRoleVotes(pick);
      for (const role of ROLES) if (votes[role]) entry[role] = (entry[role] ?? 0) + (votes[role] ?? 0);
      scores.set(pick.playerId, entry);
      games.set(pick.playerId, (games.get(pick.playerId) ?? 0) + 1);
    }
  }
  // Greedy unique assignment: strongest (player, role) affinities first.
  const pairs: Array<{ playerId: string; role: Role; score: number }> = [];
  for (const [playerId, entry] of scores) {
    for (const role of ROLES) pairs.push({ playerId, role, score: (entry[role] ?? 0) / Math.max(1, games.get(playerId) ?? 1) });
  }
  pairs.sort((a, b) => b.score - a.score || (games.get(b.playerId) ?? 0) - (games.get(a.playerId) ?? 0));
  const result = new Map<string, Role>();
  const usedRoles = new Set<Role>();
  for (const pair of pairs) {
    if (result.has(pair.playerId) || usedRoles.has(pair.role)) continue;
    result.set(pair.playerId, pair.role);
    usedRoles.add(pair.role);
  }
  for (const playerId of scores.keys()) {
    if (result.has(playerId)) continue;
    const entry = scores.get(playerId) ?? {};
    const best = [...ROLES].sort((a, b) => (entry[b] ?? 0) - (entry[a] ?? 0))[0];
    result.set(playerId, best);
  }
  index.roleCache.set(teamId, result);
  return result;
}

// ---------------------------------------------------------------- teams

export interface GridTeamSummary {
  teamId: string;
  name: string;
  otherNames: string;
  events: string[];
  seriesCount: number;
  validSeries: number;
  validGames: number;
  lastPlayed: string;
  featured: boolean;
}

export function listGridTeams(search?: string): GridTeamSummary[] {
  const index = loadIndex();
  if (!index) return [];
  const stats = new Map<string, { series: Set<string>; games: number; last: string }>();
  for (const game of index.games.values()) {
    for (const teamId of [game.blueTeamId, game.redTeamId]) {
      const entry = stats.get(teamId) ?? { series: new Set<string>(), games: 0, last: "" };
      entry.series.add(game.seriesId);
      entry.games++;
      const date = seriesDate(index, game.seriesId);
      if (date > entry.last) entry.last = date;
      stats.set(teamId, entry);
    }
  }
  const needle = (search ?? "").trim().toLowerCase();
  const list: GridTeamSummary[] = [];
  for (const team of index.teams.values()) {
    const stat = stats.get(team.teamId);
    if (!stat) continue;
    if (needle && !(team.name + " " + team.otherNames).toLowerCase().includes(needle)) continue;
    list.push({
      teamId: team.teamId,
      name: team.name,
      otherNames: team.otherNames,
      events: team.events,
      seriesCount: team.seriesCount,
      validSeries: stat.series.size,
      validGames: stat.games,
      lastPlayed: stat.last,
      featured: team.teamId === CLOUD9_KIA_TEAM_ID,
    });
  }
  list.sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return b.validSeries - a.validSeries || a.name.localeCompare(b.name);
  });
  return list;
}

// ---------------------------------------------------------------- comfort cliff

export type Vulnerability = "critical" | "high" | "moderate" | "resilient";

export interface PlayerComfortCliff {
  playerId: string;
  handle: string;
  role: Role;
  games: number;
  wins: number;
  winRate: number;
  distinctChampions: number;
  top3: PoolChampionStat[];
  deepPool: PoolChampionStat[];
  top3Games: number;
  deepGames: number;
  top3WinRate: number | null;
  deepWinRate: number | null;
  /** Win-rate drop in percentage points from Top 3 to picks 4+, null when the deep sample is too small. */
  cliffDelta: number | null;
  /** Share of this player's games played on Top 3 comfort picks. */
  comfortShare: number;
  projectedCliffGame: number;
  vulnerability: Vulnerability;
  note: string;
}

export interface TeamComfortCliff {
  source: "grid-starter" | "sample";
  teamId: string;
  teamName: string;
  rosterBasis: string;
  players: PlayerComfortCliff[];
  pool: TeamPool;
}

const MIN_DEEP_GAMES = 3;

function rate(wins: number, games: number): number {
  return games ? Math.round((wins / games) * 1000) / 1000 : 0;
}

function championPickRate(index: GridIndex | null, championId: string, fallbackGames: number): number {
  if (!index) return Math.min(0.6, fallbackGames / 60);
  return (index.championPickGames.get(championId) ?? 0) / Math.max(1, index.games.size);
}

/**
 * Earliest Bo5 game where Fearless lockouts from earlier games plus 2 targeted
 * bans are expected to remove every Top 3 comfort pick of the player.
 */
export function projectCliffGame(top3: PoolChampionStat[], pickRateOf: (championId: string) => number): number {
  if (top3.length === 0) return 1;
  for (let game = 1; game <= 5; game++) {
    let expectedLeft = 0;
    for (const champion of top3) {
      const taken = Math.min(0.95, pickRateOf(champion.championId));
      expectedLeft += Math.pow(1 - taken, game - 1);
    }
    // Each earlier game also tends to consume one of the player's own comfort picks.
    expectedLeft = Math.min(expectedLeft, Math.max(0, top3.length - 0.6 * (game - 1)));
    if (expectedLeft - 2 < 0.5) return game;
  }
  return 5;
}


/**
 * Empirical projection: average number of the player's Top 3 comfort picks still
 * open at the start of each Bo5 game, measured across every valid series the
 * player appeared in (Fearless lockouts from earlier games). The cliff game is
 * the first game where at most 2 Top 3 picks remain on average, because 2
 * targeted bans can then remove the rest of the comfort core.
 */
function empiricalCliffGame(index: GridIndex, playerId: string, top3: PoolChampionStat[]): number | null {
  if (top3.length === 0) return 1;
  const seriesIds = new Set<string>();
  for (const pick of index.picksByPlayer.get(playerId) ?? []) {
    const game = index.games.get(pick.gameId);
    if (game) seriesIds.add(game.seriesId);
  }
  if (seriesIds.size === 0) return null;
  const sums = [0, 0, 0, 0, 0];
  const counts = [0, 0, 0, 0, 0];
  for (const seriesId of seriesIds) {
    const games = index.gamesBySeries.get(seriesId) ?? [];
    const maxGame = games.reduce((max, game) => Math.max(max, game.gameNumber), 0);
    for (let gameNumber = 1; gameNumber <= Math.min(5, maxGame + 1); gameNumber++) {
      const prior = new Set<string>();
      for (const game of games) {
        if (game.gameNumber >= gameNumber) continue;
        for (const pick of index.picksByGame.get(game.gameId) ?? []) prior.add(pick.championId);
      }
      sums[gameNumber - 1] += top3.filter((champion) => !prior.has(champion.championId)).length;
      counts[gameNumber - 1]++;
    }
  }
  const average: number[] = [];
  for (let i = 0; i < 5; i++) {
    if (counts[i] > 0) average.push(sums[i] / counts[i]);
    else if (average.length >= 2) average.push(Math.max(0, average[average.length - 1] - (average[average.length - 2] - average[average.length - 1])));
    else if (average.length === 1) average.push(Math.max(0, average[0] - 0.8));
    else average.push(top3.length);
  }
  for (let game = 1; game <= 5; game++) {
    if (average[game - 1] <= 2) return game;
  }
  return 5;
}

function vulnerabilityOf(cliffDelta: number | null, projected: number, deepCount: number): Vulnerability {
  const delta = cliffDelta ?? 0;
  if (deepCount === 0) return "critical";
  if ((projected <= 2 && delta >= 10) || delta >= 25 || projected === 1) return "critical";
  if (projected <= 2 || delta >= 15) return "high";
  if (projected <= 3 || delta >= 6) return "moderate";
  return "resilient";
}

function buildPlayerCliff(
  playerId: string,
  handle: string,
  role: Role,
  counts: Map<string, PlayerChampionCount>,
  nameOf: (championId: string) => string,
  pickRateOf: (championId: string) => number,
  projectionOverride?: number,
): PlayerComfortCliff {
  const pool: PoolChampionStat[] = [...counts.entries()]
    .map(([championId, count]) => ({
      championId,
      championName: nameOf(championId),
      games: count.games,
      wins: count.wins,
      winRate: rate(count.wins, count.games),
    }))
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate || a.championName.localeCompare(b.championName));
  const top3 = pool.slice(0, 3);
  const deepPool = pool.slice(3);
  const games = pool.reduce((sum, entry) => sum + entry.games, 0);
  const wins = pool.reduce((sum, entry) => sum + entry.wins, 0);
  const top3Games = top3.reduce((sum, entry) => sum + entry.games, 0);
  const top3Wins = top3.reduce((sum, entry) => sum + entry.wins, 0);
  const deepGames = deepPool.reduce((sum, entry) => sum + entry.games, 0);
  const deepWins = deepPool.reduce((sum, entry) => sum + entry.wins, 0);
  const top3WinRate = top3Games ? rate(top3Wins, top3Games) : null;
  const deepWinRate = deepGames ? rate(deepWins, deepGames) : null;
  const cliffDelta =
    deepGames >= MIN_DEEP_GAMES && top3WinRate !== null && deepWinRate !== null
      ? Math.round((top3WinRate - deepWinRate) * 1000) / 10
      : null;
  const projectedCliffGame = projectionOverride ?? projectCliffGame(top3, pickRateOf);
  const vulnerability = vulnerabilityOf(cliffDelta, projectedCliffGame, deepPool.length);
  const note =
    cliffDelta === null
      ? "Deep-pool sample under " + MIN_DEEP_GAMES + " games: win-rate drop not scored."
      : cliffDelta >= 10
        ? "Wins " + cliffDelta.toFixed(1) + " pts less often outside the Top 3 comfort picks."
        : cliffDelta <= -10
          ? "Holds up outside the Top 3 (" + Math.abs(cliffDelta).toFixed(1) + " pts better on deep picks)."
          : "Stable across comfort and deep picks.";
  return {
    playerId,
    handle,
    role,
    games,
    wins,
    winRate: rate(wins, games),
    distinctChampions: pool.length,
    top3,
    deepPool,
    top3Games,
    deepGames,
    top3WinRate,
    deepWinRate,
    cliffDelta,
    comfortShare: games ? Math.round((top3Games / games) * 1000) / 1000 : 0,
    projectedCliffGame,
    vulnerability,
    note,
  };
}

function roleOrder(role: Role): number {
  return ROLES.indexOf(role);
}

/** Recent active roster: players on the team in its latest event, ranked by games in that event then recency. */
function activeRoster(index: GridIndex, teamId: string): { playerIds: string[]; basis: string } {
  const teamSeries = [...index.gamesBySeries.entries()]
    .filter(([, list]) => list.some((game) => game.blueTeamId === teamId || game.redTeamId === teamId))
    .map(([seriesId]) => seriesId)
    .sort((a, b) => seriesDate(index, b).localeCompare(seriesDate(index, a)));
  if (teamSeries.length === 0) return { playerIds: [], basis: "No valid series" };
  const latestEvent = index.series.get(teamSeries[0])?.event ?? "";
  const eventSeries = new Set(teamSeries.filter((seriesId) => (index.series.get(seriesId)?.event ?? "") === latestEvent));
  const tally = new Map<string, { eventGames: number; lastDate: string; totalGames: number }>();
  for (const seriesId of teamSeries) {
    for (const game of index.gamesBySeries.get(seriesId) ?? []) {
      for (const pick of index.picksByGame.get(game.gameId) ?? []) {
        if (pick.teamId !== teamId) continue;
        const entry = tally.get(pick.playerId) ?? { eventGames: 0, lastDate: "", totalGames: 0 };
        entry.totalGames++;
        if (eventSeries.has(seriesId)) entry.eventGames++;
        const date = seriesDate(index, seriesId);
        if (date > entry.lastDate) entry.lastDate = date;
        tally.set(pick.playerId, entry);
      }
    }
  }
  const ranked = [...tally.entries()].sort(
    (a, b) => b[1].eventGames - a[1].eventGames || b[1].lastDate.localeCompare(a[1].lastDate) || b[1].totalGames - a[1].totalGames,
  );
  const inEvent = ranked.filter(([, entry]) => entry.eventGames > 0);
  const chosen = (inEvent.length >= 5 ? inEvent : ranked).slice(0, 5).map(([playerId]) => playerId);
  return { playerIds: chosen, basis: latestEvent ? "Active roster from " + latestEvent : "Most recent roster" };
}

function sampleComfortCliff(teamId: string): TeamComfortCliff | null {
  const normalized = teamId.toLowerCase();
  const team =
    SAMPLE_TEAMS.find((entry) => entry.id === teamId) ??
    (teamId === CLOUD9_KIA_TEAM_ID || normalized.includes("cloud9") ? SAMPLE_TEAMS[0] : undefined) ??
    SAMPLE_TEAMS.find((entry) => entry.name.toLowerCase() === normalized);
  if (!team) return null;
  const pool = teamPoolFromProfile(team);
  const players = pool.players.map((player) => {
    const counts = new Map<string, PlayerChampionCount>();
    for (const champion of player.pool) {
      counts.set(champion.championId, { games: champion.games, wins: champion.wins, roles: {} });
    }
    return buildPlayerCliff(
      player.playerId,
      player.handle,
      player.role,
      counts,
      (id) => SAMPLE_CHAMPIONS.find((champion) => champion.id === id)?.name ?? id,
      (id) => championPickRate(null, id, counts.get(id)?.games ?? 0),
    );
  });
  return {
    source: "sample",
    teamId: team.id,
    teamName: team.name,
    rosterBasis: "Sample Pro Dataset comfort profiles (GRID starter data not loaded)",
    players,
    pool,
  };
}

export function getTeamComfortCliff(teamId: string = CLOUD9_KIA_TEAM_ID): TeamComfortCliff | null {
  const index = loadIndex();
  if (!index) return sampleComfortCliff(teamId);
  const team = index.teams.get(teamId);
  if (!team) return null;
  const roster = activeRoster(index, teamId);
  const roles = teamPlayerRoles(index, teamId);
  const players: PlayerComfortCliff[] = roster.playerIds.map((playerId) => {
    const picks = index.picksByPlayer.get(playerId) ?? [];
    const counts = new Map<string, PlayerChampionCount>();
    let handle = "";
    for (const pick of picks) {
      handle = pick.playerName || handle;
      const game = index.games.get(pick.gameId);
      if (!game) continue;
      const entry = counts.get(pick.championId) ?? { games: 0, wins: 0, roles: {} };
      entry.games++;
      if (game.winnerTeamId === pick.teamId) entry.wins++;
      counts.set(pick.championId, entry);
    }
    return buildPlayerCliff(
      playerId,
      handle || "Player " + playerId,
      roles.get(playerId) ?? "mid",
      counts,
      (id) => index.championNames.get(id) ?? id,
      (id) => championPickRate(index, id, 0),
      empiricalCliffGame(
        index,
        playerId,
        [...counts.entries()]
          .map(([championId, count]) => ({ championId, championName: championId, games: count.games, wins: count.wins, winRate: rate(count.wins, count.games) }))
          .sort((a, b) => b.games - a.games || b.winRate - a.winRate || a.championName.localeCompare(b.championName))
          .slice(0, 3),
      ) ?? undefined,
    );
  });
  players.sort((a, b) => roleOrder(a.role) - roleOrder(b.role));
  const pool: TeamPool = {
    teamId,
    teamName: team.name,
    source: "grid-starter",
    players: players.map<PoolPlayer>((player) => ({
      playerId: player.playerId,
      handle: player.handle,
      role: player.role,
      // Proven pool: champions played at least twice, plus the Top 3 comfort picks.
      pool: [...player.top3, ...player.deepPool.filter((entry) => entry.games >= 2)],
    })),
  };
  return {
    source: "grid-starter",
    teamId,
    teamName: team.name,
    rosterBasis: roster.basis,
    players,
    pool,
  };
}

// ---------------------------------------------------------------- series replay

export interface ProSeriesSummary {
  seriesId: string;
  event: string;
  stage: string;
  date: string;
  team1: { teamId: string; name: string; wins: number };
  team2: { teamId: string; name: string; wins: number };
  score: string;
  winnerTeamId: string | null;
  gameCount: number;
  format: "Bo1" | "Bo3" | "Bo5";
  patches: string[];
  featuresCloud9: boolean;
}

export interface ListProSeriesOptions {
  teamId?: string;
  event?: string;
  search?: string;
  limit?: number;
  offset?: number;
  /** Put Cloud9 Kia series first (default true when no teamId filter is given). */
  featureCloud9?: boolean;
}

export interface ReplayPick {
  playerId: string;
  playerName: string;
  role: Role;
  championId: string;
  championName: string;
}

export interface ReplayGame {
  gameNumber: number;
  patch: string;
  blueTeamId: string;
  redTeamId: string;
  blueTeamName: string;
  redTeamName: string;
  winner: Side;
  winnerTeamName: string;
  bluePicks: ReplayPick[];
  redPicks: ReplayPick[];
}

export interface ProSeriesReplay {
  source: "grid-starter";
  seriesId: string;
  event: string;
  stage: string;
  date: string;
  gameCount: number;
  format: "Bo1" | "Bo3" | "Bo5";
  score: string;
  teams: Array<{ teamId: string; name: string; wins: number }>;
  winnerTeamId: string | null;
  patches: string[];
  games: ReplayGame[];
  /** Fearless check: champions picked in more than one game of the series. */
  repeatedChampions: string[];
}

function summarizeSeries(index: GridIndex, seriesId: string): ProSeriesSummary | null {
  const games = index.gamesBySeries.get(seriesId);
  if (!games || games.length === 0) return null;
  const first = games[0];
  const ids = [first.blueTeamId, first.redTeamId];
  const wins = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const game of games) wins.set(game.winnerTeamId, (wins.get(game.winnerTeamId) ?? 0) + 1);
  const info = index.series.get(seriesId);
  const [a, b] = ids;
  const winsA = wins.get(a) ?? 0;
  const winsB = wins.get(b) ?? 0;
  const maxGames = games.length;
  const format: ProSeriesSummary["format"] = maxGames >= 4 || winsA >= 3 || winsB >= 3 ? "Bo5" : maxGames >= 2 || winsA === 2 || winsB === 2 ? "Bo3" : "Bo1";
  return {
    seriesId,
    event: info?.event ?? "",
    stage: info?.stage ?? "",
    date: seriesDate(index, seriesId),
    team1: { teamId: a, name: teamName(index, a), wins: winsA },
    team2: { teamId: b, name: teamName(index, b), wins: winsB },
    score: winsA + "–" + winsB,
    winnerTeamId: winsA === winsB ? null : winsA > winsB ? a : b,
    gameCount: games.length,
    format,
    patches: [...new Set(games.map((game) => game.patch).filter(Boolean))],
    featuresCloud9: ids.includes(CLOUD9_KIA_TEAM_ID),
  };
}

export function listProSeries(options: ListProSeriesOptions = {}): { total: number; series: ProSeriesSummary[] } {
  const index = loadIndex();
  if (!index) return { total: 0, series: [] };
  const needle = (options.search ?? "").trim().toLowerCase();
  const eventNeedle = (options.event ?? "").trim().toLowerCase();
  let list: ProSeriesSummary[] = [];
  for (const seriesId of index.gamesBySeries.keys()) {
    const summary = summarizeSeries(index, seriesId);
    if (!summary) continue;
    if (options.teamId && summary.team1.teamId !== options.teamId && summary.team2.teamId !== options.teamId) continue;
    if (eventNeedle && !summary.event.toLowerCase().includes(eventNeedle)) continue;
    if (
      needle &&
      !(summary.team1.name + " " + summary.team2.name + " " + summary.event + " " + summary.stage).toLowerCase().includes(needle)
    ) {
      continue;
    }
    list.push(summary);
  }
  const feature = options.featureCloud9 ?? !options.teamId;
  list.sort((a, b) => {
    if (feature && a.featuresCloud9 !== b.featuresCloud9) return a.featuresCloud9 ? -1 : 1;
    return b.date.localeCompare(a.date);
  });
  const total = list.length;
  const offset = Math.max(0, options.offset ?? 0);
  const limit = Math.min(200, Math.max(1, options.limit ?? 25));
  list = list.slice(offset, offset + limit);
  return { total, series: list };
}

function orderPicks(index: GridIndex, picks: GridPick[], teamId: string): ReplayPick[] {
  const roles = teamPlayerRoles(index, teamId);
  return picks
    .filter((pick) => pick.teamId === teamId)
    .map((pick) => ({
      playerId: pick.playerId,
      playerName: pick.playerName,
      role: roles.get(pick.playerId) ?? CHAMPION_ROLE[pick.championName] ?? "mid",
      championId: pick.championId,
      championName: pick.championName,
    }))
    .sort((a, b) => roleOrder(a.role) - roleOrder(b.role));
}

export function getProSeriesReplay(seriesId: string): ProSeriesReplay | null {
  const index = loadIndex();
  if (!index) return null;
  const summary = summarizeSeries(index, seriesId);
  const games = index.gamesBySeries.get(seriesId);
  if (!summary || !games) return null;
  const seen = new Map<string, number>();
  const repeated = new Set<string>();
  const replayGames: ReplayGame[] = games.map((game) => {
    const picks = index.picksByGame.get(game.gameId) ?? [];
    for (const pick of picks) {
      const previous = seen.get(pick.championId);
      if (previous !== undefined && previous !== game.gameNumber) repeated.add(pick.championName);
      else if (previous === undefined) seen.set(pick.championId, game.gameNumber);
    }
    const winner: Side = game.winnerTeamId === game.redTeamId ? "red" : "blue";
    return {
      gameNumber: game.gameNumber,
      patch: game.patch,
      blueTeamId: game.blueTeamId,
      redTeamId: game.redTeamId,
      blueTeamName: teamName(index, game.blueTeamId),
      redTeamName: teamName(index, game.redTeamId),
      winner,
      winnerTeamName: teamName(index, game.winnerTeamId),
      bluePicks: orderPicks(index, picks, game.blueTeamId),
      redPicks: orderPicks(index, picks, game.redTeamId),
    };
  });
  return {
    source: "grid-starter",
    seriesId,
    event: summary.event,
    stage: summary.stage,
    date: summary.date,
    gameCount: summary.gameCount,
    format: summary.format,
    score: summary.score,
    teams: [summary.team1, summary.team2],
    winnerTeamId: summary.winnerTeamId,
    patches: summary.patches,
    games: replayGames,
    repeatedChampions: [...repeated],
  };
}

// ---------------------------------------------------------------- champions

const ROLE_DEFAULTS: Record<Role, { damage: Champion["damage"]; scaling: number; early: number; engage: number }> = {
  top: { damage: "AD", scaling: 0.55, early: 0.55, engage: 0.5 },
  jungle: { damage: "AD", scaling: 0.5, early: 0.6, engage: 0.65 },
  mid: { damage: "AP", scaling: 0.6, early: 0.5, engage: 0.4 },
  bot: { damage: "AD", scaling: 0.7, early: 0.5, engage: 0.25 },
  support: { damage: "AP", scaling: 0.55, early: 0.55, engage: 0.6 },
};

function shortName(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "");
  return letters.slice(0, 3).toUpperCase() || "???";
}

/** GRID champions missing from the bundled champion list, with neutral tactical priors. */
export function getGridChampionCatalog(): Champion[] {
  const index = loadIndex();
  if (!index) return [];
  const known = new Set(SAMPLE_CHAMPIONS.map((champion) => champion.id));
  const extra: Champion[] = [];
  const names = [...index.championNames.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  let hueIndex = 0;
  for (const [id, name] of names) {
    hueIndex++;
    if (known.has(id)) continue;
    const role = CHAMPION_ROLE[name] ?? "mid";
    const defaults = ROLE_DEFAULTS[role];
    extra.push({
      id,
      name,
      short: shortName(name),
      roles: FLEX_ROLES[name] ?? [role],
      primaryRole: role,
      damage: defaults.damage,
      tags: ["grid"],
      scaling: defaults.scaling,
      early: defaults.early,
      engage: defaults.engage,
      hue: (hueIndex * 47) % 360,
    });
  }
  return extra;
}

export function listGridEvents(): string[] {
  const index = loadIndex();
  if (!index) return [];
  const events = new Set<string>();
  for (const seriesId of index.gamesBySeries.keys()) {
    const event = index.series.get(seriesId)?.event;
    if (event) events.add(event);
  }
  return [...events].sort();
}

// ---------------------------------------------------------------- empirical signal check

export interface SignalCheckBucket {
  teamGames: number;
  wins: number;
  winRate: number | null;
}

export interface EmpiricalSignalCheck {
  source: "grid-starter" | "sample";
  loaded: boolean;
  definition: string;
  gamesConsidered: number;
  seriesConsidered: number;
  decidedGames: number;
  decidedSeries: number;
  tiedGames: number;
  advantage: SignalCheckBucket;
  disadvantage: SignalCheckBucket;
  byGameNumber: Array<{ gameNumber: number; decidedGames: number; advantageWins: number; advantageWinRate: number | null; tiedGames: number }>;
  verdict: string;
}

const SIGNAL_DEFINITION =
  "For every valid pro game from Game 3 onward, each team's Comfort Reserve is the number of its 5 players' Top 3 comfort picks " +
  "(most-played champions in the dataset) not yet Fearless-locked by picks in earlier games of the same series. " +
  "A team holds a Comfort Reserve Advantage when its reserve is strictly larger than the opponent's.";

function pct1(wins: number, n: number): number | null {
  return n ? Math.round((wins / n) * 1000) / 10 : null;
}

/** Deterministic empirical check over real GRID games (Game 3+). Returns loaded=false when GRID data is missing. */
export function computeEmpiricalSignalCheck(): EmpiricalSignalCheck {
  const index = loadIndex();
  const empty: EmpiricalSignalCheck = {
    source: "sample",
    loaded: false,
    definition: SIGNAL_DEFINITION,
    gamesConsidered: 0,
    seriesConsidered: 0,
    decidedGames: 0,
    decidedSeries: 0,
    tiedGames: 0,
    advantage: { teamGames: 0, wins: 0, winRate: null },
    disadvantage: { teamGames: 0, wins: 0, winRate: null },
    byGameNumber: [],
    verdict: "GRID starter dataset not loaded.",
  };
  if (!index) return empty;

  // Player Top 3 comfort picks, ranked exactly like Comfort Cliff (games, then win rate, then name).
  const top3ByPlayer = new Map<string, string[]>();
  for (const [playerId, picks] of index.picksByPlayer) {
    const counts = new Map<string, { games: number; wins: number }>();
    for (const pick of picks) {
      const game = index.games.get(pick.gameId);
      const entry = counts.get(pick.championId) ?? { games: 0, wins: 0 };
      entry.games++;
      if (game && game.winnerTeamId === pick.teamId) entry.wins++;
      counts.set(pick.championId, entry);
    }
    const ranked = [...counts.entries()].sort(
      (a, b) =>
        b[1].games - a[1].games ||
        b[1].wins / b[1].games - a[1].wins / a[1].games ||
        (index.championNames.get(a[0]) ?? a[0]).localeCompare(index.championNames.get(b[0]) ?? b[0]),
    );
    top3ByPlayer.set(playerId, ranked.slice(0, 3).map(([championId]) => championId));
  }

  let gamesConsidered = 0;
  let decidedGames = 0;
  let tiedGames = 0;
  let advantageWins = 0;
  const seriesConsidered = new Set<string>();
  const decidedSeries = new Set<string>();
  const perGame = new Map<number, { decidedGames: number; advantageWins: number; tiedGames: number }>();

  for (const [seriesId, list] of index.gamesBySeries) {
    for (const game of list) {
      if (game.gameNumber < 3) continue;
      gamesConsidered++;
      seriesConsidered.add(seriesId);
      const locked = new Set<string>();
      for (const prior of list) {
        if (prior.gameNumber >= game.gameNumber) continue;
        for (const pick of index.picksByGame.get(prior.gameId) ?? []) locked.add(pick.championId);
      }
      const reserve = new Map<string, number>();
      for (const pick of index.picksByGame.get(game.gameId) ?? []) {
        let count = reserve.get(pick.teamId) ?? 0;
        for (const championId of top3ByPlayer.get(pick.playerId) ?? []) if (!locked.has(championId)) count++;
        reserve.set(pick.teamId, count);
      }
      const blue = reserve.get(game.blueTeamId) ?? 0;
      const red = reserve.get(game.redTeamId) ?? 0;
      const bucket = perGame.get(game.gameNumber) ?? { decidedGames: 0, advantageWins: 0, tiedGames: 0 };
      perGame.set(game.gameNumber, bucket);
      if (blue === red) {
        tiedGames++;
        bucket.tiedGames++;
        continue;
      }
      const advantageTeam = blue > red ? game.blueTeamId : game.redTeamId;
      decidedGames++;
      decidedSeries.add(seriesId);
      bucket.decidedGames++;
      if (game.winnerTeamId === advantageTeam) {
        advantageWins++;
        bucket.advantageWins++;
      }
    }
  }

  const advantageRate = pct1(advantageWins, decidedGames);
  const disadvantageWins = decidedGames - advantageWins;
  const verdict =
    decidedGames === 0
      ? "No decided Game 3+ comparisons in the dataset."
      : Math.abs((advantageRate ?? 50) - 50) < 3
        ? "Comfort reserve alone is close to a coin flip in Games 3–5: the edge is small, so Draft Debt should be read together with matchups, side and execution."
        : (advantageRate ?? 0) > 50
          ? "Teams holding more remaining Top 3 comfort picks won more often in Games 3–5."
          : "Teams holding more remaining Top 3 comfort picks did not win more often in Games 3–5.";

  return {
    source: "grid-starter",
    loaded: true,
    definition: SIGNAL_DEFINITION,
    gamesConsidered,
    seriesConsidered: seriesConsidered.size,
    decidedGames,
    decidedSeries: decidedSeries.size,
    tiedGames,
    advantage: { teamGames: decidedGames, wins: advantageWins, winRate: advantageRate },
    disadvantage: { teamGames: decidedGames, wins: disadvantageWins, winRate: pct1(disadvantageWins, decidedGames) },
    byGameNumber: [...perGame.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([gameNumber, bucket]) => ({
        gameNumber,
        decidedGames: bucket.decidedGames,
        advantageWins: bucket.advantageWins,
        advantageWinRate: pct1(bucket.advantageWins, bucket.decidedGames),
        tiedGames: bucket.tiedGames,
      })),
    verdict,
  };
}
