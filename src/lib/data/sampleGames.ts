import { SAMPLE_CHAMPIONS } from "./champions";
import { createRng, pickWeighted } from "./rng";
import { SAMPLE_TEAMS } from "./teams";
import type { GameRecord, Role, Side, TeamProfile } from "../types";
import { ROLES } from "../types";

const PATCHES = ["16.21", "16.22", "16.23"] as const;

const SERIES_PLAN: Array<{
  id: string;
  patch: string;
  blueId: string;
  redId: string;
  games: number;
}> = [
  { id: "c9-nth-a", patch: "16.23", blueId: "cloud9", redId: "north-circuit", games: 5 },
  { id: "c9-hbk-a", patch: "16.23", blueId: "harbor-kings", redId: "cloud9", games: 4 },
  { id: "c9-irv-a", patch: "16.22", blueId: "cloud9", redId: "iron-vale", games: 5 },
  { id: "nth-hbk-a", patch: "16.22", blueId: "north-circuit", redId: "harbor-kings", games: 3 },
  { id: "hbk-irv-a", patch: "16.22", blueId: "iron-vale", redId: "harbor-kings", games: 4 },
  { id: "nth-irv-a", patch: "16.21", blueId: "north-circuit", redId: "iron-vale", games: 5 },
  { id: "c9-nth-b", patch: "16.21", blueId: "north-circuit", redId: "cloud9", games: 4 },
  { id: "c9-hbk-b", patch: "16.21", blueId: "cloud9", redId: "harbor-kings", games: 3 },
  { id: "c9-irv-b", patch: "16.23", blueId: "iron-vale", redId: "cloud9", games: 5 },
  { id: "hbk-nth-b", patch: "16.23", blueId: "harbor-kings", redId: "north-circuit", games: 3 },
];

function teamById(id: string): TeamProfile {
  const team = SAMPLE_TEAMS.find((entry) => entry.id === id);
  if (!team) throw new Error(`Unknown team ${id}`);
  return team;
}

function comfortWeight(team: TeamProfile, role: Role, championId: string, fearless: boolean): number {
  const player = team.players.find((entry) => entry.role === role);
  const comfort = player?.comfort.find((entry) => entry.championId === championId);
  if (!comfort) {
    const champ = SAMPLE_CHAMPIONS.find((entry) => entry.id === championId);
    if (!champ || !champ.roles.includes(role)) return 0.01;
    return fearless ? 0.42 : 0.04;
  }
  return comfort.priority * (fearless ? 1.15 : 3.4) + comfort.winRate * 0.35;
}

function chooseChampion(
  rng: () => number,
  team: TeamProfile,
  role: Role,
  unavailable: Set<string>,
  fearless: boolean,
): string {
  const pool = SAMPLE_CHAMPIONS.filter(
    (champion) => champion.roles.includes(role) && !unavailable.has(champion.id),
  );
  if (pool.length === 0) {
    const fallback = SAMPLE_CHAMPIONS.find((champion) => !unavailable.has(champion.id));
    if (!fallback) throw new Error("Champion pool exhausted");
    return fallback.id;
  }
  return pickWeighted(rng, pool, (champion) => comfortWeight(team, role, champion.id, fearless)).id;
}

function chooseBans(
  rng: () => number,
  banner: TeamProfile,
  opponent: TeamProfile,
  unavailable: Set<string>,
  count: number,
  fearless: boolean,
): string[] {
  const bans: string[] = [];
  const localUnavailable = new Set(unavailable);
  for (let i = 0; i < count; i += 1) {
    const targets = SAMPLE_CHAMPIONS.filter((champion) => !localUnavailable.has(champion.id));
    const chosen = pickWeighted(rng, targets, (champion) => {
      const oppComfort = opponent.players
        .flatMap((player) => player.comfort)
        .find((entry) => entry.championId === champion.id);
      const selfComfort = banner.players
        .flatMap((player) => player.comfort)
        .find((entry) => entry.championId === champion.id);
      const threat = oppComfort ? oppComfort.priority * 1.4 : 0.15;
      const protect = selfComfort && !fearless ? 0.05 : 0;
      return threat + protect + rng() * 0.08;
    });
    bans.push(chosen.id);
    localUnavailable.add(chosen.id);
  }
  return bans;
}

function roleMap(ids: string[]): Record<Role, string> {
  const map = {} as Record<Role, string>;
  ROLES.forEach((role, index) => {
    map[role] = ids[index];
  });
  return map;
}

export function buildSampleGames(): GameRecord[] {
  const rng = createRng(20261223);
  const games: GameRecord[] = [];

  for (const series of SERIES_PLAN) {
    const fearlessLocked = new Set<string>();
    let blueId = series.blueId;
    let redId = series.redId;

    for (let gameNumber = 1; gameNumber <= series.games; gameNumber += 1) {
      if (gameNumber > 1 && gameNumber % 2 === 0) {
        const swap = blueId;
        blueId = redId;
        redId = swap;
      }

      const fearless = gameNumber >= 3;
      const unavailable = new Set(fearlessLocked);
      const blue = teamById(blueId);
      const red = teamById(redId);

      const remaining = SAMPLE_CHAMPIONS.filter((champion) => !unavailable.has(champion.id)).length;
      const banBudget = Math.max(0, Math.min(5, remaining - 10));
      const blueBans = chooseBans(rng, blue, red, unavailable, Math.min(5, banBudget), fearless);
      blueBans.forEach((id) => unavailable.add(id));
      const redBanCount = Math.max(0, Math.min(5, SAMPLE_CHAMPIONS.filter((champion) => !unavailable.has(champion.id)).length - 10));
      const redBans = chooseBans(rng, red, blue, unavailable, redBanCount, fearless);
      redBans.forEach((id) => unavailable.add(id));

      const bluePicks: string[] = [];
      const redPicks: string[] = [];
      for (const role of ROLES) {
        const bluePick = chooseChampion(rng, blue, role, unavailable, fearless);
        unavailable.add(bluePick);
        bluePicks.push(bluePick);
        const redPick = chooseChampion(rng, red, role, unavailable, fearless);
        unavailable.add(redPick);
        redPicks.push(redPick);
      }

      bluePicks.forEach((id) => fearlessLocked.add(id));
      redPicks.forEach((id) => fearlessLocked.add(id));

      const bluePower =
        blue.macro.earlyAggression * 0.3 +
        blue.macro.scalingBias * 0.3 +
        (blueId === "cloud9" ? 0.08 : 0) +
        rng() * 0.35;
      const redPower =
        red.macro.earlyAggression * 0.3 +
        red.macro.scalingBias * 0.3 +
        (redId === "cloud9" ? 0.08 : 0) +
        rng() * 0.35 +
        0.02;
      const winner: Side = bluePower >= redPower ? "blue" : "red";
      const goldDiff15Blue = Math.round((bluePower - redPower) * 1800 + (rng() - 0.5) * 400);
      const firstDrakeSec = Math.round(
        360 +
          (1 - (winner === "blue" ? blue.macro.earlyAggression : red.macro.earlyAggression)) * 90 +
          rng() * 40,
      );
      const heraldRoll = rng();
      const heraldTakenBy: Side | "none" =
        heraldRoll < 0.12 ? "none" : heraldRoll < 0.12 + (blue.macro.heraldContestRate / 2) ? "blue" : "red";

      games.push({
        id: `${series.id}-g${gameNumber}`,
        patch: series.patch,
        seriesId: series.id,
        gameNumber: gameNumber as GameRecord["gameNumber"],
        blueTeamId: blueId,
        redTeamId: redId,
        winner,
        bluePicks: roleMap(bluePicks),
        redPicks: roleMap(redPicks),
        blueBans,
        redBans,
        firstDrakeSec,
        heraldTakenBy,
        goldDiff15Blue,
      });
    }
  }

  return games;
}

export const SAMPLE_PATCHES = [...PATCHES];
