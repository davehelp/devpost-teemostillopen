import type { Role } from "@/lib/types";
import type { TeamPool } from "@/lib/draft/draftDebt";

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

export interface PoolChampionStat {
  championId: string;
  championName: string;
  games: number;
  wins: number;
  winRate: number;
}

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
  cliffDelta: number | null;
  comfortShare: number;
  projectedCliffGame: number;
  vulnerability: "critical" | "high" | "moderate" | "resilient";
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
  winner: "blue" | "red";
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
  repeatedChampions: string[];
}

export interface GridStatus {
  dataSource: "grid-starter" | "grid-live" | "sample";
  gridStarterLoaded: boolean;
  gridAccessMode?: "open" | "judge-gated" | "sample";
  gridAuthorized?: boolean;
  teams?: number;
  series?: number;
  games?: number;
  picks?: number;
  cloud9Series?: number;
}

export const CLOUD9_KIA_TEAM_ID = "47351";

export function formatDate(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function pct(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return Math.round(value * 100) + "%";
}
