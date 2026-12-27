import type { CompletedGame, Role, SeriesDraftState } from "../types";

/** Client-safe subset of the GRID series replay payload. */
export interface ForkablePick {
  championId: string;
  role: Role;
  playerName?: string;
}

export interface ForkableGame {
  gameNumber: number;
  bluePicks: ForkablePick[];
  redPicks: ForkablePick[];
}

export interface ForkableReplay {
  games: ForkableGame[];
}

export interface ReplayFork {
  state: SeriesDraftState;
  fromGame: number;
  lockedChampions: number;
}

/**
 * "Fork What-If from Game N": rebuilds the Fearless board at the start of game N
 * of a real series, with every real pick from games 1..N-1 Fearless-locked.
 * GRID metadata has no ban data, so prior-game ban lists stay empty (bans never
 * create Fearless lockouts anyway).
 *
 * gameOneBlueTeamId / gameOneRedTeamId are board team ids for the teams that
 * played on Blue / Red side in Game 1. Sides swap after every game.
 */
export function forkReplayAtGame(
  replay: ForkableReplay,
  fromGame: number,
  gameOneBlueTeamId: string,
  gameOneRedTeamId: string,
): ReplayFork {
  const games = [...replay.games].sort((a, b) => a.gameNumber - b.gameNumber);
  const maxFrom = Math.min(5, games.length + 1);
  const target = Math.min(Math.max(1, Math.floor(fromGame)), maxFrom);
  const completedGames: CompletedGame[] = games
    .filter((game) => game.gameNumber < target)
    .map((game) => ({
      gameNumber: Math.min(5, Math.max(1, game.gameNumber)) as CompletedGame["gameNumber"],
      blueTeamId: game.gameNumber % 2 === 1 ? gameOneBlueTeamId : gameOneRedTeamId,
      redTeamId: game.gameNumber % 2 === 1 ? gameOneRedTeamId : gameOneBlueTeamId,
      bluePicks: game.bluePicks.map((pick) => pick.championId),
      redPicks: game.redPicks.map((pick) => pick.championId),
      blueBans: [],
      redBans: [],
    }));
  const swapped = target % 2 === 0;
  const locked = new Set(completedGames.flatMap((game) => [...game.bluePicks, ...game.redPicks]));
  return {
    state: {
      blueTeamId: swapped ? gameOneRedTeamId : gameOneBlueTeamId,
      redTeamId: swapped ? gameOneBlueTeamId : gameOneRedTeamId,
      gameNumber: target as SeriesDraftState["gameNumber"],
      completedGames,
      actions: [],
      roleByChampion: {},
    },
    fromGame: target,
    lockedChampions: locked.size,
  };
}
