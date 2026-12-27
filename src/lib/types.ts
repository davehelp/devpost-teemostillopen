export type Role = "top" | "jungle" | "mid" | "bot" | "support";
export type Side = "blue" | "red";
export type DamageType = "AD" | "AP" | "Mixed";
export type DraftActionType = "ban" | "pick";
export type SeriesStage = "all" | "early" | "fearless";
export type DataSourceKind = "sample" | "grid" | "grid-fallback";

export const ROLES: Role[] = ["top", "jungle", "mid", "bot", "support"];

export const ROLE_LABEL: Record<Role, string> = {
  top: "Top",
  jungle: "Jungle",
  mid: "Mid",
  bot: "Bot",
  support: "Support",
};

export interface Champion {
  id: string;
  name: string;
  short: string;
  roles: Role[];
  primaryRole: Role;
  damage: DamageType;
  tags: string[];
  scaling: number;
  early: number;
  engage: number;
  hue: number;
}

export interface ComfortPick {
  championId: string;
  games: number;
  winRate: number;
  priority: number;
}

export interface PlayerProfile {
  id: string;
  handle: string;
  role: Role;
  comfort: ComfortPick[];
}

export interface TeamMacro {
  firstDrakeMedianSec: number;
  heraldContestRate: number;
  visionPerMin: number;
  earlyAggression: number;
  scalingBias: number;
  notes: string;
}

export interface TeamProfile {
  id: string;
  name: string;
  short: string;
  accent: string;
  identity: string;
  players: PlayerProfile[];
  macro: TeamMacro;
}

export interface MatchupEdge {
  championId: string;
  opponentId: string;
  role: Role;
  delta: number;
  games: number;
}

export interface SynergyEdge {
  a: string;
  b: string;
  delta: number;
  games: number;
  note: string;
}

export interface GameRecord {
  id: string;
  patch: string;
  seriesId: string;
  gameNumber: 1 | 2 | 3 | 4 | 5;
  blueTeamId: string;
  redTeamId: string;
  winner: Side;
  bluePicks: Record<Role, string>;
  redPicks: Record<Role, string>;
  blueBans: string[];
  redBans: string[];
  firstDrakeSec: number;
  heraldTakenBy: Side | "none";
  goldDiff15Blue: number;
}

export interface SampleSize {
  n: number;
  label: string;
}

export interface DatasetMeta {
  source: DataSourceKind;
  sourceLabel: string;
  patchFocus: string;
  patches: string[];
  generatedAt: string;
  disclaimer: string;
  gridDetail?: string;
}

export interface StudioDataset {
  meta: DatasetMeta;
  champions: Champion[];
  teams: TeamProfile[];
  matchups: MatchupEdge[];
  synergies: SynergyEdge[];
  games: GameRecord[];
}

export interface DraftSlotAction {
  step: number;
  side: Side;
  type: DraftActionType;
  championId: string;
  role?: Role;
}

export interface CompletedGame {
  gameNumber: 1 | 2 | 3 | 4 | 5;
  blueTeamId: string;
  redTeamId: string;
  bluePicks: string[];
  redPicks: string[];
  blueBans: string[];
  redBans: string[];
}

export interface SeriesDraftState {
  blueTeamId: string;
  redTeamId: string;
  gameNumber: 1 | 2 | 3 | 4 | 5;
  completedGames: CompletedGame[];
  actions: DraftSlotAction[];
  roleByChampion: Record<string, Role>;
}

export interface FactorScore {
  id: "lane" | "synergy" | "comfort" | "fearless" | "side";
  label: string;
  blue: number;
  red: number;
  delta: number;
  sample: SampleSize;
  summary: string;
}

export interface WinRateSnapshot {
  step: number;
  blueWinRate: number;
  redWinRate: number;
  factors: FactorScore[];
  label: string;
}

export interface Recommendation {
  championId: string;
  type: DraftActionType;
  winRateDelta: number;
  rationale: string;
  sample: SampleSize;
}

export interface ComfortGauge {
  playerId: string;
  handle: string;
  role: Role;
  remaining: number;
  total: number;
  lockedOut: string[];
  remainingIds: string[];
  pinched: boolean;
}

export interface ChampionTendency {
  championId: string;
  presence: number;
  winRate: number;
  pickRate: number;
  banRate: number;
  blindPickRate: number;
  targetBanRate: number;
  games: number;
  picks: number;
  bans: number;
  wins: number;
}

export interface RolePoolDropoff {
  role: Role;
  earlyUnique: number;
  fearlessUnique: number;
  earlyComfortRate: number;
  fearlessComfortRate: number;
  earlyGames: number;
  fearlessGames: number;
  dropoff: number;
  cliff: boolean;
  pocketPicks: string[];
}

export interface HowToWinCard {
  id: string;
  title: string;
  metric: string;
  sample: SampleSize;
  detail: string;
  checklist: string[];
}
