import { emptySeries } from "./fearless";
import type { CompletedGame, SeriesDraftState } from "../types";

const C9 = "cloud9";
const NTH = "north-circuit";

function game(
  gameNumber: CompletedGame["gameNumber"],
  blueTeamId: string,
  redTeamId: string,
  bluePicks: string[],
  redPicks: string[],
  blueBans: string[],
  redBans: string[],
): CompletedGame {
  return { gameNumber, blueTeamId, redTeamId, bluePicks, redPicks, blueBans, redBans };
}

/** Prior-game picks that create Fearless pressure. Bans are stored for the brief only. */
export const PRESET_PRIOR_GAMES: CompletedGame[] = [
  game(
    1,
    C9,
    NTH,
    ["aatrox", "vi", "ahri", "kaisa", "nautilus"],
    ["gnar", "sejuani", "orianna", "jinx", "lulu"],
    ["renekton", "leesin", "sylas", "kalista", "leona"],
    ["ksante", "maokai", "azir", "xayah", "rakan"],
  ),
  game(
    2,
    NTH,
    C9,
    ["renekton", "jarvaniv", "sylas", "kalista", "leona"],
    ["ksante", "maokai", "azir", "xayah", "rakan"],
    ["gwen", "viego", "hwei", "caitlyn", "milio"],
    ["jax", "wukong", "taliyah", "ezreal", "rell"],
  ),
  game(
    3,
    C9,
    NTH,
    ["gwen", "viego", "hwei", "caitlyn", "milio"],
    ["jax", "wukong", "taliyah", "ezreal", "rell"],
    ["ambessa", "xinzhao", "aurora", "lucian", "thresh"],
    ["fiora", "nocturne", "viktor", "varus", "alistar"],
  ),
  game(
    4,
    NTH,
    C9,
    ["fiora", "nocturne", "viktor", "varus", "alistar"],
    ["ambessa", "xinzhao", "aurora", "lucian", "thresh"],
    ["jayce", "leesin", "yone", "jhin", "braum"],
    ["ornn", "skarner", "corki", "zeri", "renata"],
  ),
];

export type PresetId = "fresh-g1" | "jump-g3" | "jump-g4" | "jump-g5";

export interface SeriesPreset {
  id: PresetId;
  label: string;
  detail: string;
  gameNumber: 1 | 2 | 3 | 4 | 5;
  priorGames: number;
}

export const SERIES_PRESETS: SeriesPreset[] = [
  {
    id: "fresh-g1",
    label: "Start Fresh Game 1",
    detail: "Open the Bo5 with a full champion pool.",
    gameNumber: 1,
    priorGames: 0,
  },
  {
    id: "jump-g3",
    label: "Jump to Game 3 Fearless",
    detail: "20 champions already locked from Games 1–2.",
    gameNumber: 3,
    priorGames: 2,
  },
  {
    id: "jump-g4",
    label: "Jump to Game 4 Fearless",
    detail: "30 champions locked. Comfort pools start to pinch.",
    gameNumber: 4,
    priorGames: 3,
  },
  {
    id: "jump-g5",
    label: "Jump to Game 5 Silver Scrapes",
    detail: "40 champions locked. Late-series pool collapse.",
    gameNumber: 5,
    priorGames: 4,
  },
];

/**
 * blueTeamId / redTeamId are the Game 1 sides. Sides swap after every committed
 * game, so even-numbered games start with the Game 1 Red team on Blue side.
 */
export function applyPreset(presetId: PresetId, blueTeamId = C9, redTeamId = NTH): SeriesDraftState {
  const preset = SERIES_PRESETS.find((entry) => entry.id === presetId);
  if (!preset) throw new Error(`Unknown preset ${presetId}`);
  const swapsSides = preset.gameNumber % 2 === 0;
  const state = swapsSides ? emptySeries(redTeamId, blueTeamId) : emptySeries(blueTeamId, redTeamId);
  state.gameNumber = preset.gameNumber;
  state.completedGames = PRESET_PRIOR_GAMES.slice(0, preset.priorGames).map((prior) => ({
    ...prior,
    blueTeamId: prior.gameNumber % 2 === 1 ? blueTeamId : redTeamId,
    redTeamId: prior.gameNumber % 2 === 1 ? redTeamId : blueTeamId,
  }));
  return state;
}

export function lockedCountForPreset(presetId: PresetId): number {
  const state = applyPreset(presetId);
  const locked = new Set<string>();
  for (const prior of state.completedGames) {
    prior.bluePicks.forEach((id) => locked.add(id));
    prior.redPicks.forEach((id) => locked.add(id));
  }
  return locked.size;
}
