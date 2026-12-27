import { fearlessLockedChampions, remainingComfortGauges } from "../draft/fearless";
import { evaluateWinRate, formatWinRate } from "../model/winrate";
import { championTendencies, howToWinCards, type ScoutFilters } from "../model/scouting";
import { recommendNextActions } from "../model/recommend";
import type { SeriesDraftState, StudioDataset } from "../types";

export interface PrepBrief {
  generatedAt: string;
  source: string;
  series: {
    blueTeamId: string;
    redTeamId: string;
    gameNumber: number;
    fearlessLocked: Array<{ championId: string; game: number }>;
    actions: SeriesDraftState["actions"];
    blueWinRate: number;
    redWinRate: number;
  };
  comfort: {
    blue: ReturnType<typeof remainingComfortGauges>;
    red: ReturnType<typeof remainingComfortGauges>;
  };
  recommendations: ReturnType<typeof recommendNextActions>;
  scouting: {
    filters: ScoutFilters;
    tendencies: ReturnType<typeof championTendencies>;
    howToWin: ReturnType<typeof howToWinCards>;
  };
}

export function buildPrepBrief(
  state: SeriesDraftState,
  dataset: StudioDataset,
  filters: ScoutFilters,
): PrepBrief {
  const locked = fearlessLockedChampions(state);
  const snapshot = evaluateWinRate(state, dataset);
  const blueTeam = dataset.teams.find((team) => team.id === state.blueTeamId);
  const redTeam = dataset.teams.find((team) => team.id === state.redTeamId);

  return {
    generatedAt: new Date().toISOString(),
    source: dataset.meta.sourceLabel,
    series: {
      blueTeamId: state.blueTeamId,
      redTeamId: state.redTeamId,
      gameNumber: state.gameNumber,
      fearlessLocked: [...locked.entries()].map(([championId, game]) => ({ championId, game })),
      actions: state.actions,
      blueWinRate: snapshot.blueWinRate,
      redWinRate: snapshot.redWinRate,
    },
    comfort: {
      blue: blueTeam ? remainingComfortGauges(blueTeam, state) : [],
      red: redTeam ? remainingComfortGauges(redTeam, state) : [],
    },
    recommendations: recommendNextActions(state, dataset, 6),
    scouting: {
      filters,
      tendencies: championTendencies(dataset, filters).slice(0, 12),
      howToWin: howToWinCards(dataset, filters),
    },
  };
}

export function briefToMarkdown(brief: PrepBrief, dataset: StudioDataset): string {
  const champName = (id: string) => dataset.champions.find((champion) => champion.id === id)?.name ?? id;
  const teamName = (id: string) => dataset.teams.find((team) => team.id === id)?.name ?? id;
  const lines = [
    `# TeemoStillOpen Prep Brief`,
    ``,
    `- Source: ${brief.source}`,
    `- Generated: ${brief.generatedAt}`,
    `- Game ${brief.series.gameNumber} · Blue ${teamName(brief.series.blueTeamId)} vs Red ${teamName(brief.series.redTeamId)}`,
    `- Predicted win rate: Blue ${formatWinRate(brief.series.blueWinRate)} / Red ${formatWinRate(brief.series.redWinRate)}`,
    ``,
    `## Fearless lockouts`,
    brief.series.fearlessLocked.length
      ? brief.series.fearlessLocked.map((entry) => `- ${champName(entry.championId)} (G${entry.game})`).join("\n")
      : "- None. Game 1 pool is open.",
    ``,
    `## Current draft actions`,
    brief.series.actions.length
      ? brief.series.actions
          .map((action) => `- Step ${action.step}: ${action.side} ${action.type} ${champName(action.championId)}`)
          .join("\n")
      : "- No actions yet.",
    ``,
    `## Remaining comfort`,
    ...(["blue", "red"] as const).flatMap((side) => [
      `### ${side === "blue" ? "Blue" : "Red"}`,
      ...brief.comfort[side].map(
        (gauge) =>
          `- ${gauge.handle} (${gauge.role}): ${gauge.remaining}/${gauge.total} comfort left${gauge.pinched ? " — PINCHED" : ""}`,
      ),
    ]),
    ``,
    `## Recommended next actions`,
    ...brief.recommendations.map(
      (entry) => `- ${entry.type} ${champName(entry.championId)} · ${entry.rationale} · ${entry.sample.label}`,
    ),
    ``,
    `## Scouting tendencies`,
    ...brief.scouting.tendencies.map(
      (row) =>
        `- ${champName(row.championId)}: presence ${Math.round(row.presence * 100)}%, WR ${Math.round(row.winRate * 100)}%, n = ${row.games}`,
    ),
    ``,
    `## How to win`,
    ...brief.scouting.howToWin.flatMap((card) => [
      `### ${card.title}`,
      `${card.metric} (${card.sample.label})`,
      card.detail,
      ...card.checklist.map((item) => `- ${item}`),
      ``,
    ]),
  ];
  return lines.join("\n");
}
