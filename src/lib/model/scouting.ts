import type {
  ChampionTendency,
  GameRecord,
  HowToWinCard,
  Role,
  RolePoolDropoff,
  SeriesStage,
  Side,
  StudioDataset,
  TeamProfile,
} from "../types";
import { ROLES } from "../types";

export interface ScoutFilters {
  teamId: string;
  patch: string | "all";
  side: Side | "all";
  stage: SeriesStage;
}

function teamGames(dataset: StudioDataset, filters: ScoutFilters): GameRecord[] {
  return dataset.games.filter((game) => {
    const involved = game.blueTeamId === filters.teamId || game.redTeamId === filters.teamId;
    if (!involved) return false;
    if (filters.patch !== "all" && game.patch !== filters.patch) return false;
    if (filters.stage === "early" && game.gameNumber > 2) return false;
    if (filters.stage === "fearless" && game.gameNumber < 3) return false;
    if (filters.side !== "all") {
      const teamSide: Side = game.blueTeamId === filters.teamId ? "blue" : "red";
      if (teamSide !== filters.side) return false;
    }
    return true;
  });
}

function picksOf(game: GameRecord, teamId: string): string[] {
  const picks = game.blueTeamId === teamId ? game.bluePicks : game.redPicks;
  return ROLES.map((role) => picks[role]);
}

function bansOf(game: GameRecord, teamId: string): string[] {
  return game.blueTeamId === teamId ? game.blueBans : game.redBans;
}

function opponentBans(game: GameRecord, teamId: string): string[] {
  return game.blueTeamId === teamId ? game.redBans : game.blueBans;
}

function teamWon(game: GameRecord, teamId: string): boolean {
  const side: Side = game.blueTeamId === teamId ? "blue" : "red";
  return game.winner === side;
}

export function championTendencies(dataset: StudioDataset, filters: ScoutFilters): ChampionTendency[] {
  const games = teamGames(dataset, filters);
  const n = games.length;
  const rows = new Map<string, ChampionTendency>();

  const ensure = (championId: string): ChampionTendency => {
    const existing = rows.get(championId);
    if (existing) return existing;
    const created: ChampionTendency = {
      championId,
      presence: 0,
      winRate: 0,
      pickRate: 0,
      banRate: 0,
      blindPickRate: 0,
      targetBanRate: 0,
      games: n,
      picks: 0,
      bans: 0,
      wins: 0,
    };
    rows.set(championId, created);
    return created;
  };

  for (const game of games) {
    const picks = picksOf(game, filters.teamId);
    const bans = bansOf(game, filters.teamId);
    const targeted = opponentBans(game, filters.teamId);
    const won = teamWon(game, filters.teamId);

    picks.forEach((championId, index) => {
      const row = ensure(championId);
      row.picks += 1;
      if (won) row.wins += 1;
      if (index <= 1) row.blindPickRate += 1;
    });
    bans.forEach((championId) => {
      ensure(championId).bans += 1;
    });
    targeted.forEach((championId) => {
      ensure(championId).targetBanRate += 1;
    });
  }

  return [...rows.values()]
    .map((row) => {
      const presenceCount = row.picks + row.bans;
      return {
        ...row,
        games: n,
        presence: n === 0 ? 0 : presenceCount / n,
        pickRate: n === 0 ? 0 : row.picks / n,
        banRate: n === 0 ? 0 : row.bans / n,
        winRate: row.picks === 0 ? 0 : row.wins / row.picks,
        blindPickRate: row.picks === 0 ? 0 : row.blindPickRate / row.picks,
        targetBanRate: n === 0 ? 0 : row.targetBanRate / n,
      };
    })
    .sort((a, b) => b.presence - a.presence || b.picks - a.picks);
}

export function rolePoolDropoff(dataset: StudioDataset, teamId: string, patch: string | "all"): RolePoolDropoff[] {
  const team = dataset.teams.find((entry) => entry.id === teamId);
  return ROLES.map((role) => {
    const earlyGames = dataset.games.filter((game) => {
      if (game.blueTeamId !== teamId && game.redTeamId !== teamId) return false;
      if (patch !== "all" && game.patch !== patch) return false;
      return game.gameNumber <= 2;
    });
    const fearlessGames = dataset.games.filter((game) => {
      if (game.blueTeamId !== teamId && game.redTeamId !== teamId) return false;
      if (patch !== "all" && game.patch !== patch) return false;
      return game.gameNumber >= 3;
    });

    const unique = (games: GameRecord[]) => {
      const set = new Set<string>();
      for (const game of games) {
        const picks = game.blueTeamId === teamId ? game.bluePicks : game.redPicks;
        set.add(picks[role]);
      }
      return set;
    };

    const earlySet = unique(earlyGames);
    const fearlessSet = unique(fearlessGames);
    const comfort = team?.players.find((player) => player.role === role)?.comfort.map((pick) => pick.championId) ?? [];
    const comfortRate = (games: GameRecord[]) => {
      if (games.length === 0) return 0;
      const hits = games.filter((game) => {
        const picks = game.blueTeamId === teamId ? game.bluePicks : game.redPicks;
        return comfort.includes(picks[role]);
      }).length;
      return hits / games.length;
    };
    const earlyComfortRate = comfortRate(earlyGames);
    const fearlessComfortRate = comfortRate(fearlessGames);
    const dropoff = earlyComfortRate === 0 ? 0 : (earlyComfortRate - fearlessComfortRate) / earlyComfortRate;
    const pocketPicks = [...fearlessSet].filter((championId) => !comfort.includes(championId));

    return {
      role,
      earlyUnique: earlySet.size,
      fearlessUnique: fearlessSet.size,
      earlyComfortRate,
      fearlessComfortRate,
      earlyGames: earlyGames.length,
      fearlessGames: fearlessGames.length,
      dropoff,
      cliff: fearlessGames.length > 0 && (fearlessComfortRate <= 0.55 || dropoff >= 0.2),
      pocketPicks,
    };
  });
}

export function howToWinCards(dataset: StudioDataset, filters: ScoutFilters): HowToWinCard[] {
  const games = teamGames(dataset, filters);
  const team = dataset.teams.find((entry) => entry.id === filters.teamId);
  const n = games.length;
  const wins = games.filter((game) => teamWon(game, filters.teamId));
  const earlyDrake = games.filter((game) => game.firstDrakeSec <= 420);
  const earlyDrakeWins = earlyDrake.filter((game) => teamWon(game, filters.teamId));
  const ahead15 = games.filter((game) => {
    const diff = game.blueTeamId === filters.teamId ? game.goldDiff15Blue : -game.goldDiff15Blue;
    return diff >= 500;
  });
  const aheadWins = ahead15.filter((game) => teamWon(game, filters.teamId));
  const tendencies = championTendencies(dataset, filters).slice(0, 3);
  const dropoff = rolePoolDropoff(dataset, filters.teamId, filters.patch);
  const cliffRoles = dropoff.filter((row) => row.cliff).map((row) => row.role);

  const drakeRate = earlyDrake.length === 0 ? 0 : earlyDrakeWins.length / earlyDrake.length;
  const convertRate = ahead15.length === 0 ? 0 : aheadWins.length / ahead15.length;
  const winRate = n === 0 ? 0 : wins.length / n;

  return [
    {
      id: "objectives",
      title: "Early objective timing",
      metric: `${Math.round(drakeRate * 100)}% WR when first Drake lands by 7:00`,
      sample: { n: earlyDrake.length, label: `n = ${earlyDrake.length} games` },
      detail: `${team?.name ?? "This team"} sample median first Drake is ${team?.macro.firstDrakeMedianSec ?? "—"}s. Contest the first Drake window before trading for a late Herald.`,
      checklist: [
        "Track first Drake spawn against their median timing.",
        `Herald contest rate in this profile: ${Math.round((team?.macro.heraldContestRate ?? 0) * 100)}%.`,
        "If they concede Drake, punish the opposite-side vision line.",
      ],
    },
    {
      id: "pinch",
      title: "Draft pinch targets",
      metric: tendencies[0]
        ? `${tendencies[0].championId} presence ${Math.round(tendencies[0].presence * 100)}%`
        : "No tendency sample",
      sample: { n, label: `n = ${n} filtered games` },
      detail: cliffRoles.length
        ? `Fearless cliff roles: ${cliffRoles.join(", ")}. Ban or force those roles off remaining comfort.`
        : "No hard comfort cliff in the current filter; pressure the highest presence champions instead.",
      checklist: tendencies.map(
        (row) =>
          `Watch ${row.championId}: presence ${Math.round(row.presence * 100)}%, WR ${Math.round(row.winRate * 100)}%, target-ban ${Math.round(row.targetBanRate * 100)}% (n = ${row.games}).`,
      ),
    },
    {
      id: "scaling",
      title: "Scaling window",
      metric: `${Math.round(convertRate * 100)}% conversion when ahead 500g at 15:00`,
      sample: { n: ahead15.length, label: `n = ${ahead15.length} games` },
      detail: team?.macro.notes ?? "Use the 15-minute gold state to decide whether to force or stall.",
      checklist: [
        `Filtered series win rate: ${Math.round(winRate * 100)}% (n = ${n}).`,
        `Scaling bias index: ${(team?.macro.scalingBias ?? 0).toFixed(2)}.`,
        "If behind at 15, deny the next Drake and drag the game into their weaker window.",
      ],
    },
    {
      id: "checklist",
      title: "Win-condition checklist",
      metric: team?.identity ?? "Team identity",
      sample: { n, label: `n = ${n} filtered games` },
      detail: "Coach-facing checklist generated from the active filters and remaining Fearless context.",
      checklist: [
        "Confirm side and Fearless stage before locking Phase 1 bans.",
        "Mark any role with two or fewer comfort champions left.",
        "Prefer recommendations with both a win-rate delta and a sample-size badge.",
        "Export the prep brief before Game 3 so staff share one Fearless picture.",
      ],
    },
  ];
}

export function teamById(dataset: StudioDataset, teamId: string): TeamProfile | undefined {
  return dataset.teams.find((team) => team.id === teamId);
}
