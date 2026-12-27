import { availableChampions } from "./engine";
import type { Champion, SeriesDraftState } from "../types";

export interface TeemoStatus {
  locked: boolean;
  game: number | null;
  remaining: number;
  label: string;
}

function isTeemo(championId: string, champions: Champion[]): boolean {
  if (championId.toLowerCase() === "teemo") return true;
  return champions.some((champion) => champion.id === championId && champion.name.toLowerCase() === "teemo");
}

/**
 * Live "Teemo Status": champions still available (not Fearless-locked from earlier games, not banned or picked
 * in the current game). Flips to "Teemo Locked (Gx)" when Teemo itself is picked in game x.
 */
export function teemoStatus(state: SeriesDraftState, champions: Champion[]): TeemoStatus {
  const remaining = availableChampions(state, champions).length;
  let game: number | null = null;
  for (const completed of state.completedGames) {
    if ([...completed.bluePicks, ...completed.redPicks].some((id) => isTeemo(id, champions))) {
      game = completed.gameNumber;
      break;
    }
  }
  if (game === null && state.actions.some((action) => action.type === "pick" && isTeemo(action.championId, champions))) {
    game = state.gameNumber;
  }
  if (game !== null) return { locked: true, game, remaining, label: "Teemo Locked (G" + game + ")" };
  return { locked: false, game: null, remaining, label: "Teemo Status: Still Open · " + remaining + " champs left" };
}
