import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { computeEmpiricalSignalCheck, resetGridStarterCache } from "../src/lib/grid-starter";
import { teemoStatus } from "../src/lib/draft/teemoStatus";
import { applyPreset } from "../src/lib/draft/presets";
import { SAMPLE_CHAMPIONS } from "../src/lib/data/champions";

const REAL_DIR = path.resolve(__dirname, "..", ".grid-data");
const hasRealData = fs.existsSync(path.join(REAL_DIR, "meta", "games.csv"));
const originalDir = process.env.GRID_DATA_DIR;

afterEach(() => {
  if (originalDir === undefined) delete process.env.GRID_DATA_DIR;
  else process.env.GRID_DATA_DIR = originalDir;
  resetGridStarterCache();
});

describe("computeEmpiricalSignalCheck", () => {
  it("reports not loaded when GRID data is missing", () => {
    process.env.GRID_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "teemo-signal-"));
    resetGridStarterCache();
    const result = computeEmpiricalSignalCheck();
    expect(result.loaded).toBe(false);
    expect(result.decidedGames).toBe(0);
  });

  it.runIf(hasRealData)("measures Comfort Reserve Advantage on real GRID games from Game 3 onward", () => {
    process.env.GRID_DATA_DIR = REAL_DIR;
    resetGridStarterCache();
    const result = computeEmpiricalSignalCheck();
    expect(result.loaded).toBe(true);
    expect(result.source).toBe("grid-starter");
    expect(result.gamesConsidered).toBe(result.decidedGames + result.tiedGames);
    expect(result.advantage.teamGames).toBe(result.decidedGames);
    expect(result.advantage.wins + result.disadvantage.wins).toBe(result.decidedGames);
    expect(result.byGameNumber.every((entry) => entry.gameNumber >= 3)).toBe(true);
    expect(result.byGameNumber.reduce((sum, entry) => sum + entry.decidedGames, 0)).toBe(result.decidedGames);
    if (result.decidedGames > 0) {
      expect(result.advantage.winRate).toBeGreaterThanOrEqual(0);
      expect(result.advantage.winRate).toBeLessThanOrEqual(100);
    }
    // Deterministic
    expect(computeEmpiricalSignalCheck()).toEqual(result);
  });
});

describe("teemoStatus", () => {
  it("starts as Still Open and decrements when champions are banned or picked", () => {
    const fresh = applyPreset("fresh-g1");
    const start = teemoStatus(fresh, SAMPLE_CHAMPIONS);
    expect(start.locked).toBe(false);
    expect(start.label).toBe("Teemo Status: Still Open · " + start.remaining + " champs left");
    const used = { ...fresh, actions: [{ step: 0, side: "blue" as const, type: "ban" as const, championId: SAMPLE_CHAMPIONS[0].id }] };
    expect(teemoStatus(used, SAMPLE_CHAMPIONS).remaining).toBe(start.remaining - 1);
  });

  it("flips to Teemo Locked when Teemo is picked", () => {
    const fresh = applyPreset("fresh-g1");
    const champions = [...SAMPLE_CHAMPIONS, { ...SAMPLE_CHAMPIONS[0], id: "teemo", name: "Teemo" }];
    const picked = { ...fresh, actions: [{ step: 6, side: "blue" as const, type: "pick" as const, championId: "teemo" }] };
    expect(teemoStatus(picked, champions).label).toBe("Teemo Locked (G1)");
  });
});
