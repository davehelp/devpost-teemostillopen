import { SAMPLE_CHAMPIONS } from "../data/champions";
import { getSampleDataset } from "../data/sampleDataset";
import { SAMPLE_TEAMS } from "../data/teams";
import type { Champion, GameRecord, Role, Side, StudioDataset, TeamProfile } from "../types";
import { ROLES } from "../types";
import { GridClient, readGridApiKey } from "./client";
import { RECENT_LOL_SERIES_QUERY, SERIES_STATE_QUERY, TITLES_QUERY } from "./queries";
import type { GridGameState, GridSeriesNode, GridSeriesState, GridTitle } from "./types";

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function championIdFromName(name: string, champions: Champion[]): string | null {
  const needle = normalizeName(name);
  const match = champions.find(
    (champion) => normalizeName(champion.name) === needle || normalizeName(champion.id) === needle,
  );
  return match?.id ?? null;
}

function sideOf(value: string | undefined): Side {
  return value?.toLowerCase().includes("red") ? "red" : "blue";
}

function emptyRoleMap(): Record<Role, string> {
  return { top: "", jungle: "", mid: "", bot: "", support: "" };
}

function assignPicks(championIds: string[], champions: Champion[]): Record<Role, string> {
  const map = emptyRoleMap();
  const remaining = [...championIds];
  for (const role of ROLES) {
    const index = remaining.findIndex((id) => champions.find((champion) => champion.id === id)?.roles.includes(role));
    if (index >= 0) {
      map[role] = remaining[index];
      remaining.splice(index, 1);
    }
  }
  for (const role of ROLES) {
    if (!map[role] && remaining.length) map[role] = remaining.shift() as string;
  }
  return map;
}

function ensureChampion(champions: Champion[], name: string): Champion {
  const existingId = championIdFromName(name, champions);
  if (existingId) return champions.find((champion) => champion.id === existingId) as Champion;
  const id = normalizeName(name) || `champ-${champions.length}`;
  const created: Champion = {
    id,
    name,
    short: name.slice(0, 3).toUpperCase(),
    roles: ["mid"],
    primaryRole: "mid",
    damage: "Mixed",
    tags: ["flex"],
    scaling: 0.5,
    early: 0.5,
    engage: 0.4,
    hue: (champions.length * 37) % 360,
  };
  champions.push(created);
  return created;
}

function teamProfileFromGrid(id: string, name: string): TeamProfile {
  const known = SAMPLE_TEAMS.find(
    (team) => normalizeName(team.name) === normalizeName(name) || team.id === id,
  );
  if (known) return known;
  return {
    id,
    name,
    short: name.slice(0, 3).toUpperCase(),
    accent: "#94a3b8",
    identity: `${name} live GRID profile. Comfort pools are inferred from recent picks.`,
    players: ROLES.map((role) => ({
      id: `${id}-${role}`,
      handle: `${name} ${role}`,
      role,
      comfort: [],
    })),
    macro: {
      firstDrakeMedianSec: 420,
      heraldContestRate: 0.55,
      visionPerMin: 1.7,
      earlyAggression: 0.5,
      scalingBias: 0.5,
      notes: "Macro timings are estimated until more live GRID games are loaded.",
    },
  };
}

function mapGame(
  seriesId: string,
  game: GridGameState,
  gameNumber: number,
  champions: Champion[],
): GameRecord | null {
  const blueTeam = game.teams.find((team) => sideOf(team.side) === "blue") ?? game.teams[0];
  const redTeam = game.teams.find((team) => sideOf(team.side) === "red") ?? game.teams[1];
  if (!blueTeam || !redTeam) return null;

  const actions = [...(game.draftActions ?? [])].sort(
    (a, b) => Number(a.sequenceNumber) - Number(b.sequenceNumber),
  );
  const blueBans: string[] = [];
  const redBans: string[] = [];
  const bluePicks: string[] = [];
  const redPicks: string[] = [];

  for (const action of actions) {
    const champion = ensureChampion(champions, action.draftable?.name ?? "Unknown");
    const drafterIsBlue = action.drafter?.id === blueTeam.id;
    const type = action.type?.toLowerCase();
    if (type === "ban") {
      (drafterIsBlue ? blueBans : redBans).push(champion.id);
    } else if (type === "pick") {
      (drafterIsBlue ? bluePicks : redPicks).push(champion.id);
    }
  }

  if (bluePicks.length < 5 || redPicks.length < 5) {
    const blueFromPlayers = (blueTeam.players ?? [])
      .map((player) => player.character?.name)
      .filter((name): name is string => Boolean(name))
      .map((name) => ensureChampion(champions, name).id);
    const redFromPlayers = (redTeam.players ?? [])
      .map((player) => player.character?.name)
      .filter((name): name is string => Boolean(name))
      .map((name) => ensureChampion(champions, name).id);
    if (bluePicks.length < 5) bluePicks.splice(0, bluePicks.length, ...blueFromPlayers);
    if (redPicks.length < 5) redPicks.splice(0, redPicks.length, ...redFromPlayers);
  }

  if (bluePicks.length < 5 || redPicks.length < 5) return null;

  const winner: Side = redTeam.won ? "red" : "blue";
  const clampedGame = Math.min(5, Math.max(1, gameNumber)) as GameRecord["gameNumber"];

  return {
    id: `${seriesId}-g${clampedGame}`,
    patch: "live",
    seriesId,
    gameNumber: clampedGame,
    blueTeamId: blueTeam.id,
    redTeamId: redTeam.id,
    winner,
    bluePicks: assignPicks(bluePicks.slice(0, 5), champions),
    redPicks: assignPicks(redPicks.slice(0, 5), champions),
    blueBans: blueBans.slice(0, 5),
    redBans: redBans.slice(0, 5),
    firstDrakeSec: 420,
    heraldTakenBy: "none",
    goldDiff15Blue: 0,
  };
}

async function loadLiveDataset(apiKey: string): Promise<StudioDataset> {
  const sample = getSampleDataset();
  const client = new GridClient(apiKey);
  const titles = await client.queryCentral<{ titles: GridTitle[] }>(TITLES_QUERY);
  const lol = titles.titles.find((title) => /league of legends/i.test(title.name) || title.id === "3");
  if (!lol) throw new Error("GRID titles response did not include League of Legends");

  const seriesPayload = await client.queryCentral<{
    allSeries: { totalCount: number; edges: Array<{ node: GridSeriesNode }> };
  }>(RECENT_LOL_SERIES_QUERY, { titleId: lol.id });

  const seriesNodes = seriesPayload.allSeries.edges.map((edge) => edge.node).slice(0, 8);
  const champions = SAMPLE_CHAMPIONS.map((champion) => ({ ...champion }));
  const teams = new Map<string, TeamProfile>();
  const games: GameRecord[] = [];

  for (const node of seriesNodes) {
    for (const team of node.teams) {
      teams.set(team.baseInfo.id, teamProfileFromGrid(team.baseInfo.id, team.baseInfo.name));
    }
    try {
      const statePayload = await client.querySeriesState<{ seriesState: GridSeriesState | null }>(
        SERIES_STATE_QUERY,
        { id: node.id },
      );
      const seriesState = statePayload.seriesState;
      if (!seriesState) continue;
      seriesState.games.forEach((game, index) => {
        const mapped = mapGame(node.id, game, game.sequenceNumber ?? index + 1, champions);
        if (mapped) games.push(mapped);
      });
    } catch {
      // Keep going; a single series-state miss should not drop the whole live load.
    }
  }

  if (games.length === 0) {
    throw new Error("GRID returned series metadata but no usable draft games");
  }

  const liveTeams = [...teams.values()];
  for (const sampleTeam of SAMPLE_TEAMS) {
    if (!liveTeams.some((team) => normalizeName(team.name) === normalizeName(sampleTeam.name))) {
      liveTeams.push(sampleTeam);
    }
  }

  return {
    meta: {
      source: "grid",
      sourceLabel: "Live GRID API",
      patchFocus: "live",
      patches: ["live", ...sample.meta.patches],
      generatedAt: new Date().toISOString(),
      disclaimer:
        "Live GRID draft actions merged with TeemoStillOpen tactical tags, matchup priors, and sample comfort scaffolding where GRID does not publish those fields.",
      gridDetail: `Loaded ${games.length} games from ${seriesNodes.length} recent League of Legends series.`,
    },
    champions,
    teams: liveTeams,
    matchups: sample.matchups,
    synergies: sample.synergies,
    games,
  };
}

export async function loadStudioDataset(): Promise<StudioDataset> {
  const apiKey = readGridApiKey();
  if (!apiKey) return getSampleDataset();
  try {
    return await loadLiveDataset(apiKey);
  } catch (error) {
    const sample = getSampleDataset();
    const message = error instanceof Error ? error.message : "Unknown GRID error";
    return {
      ...sample,
      meta: {
        ...sample.meta,
        source: "grid-fallback",
        sourceLabel: "Sample Pro Dataset",
        gridDetail: `GRID_API_KEY is set, but live load failed: ${message}`,
      },
    };
  }
}
