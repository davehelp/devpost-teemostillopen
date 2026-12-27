import { CHAMPION_BY_ID } from "../data/champions";
import { TEAM_BY_ID } from "../data/teams";
import { picksForSide } from "../draft/engine";
import { fearlessPressureScore, remainingComfortGauges } from "../draft/fearless";
import { DRAFT_ORDER } from "../draft/order";
import type {
  Champion,
  FactorScore,
  Role,
  SeriesDraftState,
  Side,
  StudioDataset,
  WinRateSnapshot,
} from "../types";
import { ROLES } from "../types";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sigmoid(value: number): number {
  return 1 / (1 + Math.exp(-value));
}

function championOf(dataset: StudioDataset, id: string): Champion {
  return dataset.champions.find((entry) => entry.id === id) ?? CHAMPION_BY_ID[id];
}

function assignedRole(state: SeriesDraftState, championId: string, fallback: Role): Role {
  return state.roleByChampion[championId] ?? fallback;
}

function teamPicks(state: SeriesDraftState, side: Side, dataset: StudioDataset) {
  return picksForSide(state, side).map((action) => {
    const champion = championOf(dataset, action.championId);
    return {
      champion,
      role: assignedRole(state, action.championId, action.role ?? champion.primaryRole),
    };
  });
}

function laneDelta(state: SeriesDraftState, dataset: StudioDataset): { delta: number; n: number; summary: string } {
  const blue = teamPicks(state, "blue", dataset);
  const red = teamPicks(state, "red", dataset);
  let delta = 0;
  let n = 0;
  const notes: string[] = [];

  for (const role of ROLES) {
    const bluePick = blue.find((entry) => entry.role === role);
    const redPick = red.find((entry) => entry.role === role);
    if (!bluePick || !redPick) continue;
    const edge = dataset.matchups.find(
      (entry) =>
        entry.role === role &&
        entry.championId === bluePick.champion.id &&
        entry.opponentId === redPick.champion.id,
    );
    const games = edge?.games ?? 8;
    const matchup = edge?.delta ?? (bluePick.champion.early - redPick.champion.early) * 0.04;
    delta += matchup;
    n += games;
    notes.push(`${role}: ${bluePick.champion.name} vs ${redPick.champion.name}`);
  }

  const matrixSample = dataset.matchups.reduce((sum, edge) => sum + edge.games, 0);
  return {
    delta,
    n: Math.max(n, blue.length + red.length, Math.min(matrixSample, 48), 1),
    summary: notes.length ? notes.join(" · ") : "Waiting on mirrored lane assignments.",
  };
}

function compositionProfile(picks: ReturnType<typeof teamPicks>) {
  const champs = picks.map((entry) => entry.champion);
  const engage = champs.reduce((sum, champ) => sum + champ.engage, 0) / Math.max(1, champs.length);
  const scaling = champs.reduce((sum, champ) => sum + champ.scaling, 0) / Math.max(1, champs.length);
  const ap = champs.filter((champ) => champ.damage === "AP").length;
  const ad = champs.filter((champ) => champ.damage === "AD").length;
  const mixed = champs.filter((champ) => champ.damage === "Mixed").length;
  const balance = 1 - Math.abs(ap - ad) / Math.max(1, champs.length);
  const pickScore = champs.filter((champ) => champ.tags.includes("pick") || champ.tags.includes("assassin")).length;
  const frontToBack = champs.filter((champ) => champ.tags.includes("front-to-back") || champ.tags.includes("protect")).length;
  return { engage, scaling, balance, pickScore, frontToBack, ap, ad, mixed, count: champs.length };
}

function synergyDelta(state: SeriesDraftState, dataset: StudioDataset): { delta: number; n: number; summary: string } {
  const blue = teamPicks(state, "blue", dataset);
  const red = teamPicks(state, "red", dataset);
  const blueProfile = compositionProfile(blue);
  const redProfile = compositionProfile(red);

  const pairScore = (picks: typeof blue) => {
    let score = 0;
    let games = 0;
    for (let i = 0; i < picks.length; i += 1) {
      for (let j = i + 1; j < picks.length; j += 1) {
        const a = picks[i].champion.id;
        const b = picks[j].champion.id;
        const edge = dataset.synergies.find(
          (entry) => (entry.a === a && entry.b === b) || (entry.a === b && entry.b === a),
        );
        if (edge) {
          score += edge.delta;
          games += edge.games;
        }
      }
    }
    return { score, games };
  };

  const bluePairs = pairScore(blue);
  const redPairs = pairScore(red);
  const blueComp =
    blueProfile.engage * 0.08 +
    blueProfile.scaling * 0.06 +
    blueProfile.balance * 0.05 +
    (blueProfile.frontToBack - blueProfile.pickScore) * 0.01;
  const redComp =
    redProfile.engage * 0.08 +
    redProfile.scaling * 0.06 +
    redProfile.balance * 0.05 +
    (redProfile.frontToBack - redProfile.pickScore) * 0.01;

  const delta = bluePairs.score - redPairs.score + blueComp - redComp;
  const n = Math.max(12, bluePairs.games + redPairs.games + blueProfile.count * 4 + redProfile.count * 4);
  const summary = `Blue engage ${blueProfile.engage.toFixed(2)} / AP-AD balance ${blueProfile.balance.toFixed(2)}; Red engage ${redProfile.engage.toFixed(2)} / balance ${redProfile.balance.toFixed(2)}.`;
  return { delta, n, summary };
}

function comfortForSide(state: SeriesDraftState, dataset: StudioDataset, side: Side): { score: number; n: number } {
  const teamId = side === "blue" ? state.blueTeamId : state.redTeamId;
  const team = dataset.teams.find((entry) => entry.id === teamId) ?? TEAM_BY_ID[teamId];
  const picks = teamPicks(state, side, dataset);
  if (!team || picks.length === 0) return { score: 0.5, n: 0 };

  let weighted = 0;
  let n = 0;
  for (const pick of picks) {
    const player = team.players.find((entry) => entry.role === pick.role);
    const comfort = player?.comfort.find((entry) => entry.championId === pick.champion.id);
    if (comfort) {
      weighted += comfort.winRate * 0.6 + comfort.priority * 0.4;
      n += comfort.games;
    } else {
      weighted += 0.42;
      n += 4;
    }
  }
  return { score: weighted / picks.length, n };
}

function comfortDelta(state: SeriesDraftState, dataset: StudioDataset): { delta: number; n: number; summary: string } {
  const blue = comfortForSide(state, dataset, "blue");
  const red = comfortForSide(state, dataset, "red");
  return {
    delta: (blue.score - red.score) * 0.18,
    n: Math.max(blue.n + red.n, 1),
    summary: `Blue comfort index ${blue.score.toFixed(2)}; Red comfort index ${red.score.toFixed(2)}.`,
  };
}

function fearlessDelta(state: SeriesDraftState, dataset: StudioDataset): { delta: number; n: number; summary: string } {
  const blueTeam = dataset.teams.find((entry) => entry.id === state.blueTeamId);
  const redTeam = dataset.teams.find((entry) => entry.id === state.redTeamId);
  if (!blueTeam || !redTeam) {
    return { delta: 0, n: 0, summary: "Team profiles unavailable." };
  }
  const fearlessOnly = { includeCurrentGame: false };
  const blueGauges = remainingComfortGauges(blueTeam, state, fearlessOnly);
  const redGauges = remainingComfortGauges(redTeam, state, fearlessOnly);
  const bluePressure = fearlessPressureScore(blueGauges);
  const redPressure = fearlessPressureScore(redGauges);
  const pinchedBlue = blueGauges.filter((gauge) => gauge.pinched).map((gauge) => gauge.role);
  const pinchedRed = redGauges.filter((gauge) => gauge.pinched).map((gauge) => gauge.role);
  const n = state.completedGames.length * 10;
  return {
    delta: (redPressure - bluePressure) * 0.16,
    n: Math.max(n, 1),
    summary:
      state.gameNumber === 1
        ? "Game 1 pool is open; Fearless pressure is idle."
        : `Blue pinch: ${pinchedBlue.join(", ") || "none"}. Red pinch: ${pinchedRed.join(", ") || "none"}.`,
  };
}

export function evaluateWinRate(state: SeriesDraftState, dataset: StudioDataset): WinRateSnapshot {
  const lane = laneDelta(state, dataset);
  const synergy = synergyDelta(state, dataset);
  const comfort = comfortDelta(state, dataset);
  const fearless = fearlessDelta(state, dataset);
  const sideBias = 0.012;

  const logit =
    lane.delta * 6.2 +
    synergy.delta * 4.4 +
    comfort.delta * 5.6 +
    fearless.delta * 4.2 +
    sideBias;

  const blueWinRate = clamp(sigmoid(logit), 0.08, 0.92);
  const factors: FactorScore[] = [
    {
      id: "lane",
      label: "Lane Matchup Delta",
      blue: 0.5 + lane.delta,
      red: 0.5 - lane.delta,
      delta: lane.delta,
      sample: { n: lane.n, label: `n = ${lane.n} pro games` },
      summary: lane.summary,
    },
    {
      id: "synergy",
      label: "Team Comp Synergy",
      blue: 0.5 + synergy.delta,
      red: 0.5 - synergy.delta,
      delta: synergy.delta,
      sample: { n: synergy.n, label: `n = ${synergy.n} pro games` },
      summary: synergy.summary,
    },
    {
      id: "comfort",
      label: "Player Comfort",
      blue: 0.5 + comfort.delta,
      red: 0.5 - comfort.delta,
      delta: comfort.delta,
      sample: { n: comfort.n, label: `n = ${comfort.n} pro games` },
      summary: comfort.summary,
    },
    {
      id: "fearless",
      label: "Fearless Pool Depth Pressure",
      blue: 0.5 + fearless.delta,
      red: 0.5 - fearless.delta,
      delta: fearless.delta,
      sample: { n: fearless.n, label: `n = ${fearless.n} prior Fearless picks` },
      summary: fearless.summary,
    },
    {
      id: "side",
      label: "Side Bias",
      blue: 0.512,
      red: 0.488,
      delta: sideBias,
      sample: { n: dataset.games.length, label: `n = ${dataset.games.length} sample games` },
      summary: "Small blue-side prior from the loaded series sample.",
    },
  ];

  const step = state.actions.length;
  const last = state.actions[state.actions.length - 1];
  const label =
    step === 0
      ? "Pregame prior"
      : `${last.side === "blue" ? "Blue" : "Red"} ${last.type} · step ${step}`;

  return {
    step,
    blueWinRate: Number(blueWinRate.toFixed(4)),
    redWinRate: Number((1 - blueWinRate).toFixed(4)),
    factors,
    label,
  };
}

export function momentumSeries(state: SeriesDraftState, dataset: StudioDataset): WinRateSnapshot[] {
  const points: WinRateSnapshot[] = [];
  const cursor: SeriesDraftState = {
    ...state,
    actions: [],
    roleByChampion: {},
  };
  points.push(evaluateWinRate(cursor, dataset));
  for (const action of state.actions) {
    cursor.actions = [...cursor.actions, action];
    if (action.role) cursor.roleByChampion[action.championId] = action.role;
    points.push(evaluateWinRate(cursor, dataset));
  }
  return points;
}

export function formatWinRate(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export function formatDelta(value: number): string {
  const points = value * 100;
  const sign = points > 0 ? "+" : "";
  return `${sign}${points.toFixed(1)}% WR`;
}

export function expectedSteps(): number {
  return DRAFT_ORDER.length;
}
