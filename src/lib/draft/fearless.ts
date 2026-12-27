import type {
  ComfortGauge,
  CompletedGame,
  Role,
  SeriesDraftState,
  TeamProfile,
} from "../types";
import { ROLES } from "../types";

export function picksFromGame(game: CompletedGame): string[] {
  return [...game.bluePicks, ...game.redPicks];
}

/** Champions picked in committed games of this Bo5. Bans do not create Fearless lockouts. */
export function fearlessLockedChampions(state: SeriesDraftState): Map<string, number> {
  const locked = new Map<string, number>();
  for (const game of state.completedGames) {
    for (const championId of picksFromGame(game)) {
      if (!locked.has(championId)) locked.set(championId, game.gameNumber);
    }
  }
  return locked;
}

export function currentGameUnavailable(state: SeriesDraftState): Set<string> {
  const used = new Set<string>();
  for (const action of state.actions) used.add(action.championId);
  return used;
}

/** True once Game 5 has been committed: no further ban or pick is possible. */
export function isSeriesComplete(state: SeriesDraftState): boolean {
  return state.completedGames.some((game) => game.gameNumber === 5);
}

export function isChampionSelectable(state: SeriesDraftState, championId: string): boolean {
  if (isSeriesComplete(state)) return false;
  if (fearlessLockedChampions(state).has(championId)) return false;
  if (currentGameUnavailable(state).has(championId)) return false;
  return true;
}

export function lockedBadge(state: SeriesDraftState, championId: string): string | null {
  const game = fearlessLockedChampions(state).get(championId);
  return game ? `G${game}` : null;
}

export interface ComfortGaugeOptions {
  /**
   * Also count bans and picks from the game in progress (default, for the live
   * "Remaining comfort pool" gauges). Pass false to measure Fearless pressure
   * from earlier games only, so current-game bans never look like lockouts.
   */
  includeCurrentGame?: boolean;
}

export function remainingComfortGauges(
  team: TeamProfile,
  state: SeriesDraftState,
  options: ComfortGaugeOptions = {},
): ComfortGauge[] {
  const includeCurrentGame = options.includeCurrentGame ?? true;
  const locked = fearlessLockedChampions(state);
  const usedNow = includeCurrentGame ? currentGameUnavailable(state) : new Set<string>();

  return ROLES.map((role) => {
    const player = team.players.find((entry) => entry.role === role);
    if (!player) {
      return {
        playerId: `${team.id}-${role}`,
        handle: role,
        role,
        remaining: 0,
        total: 0,
        lockedOut: [],
        remainingIds: [],
        pinched: true,
      };
    }
    const lockedOut: string[] = [];
    const remainingIds: string[] = [];
    for (const pick of player.comfort) {
      if (locked.has(pick.championId) || usedNow.has(pick.championId)) {
        lockedOut.push(pick.championId);
      } else {
        remainingIds.push(pick.championId);
      }
    }
    const remaining = remainingIds.length;
    const total = player.comfort.length;
    return {
      playerId: player.id,
      handle: player.handle,
      role,
      remaining,
      total,
      lockedOut,
      remainingIds,
      pinched: remaining <= 2 || (total > 0 && remaining / total <= 0.4),
    };
  });
}

export function fearlessPressureScore(gauges: ComfortGauge[]): number {
  if (gauges.length === 0) return 0;
  const ratios = gauges.map((gauge) => (gauge.total === 0 ? 0 : gauge.remaining / gauge.total));
  const average = ratios.reduce((sum, value) => sum + value, 0) / ratios.length;
  return Number((1 - average).toFixed(4));
}

export function assertFearlessPickAllowed(state: SeriesDraftState, championId: string): void {
  const lockedGame = fearlessLockedChampions(state).get(championId);
  if (lockedGame) {
    throw new Error(`${championId} is Fearless-locked from Game ${lockedGame}`);
  }
  if (currentGameUnavailable(state).has(championId)) {
    throw new Error(`${championId} is already used in this game`);
  }
}

export function emptySeries(blueTeamId: string, redTeamId: string): SeriesDraftState {
  return {
    blueTeamId,
    redTeamId,
    gameNumber: 1,
    completedGames: [],
    actions: [],
    roleByChampion: {},
  };
}
