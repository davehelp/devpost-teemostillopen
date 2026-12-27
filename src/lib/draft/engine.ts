import { SAMPLE_CHAMPIONS } from "../data/champions";
import { currentStep, DRAFT_ORDER, isDraftComplete } from "./order";
import { assertFearlessPickAllowed, fearlessLockedChampions, isSeriesComplete } from "./fearless";
import type { Champion, DraftSlotAction, Role, SeriesDraftState, Side } from "../types";
import { ROLES } from "../types";

export function cloneState(state: SeriesDraftState): SeriesDraftState {
  return {
    ...state,
    completedGames: state.completedGames.map((game) => ({
      ...game,
      bluePicks: [...game.bluePicks],
      redPicks: [...game.redPicks],
      blueBans: [...game.blueBans],
      redBans: [...game.redBans],
    })),
    actions: state.actions.map((action) => ({ ...action })),
    roleByChampion: { ...state.roleByChampion },
  };
}

export { isSeriesComplete };
export function applyAction(
  state: SeriesDraftState,
  championId: string,
  champions: Champion[] = SAMPLE_CHAMPIONS,
): SeriesDraftState {
  if (isSeriesComplete(state)) throw new Error("Series is already complete");
  const step = currentStep(state.actions.length);
  if (!step) throw new Error("Draft is already complete");
  assertFearlessPickAllowed(state, championId);
  const champion = champions.find((entry) => entry.id === championId);
  if (!champion) throw new Error(`Unknown champion ${championId}`);

  const next = cloneState(state);
  const action: DraftSlotAction = {
    step: step.step,
    side: step.side,
    type: step.type,
    championId,
  };
  if (step.type === "pick") {
    action.role = suggestRole(next, step.side, champion);
    next.roleByChampion[championId] = action.role;
  }
  next.actions.push(action);
  return next;
}

export function undoAction(state: SeriesDraftState): SeriesDraftState {
  if (isSeriesComplete(state) || state.actions.length === 0) return state;
  const next = cloneState(state);
  const removed = next.actions.pop();
  if (removed?.type === "pick") delete next.roleByChampion[removed.championId];
  return next;
}

export function resetCurrentGame(state: SeriesDraftState): SeriesDraftState {
  if (isSeriesComplete(state)) return state;
  const next = cloneState(state);
  next.actions = [];
  next.roleByChampion = {};
  return next;
}

export function swapSides(state: SeriesDraftState): SeriesDraftState {
  if (isSeriesComplete(state)) return state;
  const next = resetCurrentGame(state);
  const blue = next.blueTeamId;
  next.blueTeamId = next.redTeamId;
  next.redTeamId = blue;
  return next;
}

export function assignRole(state: SeriesDraftState, championId: string, role: Role): SeriesDraftState {
  if (isSeriesComplete(state)) throw new Error("Series is already complete");
  const next = cloneState(state);
  const pick = next.actions.find((action) => action.type === "pick" && action.championId === championId);
  if (!pick) throw new Error(`${championId} is not a current pick`);
  next.roleByChampion[championId] = role;
  pick.role = role;
  return next;
}

export function picksForSide(state: SeriesDraftState, side: Side): DraftSlotAction[] {
  return state.actions.filter((action) => action.type === "pick" && action.side === side);
}

export function bansForSide(state: SeriesDraftState, side: Side): DraftSlotAction[] {
  return state.actions.filter((action) => action.type === "ban" && action.side === side);
}

export function commitCurrentGame(state: SeriesDraftState): SeriesDraftState {
  if (isSeriesComplete(state)) throw new Error("Series is already complete");
  if (!isDraftComplete(state.actions.length)) {
    throw new Error("Finish all 20 draft actions before locking the game");
  }
  const next = cloneState(state);
  next.completedGames.push({
    gameNumber: state.gameNumber,
    blueTeamId: state.blueTeamId,
    redTeamId: state.redTeamId,
    bluePicks: picksForSide(state, "blue").map((action) => action.championId),
    redPicks: picksForSide(state, "red").map((action) => action.championId),
    blueBans: bansForSide(state, "blue").map((action) => action.championId),
    redBans: bansForSide(state, "red").map((action) => action.championId),
  });
  if (state.gameNumber < 5) {
    next.gameNumber = (state.gameNumber + 1) as SeriesDraftState["gameNumber"];
    next.actions = [];
    next.roleByChampion = {};
    const swapBlue = next.blueTeamId;
    next.blueTeamId = next.redTeamId;
    next.redTeamId = swapBlue;
  }
  return next;
}

export function availableChampions(
  state: SeriesDraftState,
  champions: Champion[] = SAMPLE_CHAMPIONS,
): Champion[] {
  if (isSeriesComplete(state)) return [];
  const locked = fearlessLockedChampions(state);
  const used = new Set(state.actions.map((action) => action.championId));
  return champions.filter((champion) => !locked.has(champion.id) && !used.has(champion.id));
}

function suggestRole(state: SeriesDraftState, side: Side, champion: Champion): Role {
  const taken = new Set(
    picksForSide(state, side)
      .map((action) => state.roleByChampion[action.championId] ?? action.role)
      .filter((role): role is Role => Boolean(role)),
  );
  if (!taken.has(champion.primaryRole)) return champion.primaryRole;
  const flex = champion.roles.find((role) => !taken.has(role));
  if (flex) return flex;
  return ROLES.find((role) => !taken.has(role)) ?? champion.primaryRole;
}

export function draftProgressLabel(state: SeriesDraftState): string {
  if (isSeriesComplete(state)) return "Series complete";
  if (isDraftComplete(state.actions.length)) return "Draft complete";
  const step = DRAFT_ORDER[state.actions.length];
  const side = step.side === "blue" ? "Blue" : "Red";
  const verb = step.type === "ban" ? "ban" : "pick";
  return `${step.phase} · ${side} ${verb}`;
}
