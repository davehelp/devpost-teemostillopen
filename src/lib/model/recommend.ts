import { applyAction, availableChampions } from "../draft/engine";
import { currentStep } from "../draft/order";
import { evaluateWinRate, formatDelta } from "./winrate";
import type { Recommendation, SeriesDraftState, StudioDataset } from "../types";

export function recommendNextActions(
  state: SeriesDraftState,
  dataset: StudioDataset,
  limit = 5,
): Recommendation[] {
  const step = currentStep(state.actions.length);
  if (!step) return [];

  const baseline = evaluateWinRate(state, dataset);
  const actingBlue = step.side === "blue";
  const pool = availableChampions(state, dataset.champions);
  const scored: Recommendation[] = [];

  for (const champion of pool) {
    let nextState: SeriesDraftState;
    try {
      nextState = applyAction(state, champion.id, dataset.champions);
    } catch {
      continue;
    }
    const next = evaluateWinRate(nextState, dataset);
    const delta = actingBlue
      ? next.blueWinRate - baseline.blueWinRate
      : next.redWinRate - baseline.redWinRate;

    const teamId = actingBlue ? state.blueTeamId : state.redTeamId;
    const team = dataset.teams.find((entry) => entry.id === teamId);
    const comfort = team?.players
      .flatMap((player) => player.comfort.map((entry) => ({ ...entry, role: player.role, handle: player.handle })))
      .find((entry) => entry.championId === champion.id);

    const rationaleParts = [
      step.type === "ban"
        ? `Removes ${champion.name} before the opposing comfort window.`
        : `Adds ${champion.name} (${champion.primaryRole}) to the ${step.side} board.`,
    ];
    if (comfort) {
      rationaleParts.push(`${comfort.handle} comfort ${Math.round(comfort.winRate * 100)}% over ${comfort.games} games.`);
    } else if (step.type === "pick") {
      rationaleParts.push("Flex or deny value outweighs a pure comfort lock.");
    }
    if (champion.tags.includes("engage")) rationaleParts.push("Raises engage reliability.");
    if (champion.scaling >= 0.8) rationaleParts.push("Improves late-fight scaling.");

    scored.push({
      championId: champion.id,
      type: step.type,
      winRateDelta: Number(delta.toFixed(4)),
      rationale: rationaleParts.slice(0, 2).join(" "),
      sample: {
        n: comfort?.games ?? Math.max(8, dataset.games.length),
        label: comfort ? `n = ${comfort.games} player games` : `n = ${dataset.games.length} series games`,
      },
    });
  }

  return scored
    .sort((a, b) => b.winRateDelta - a.winRateDelta || a.championId.localeCompare(b.championId))
    .slice(0, limit)
    .map((entry) => ({
      ...entry,
      rationale: `${formatDelta(entry.winRateDelta)} · ${entry.rationale}`,
    }));
}
