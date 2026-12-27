import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  CLOUD9_KIA_TEAM_ID,
  getGridChampionCatalog,
  getGridStarterStatus,
  getProSeriesReplay,
  getTeamComfortCliff,
  isGridStarterLoaded,
  listGridTeams,
  listProSeries,
  parseCsv,
  resetGridStarterCache,
} from "../src/lib/grid-starter";
import { forkReplayAtGame } from "../src/lib/draft/replayFork";
import { fearlessLockedChampions } from "../src/lib/draft/fearless";
import { computeDraftDebt, teamPoolFromProfile } from "../src/lib/draft/draftDebt";
import { applyPreset } from "../src/lib/draft/presets";
import { SAMPLE_TEAMS } from "../src/lib/data/teams";
import { GET as statusGET } from "../src/app/api/status/route";
import { GET as teamsGET } from "../src/app/api/grid/teams/route";
import { GET as cliffGET } from "../src/app/api/grid/comfort-cliff/route";
import { GET as seriesGET } from "../src/app/api/grid/series/route";
import { GET as replayGET } from "../src/app/api/grid/series/[seriesId]/route";

const REAL_DIR = path.resolve(__dirname, "..", ".grid-data");
const hasRealData = fs.existsSync(path.join(REAL_DIR, "meta", "games.csv"));
const originalDir = process.env.GRID_DATA_DIR;

afterEach(() => {
  if (originalDir === undefined) delete process.env.GRID_DATA_DIR;
  else process.env.GRID_DATA_DIR = originalDir;
  resetGridStarterCache();
});

function useRealData() {
  process.env.GRID_DATA_DIR = REAL_DIR;
  resetGridStarterCache();
}

describe("GRID CSV parser", () => {
  it("parses quoted fields, escaped quotes and CRLF", () => {
    const rows = parseCsv('a,b,c\r\n1,"x, y","say ""hi"""\n2,,z\n');
    expect(rows).toEqual([
      { a: "1", b: "x, y", c: 'say "hi"' },
      { a: "2", b: "", c: "z" },
    ]);
  });
});

describe("missing GRID data fallback", () => {
  it("never crashes and falls back to the Sample Pro Dataset", async () => {
    process.env.GRID_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "teemo-empty-"));
    resetGridStarterCache();
    expect(isGridStarterLoaded()).toBe(false);
    expect(getGridStarterStatus()).toEqual({ loaded: false, dir: null, counts: null });
    expect(listGridTeams()).toEqual([]);
    expect(listProSeries()).toEqual({ total: 0, series: [] });
    expect(getProSeriesReplay("123")).toBeNull();
    expect(getGridChampionCatalog()).toEqual([]);
    const cliff = getTeamComfortCliff(CLOUD9_KIA_TEAM_ID);
    expect(cliff?.source).toBe("sample");
    expect(cliff?.players.length).toBe(5);

    const status = await (await statusGET(new Request("http://localhost/api/status"))).json();
    expect(status.gridStarterLoaded).toBe(false);
    expect(status.dataSource).toBe("sample");
    const replay = await replayGET(new Request("http://localhost/api/grid/series/1"), {
      params: Promise.resolve({ seriesId: "1" }),
    });
    expect(replay.status).toBe(503);
  });
});

describe.skipIf(!hasRealData)("official GRID starter dataset", () => {
  it("loads only valid, finished LoL games and counts Cloud9 Kia series", () => {
    useRealData();
    const status = getGridStarterStatus();
    expect(status.loaded).toBe(true);
    expect(status.counts?.series).toBe(728);
    expect(status.counts?.games).toBe(1697);
    expect(status.counts?.picks).toBe(16970);
    expect(status.counts?.cloud9Series).toBe(53);
    expect(status.counts?.teams).toBeGreaterThanOrEqual(40);
  });

  it("lists pro teams with Cloud9 Kia featured first and supports search", () => {
    useRealData();
    const teams = listGridTeams();
    expect(teams[0].teamId).toBe(CLOUD9_KIA_TEAM_ID);
    expect(teams[0].name).toBe("Cloud9 Kia");
    expect(teams.every((team) => !/cloud9/i.test(team.name) || team.teamId === CLOUD9_KIA_TEAM_ID)).toBe(true);
    const search = listGridTeams("lyon");
    expect(search.map((team) => team.name)).toContain("LYON");
  });

  it("computes the Cloud9 Kia Comfort Cliff for the recent active roster", () => {
    useRealData();
    const cliff = getTeamComfortCliff(CLOUD9_KIA_TEAM_ID);
    expect(cliff).not.toBeNull();
    expect(cliff?.source).toBe("grid-starter");
    expect(cliff?.players).toHaveLength(5);
    expect(cliff?.players.map((player) => player.role)).toEqual(["top", "jungle", "mid", "bot", "support"]);
    for (const player of cliff!.players) {
      expect(player.top3.length).toBeGreaterThan(0);
      expect(player.top3.length).toBeLessThanOrEqual(3);
      for (let i = 1; i < player.top3.length; i++) {
        expect(player.top3[i - 1].games).toBeGreaterThanOrEqual(player.top3[i].games);
      }
      if (player.deepPool.length && player.top3.length) {
        expect(player.top3[player.top3.length - 1].games).toBeGreaterThanOrEqual(player.deepPool[0].games);
      }
      expect(player.projectedCliffGame).toBeGreaterThanOrEqual(1);
      expect(player.projectedCliffGame).toBeLessThanOrEqual(5);
      expect(["critical", "high", "moderate", "resilient"]).toContain(player.vulnerability);
      if (player.deepGames < 3) expect(player.cliffDelta).toBeNull();
      else if (player.top3WinRate !== null && player.deepWinRate !== null) {
        expect(player.cliffDelta).toBeCloseTo(Math.round((player.top3WinRate - player.deepWinRate) * 1000) / 10, 5);
      }
      expect(player.games).toBe(player.top3Games + player.deepGames);
    }
    expect(cliff!.pool.players).toHaveLength(5);
    expect(getTeamComfortCliff("does-not-exist")).toBeNull();
  });

  it("computes Comfort Cliff for every listed team", () => {
    useRealData();
    for (const team of listGridTeams()) {
      const cliff = getTeamComfortCliff(team.teamId);
      expect(cliff?.players.length).toBeGreaterThanOrEqual(5);
    }
  });

  it("lists real series with Cloud9 Kia first and filters by team", () => {
    useRealData();
    const all = listProSeries({ limit: 10 });
    expect(all.total).toBe(728);
    expect(all.series).toHaveLength(10);
    expect(all.series.every((series) => series.featuresCloud9)).toBe(true);

    const c9 = listProSeries({ teamId: CLOUD9_KIA_TEAM_ID, limit: 100 });
    expect(c9.total).toBe(53);
    for (const series of c9.series) {
      expect([series.team1.teamId, series.team2.teamId]).toContain(CLOUD9_KIA_TEAM_ID);
      expect(series.team1.wins + series.team2.wins).toBe(series.gameCount);
      expect(series.date).toMatch(/^\d{4}-/);
    }
    const searched = listProSeries({ search: "LCS - Split 3 2026", limit: 200 });
    expect(searched.total).toBeGreaterThan(0);
    expect(searched.series.every((series) => series.event === "LCS - Split 3 2026")).toBe(true);
  });

  it("returns a game-by-game replay with 10 real picks per game", () => {
    useRealData();
    const c9 = listProSeries({ teamId: CLOUD9_KIA_TEAM_ID, limit: 100 }).series;
    const longSeries = c9.find((series) => series.gameCount >= 4)!;
    expect(longSeries).toBeDefined();
    const replay = getProSeriesReplay(longSeries.seriesId)!;
    expect(replay.games).toHaveLength(longSeries.gameCount);
    replay.games.forEach((game, index) => {
      expect(game.gameNumber).toBe(index + 1);
      expect(game.bluePicks).toHaveLength(5);
      expect(game.redPicks).toHaveLength(5);
      expect(["blue", "red"]).toContain(game.winner);
      expect(game.bluePicks.map((pick) => pick.role)).toEqual(["top", "jungle", "mid", "bot", "support"]);
    });
    // Sides swap between games in a series.
    expect(replay.games[1].blueTeamId).toBe(replay.games[0].redTeamId);
    expect(getProSeriesReplay("nope")).toBeNull();
  });

  it("forks a What-If from game N with all prior real picks Fearless-locked", () => {
    useRealData();
    const c9 = listProSeries({ teamId: CLOUD9_KIA_TEAM_ID, limit: 100 }).series;
    const series = c9.find((entry) => entry.gameCount >= 4)!;
    const replay = getProSeriesReplay(series.seriesId)!;
    const fork = forkReplayAtGame(replay, 3, "cloud9", "north-circuit");
    expect(fork.fromGame).toBe(3);
    expect(fork.state.gameNumber).toBe(3);
    expect(fork.state.completedGames).toHaveLength(2);
    expect(fork.state.blueTeamId).toBe("cloud9");
    const locked = fearlessLockedChampions(fork.state);
    const prior = new Set(replay.games.slice(0, 2).flatMap((game) => [...game.bluePicks, ...game.redPicks].map((pick) => pick.championId)));
    expect(locked.size).toBe(prior.size);
    for (const id of prior) expect(locked.has(id)).toBe(true);
    expect(fork.lockedChampions).toBe(prior.size);

    const even = forkReplayAtGame(replay, 4, "cloud9", "north-circuit");
    expect(even.state.blueTeamId).toBe("north-circuit");
    const fromStart = forkReplayAtGame(replay, 1, "cloud9", "north-circuit");
    expect(fromStart.state.completedGames).toHaveLength(0);
    const tooFar = forkReplayAtGame(replay, 9, "cloud9", "north-circuit");
    expect(tooFar.fromGame).toBe(Math.min(5, replay.games.length + 1));
  });

  it("adds GRID champions missing from the bundled list", () => {
    useRealData();
    const extra = getGridChampionCatalog();
    expect(extra.length).toBeGreaterThan(50);
    expect(extra.some((champion) => champion.name === "Bard")).toBe(true);
    expect(extra.some((champion) => champion.id === "renata")).toBe(false);
  });

  it("serves the GRID API routes", async () => {
    useRealData();
    const status = await (await statusGET(new Request("http://localhost/api/status"))).json();
    expect(status.dataSource).toBe("grid-starter");
    expect(status.gridStarterLoaded).toBe(true);
    expect(status.cloud9Series).toBe(53);
    expect(status.app).toBe("TeemoStillOpen");

    const teams = await (await teamsGET(new Request("http://localhost/api/grid/teams?search=cloud9"))).json();
    expect(teams.teams[0].teamId).toBe(CLOUD9_KIA_TEAM_ID);

    const cliff = await cliffGET(new Request("http://localhost/api/grid/comfort-cliff?teamId=47351"));
    expect(cliff.status).toBe(200);
    expect((await cliff.json()).players).toHaveLength(5);
    const missing = await cliffGET(new Request("http://localhost/api/grid/comfort-cliff?teamId=0"));
    expect(missing.status).toBe(404);

    const series = await (await seriesGET(new Request("http://localhost/api/grid/series?teamId=47351&limit=5"))).json();
    expect(series.series).toHaveLength(5);
    const replay = await replayGET(new Request("http://localhost/api/grid/series/x"), {
      params: Promise.resolve({ seriesId: series.series[0].seriesId }),
    });
    expect(replay.status).toBe(200);
    expect((await replay.json()).games.length).toBeGreaterThan(0);
  });
});

describe("Bo5 Draft Debt", () => {
  const blue = teamPoolFromProfile(SAMPLE_TEAMS[0]);
  const red = teamPoolFromProfile(SAMPLE_TEAMS[1]);

  it("starts at zero debt in a fresh Game 1", () => {
    const report = computeDraftDebt(applyPreset("fresh-g1"), blue, red);
    expect(report.blue.debtScore).toBe(0);
    expect(report.red.debtScore).toBe(0);
    expect(report.gamesLeft).toBe(5);
    expect(report.blue.curve).toHaveLength(5);
    expect(report.blue.curve[0]).toBe(report.blue.provenTotal);
    expect(report.traps.length).toBeGreaterThan(0);
  });

  it("is deterministic and grows as Fearless lockouts burn proven pools", () => {
    const g3 = computeDraftDebt(applyPreset("jump-g3"), blue, red);
    const g5 = computeDraftDebt(applyPreset("jump-g5"), blue, red);
    const again = computeDraftDebt(applyPreset("jump-g5"), blue, red);
    expect(again).toEqual(g5);
    expect(g3.blue.debtScore).toBeGreaterThan(0);
    expect(g5.blue.provenLeft).toBeLessThanOrEqual(g3.blue.provenLeft);
    for (const side of [g5.blue, g5.red]) {
      expect(side.debtScore).toBeGreaterThanOrEqual(0);
      expect(side.debtScore).toBeLessThanOrEqual(100);
      for (let i = 1; i < side.curve.length; i++) expect(side.curve[i]).toBeLessThanOrEqual(side.curve[i - 1]);
    }
  });

  it("flags a protect stance for the side with more debt", () => {
    const report = computeDraftDebt(applyPreset("jump-g4"), blue, red);
    const diff = report.blue.debtScore - report.red.debtScore;
    if (diff >= 12) {
      expect(report.blue.stance).toBe("protect");
      expect(report.red.stance).toBe("force");
      expect(report.traps.some((trap) => /Protect for/.test(trap.title))).toBe(true);
      expect(report.traps.some((trap) => /Force early/.test(trap.title))).toBe(true);
    }
    expect(report.blue.stance === "protect" && report.red.stance === "protect").toBe(false);
  });

  it("ignores debt in the final game", () => {
    const report = computeDraftDebt(applyPreset("jump-g5"), blue, red);
    expect(report.gamesLeft).toBe(1);
    expect(report.blue.stance).toBe("balanced");
    expect(report.red.stance).toBe("balanced");
  });

  it.skipIf(!hasRealData)("works on real GRID comfort pools", () => {
    useRealData();
    const c9 = getTeamComfortCliff(CLOUD9_KIA_TEAM_ID)!.pool;
    const rival = getTeamComfortCliff(listGridTeams()[1].teamId)!.pool;
    const report = computeDraftDebt(applyPreset("jump-g4"), c9, rival);
    expect(c9.source).toBe("grid-starter");
    expect(report.blue.players).toHaveLength(5);
    expect(report.red.players).toHaveLength(5);
    expect(report.blue.curve).toHaveLength(5);
  });
});
