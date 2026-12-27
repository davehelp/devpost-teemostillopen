import { describe, expect, it } from "vitest";
import { applyAction, availableChampions, commitCurrentGame, undoAction } from "../src/lib/draft/engine";
import {
  fearlessLockedChampions,
  fearlessPressureScore,
  isChampionSelectable,
  remainingComfortGauges,
} from "../src/lib/draft/fearless";
import { applyPreset, lockedCountForPreset, PRESET_PRIOR_GAMES } from "../src/lib/draft/presets";
import { getSampleDataset } from "../src/lib/data/sampleDataset";
import { SAMPLE_TEAMS } from "../src/lib/data/teams";

describe("Fearless lockout engine", () => {
  it("starts Game 1 with an open pool", () => {
    const state = applyPreset("fresh-g1");
    expect(state.gameNumber).toBe(1);
    expect(fearlessLockedChampions(state).size).toBe(0);
    expect(isChampionSelectable(state, "aatrox")).toBe(true);
  });

  it("locks every champion picked in earlier games and ignores prior bans", () => {
    const state = applyPreset("jump-g3");
    const locked = fearlessLockedChampions(state);
    expect(locked.size).toBe(20);
    expect(locked.get("aatrox")).toBe(1);
    expect(locked.get("azir")).toBe(2);
    expect(isChampionSelectable(state, "aatrox")).toBe(false);
    // Game 1 red ban of K'Sante does not lock K'Sante by itself; Game 2 pick does.
    expect(PRESET_PRIOR_GAMES[0].redBans).toContain("ksante");
    expect(locked.get("ksante")).toBe(2);
    // A ban-only champion from Game 1 stays available if never picked.
    expect(PRESET_PRIOR_GAMES[0].blueBans).toContain("leesin");
    expect(locked.has("leesin")).toBe(false);
    expect(isChampionSelectable(state, "leesin")).toBe(true);
  });

  it("applies Game 4 and Game 5 lockout counts from the series presets", () => {
    expect(lockedCountForPreset("jump-g3")).toBe(20);
    expect(lockedCountForPreset("jump-g4")).toBe(30);
    expect(lockedCountForPreset("jump-g5")).toBe(40);
    const game5 = applyPreset("jump-g5");
    expect(fearlessLockedChampions(game5).size).toBe(40);
    expect(availableChampions(game5).length).toBe(getSampleDataset().champions.length - 40);
  });

  it("refuses a Fearless-locked pick or ban", () => {
    const state = applyPreset("jump-g4");
    expect(() => applyAction(state, "aatrox")).toThrow(/Fearless-locked/);
  });

  it("makes a current-game pick selectable again after undo", () => {
    let state = applyPreset("fresh-g1");
    for (const championId of ["leesin", "pantheon", "jayce", "darius", "camille", "sion"]) {
      state = applyAction(state, championId);
    }
    state = applyAction(state, "aatrox");
    expect(isChampionSelectable(state, "aatrox")).toBe(false);

    const undone = undoAction(state);
    expect(isChampionSelectable(undone, "aatrox")).toBe(true);
    expect(availableChampions(undone).some((champion) => champion.id === "aatrox")).toBe(true);
  });

  it.each([
    { presetId: "jump-g3", gameNumber: 3 },
    { presetId: "jump-g4", gameNumber: 4 },
    { presetId: "jump-g5", gameNumber: 5 },
  ] as const)("keeps a ban-only champion available in Game $gameNumber", ({ presetId, gameNumber }) => {
    const state = applyPreset(presetId);
    const banOnlyChampion = "leesin";

    expect(state.gameNumber).toBe(gameNumber);

    expect(PRESET_PRIOR_GAMES[0].blueBans).toContain(banOnlyChampion);
    expect(state.completedGames.every((game) => ![...game.bluePicks, ...game.redPicks].includes(banOnlyChampion))).toBe(true);
    expect(isChampionSelectable(state, banOnlyChampion)).toBe(true);
    expect(availableChampions(state).some((champion) => champion.id === banOnlyChampion)).toBe(true);
  });

  it("carries completed-game picks into the next Fearless game", () => {
    let state = applyPreset("fresh-g1");
    const sequence = [
      "leesin", "pantheon", "jayce", "darius", "camille", "sion",
      "aatrox", "gnar", "sejuani", "vi", "ahri", "orianna",
      "jinx", "kaisa", "lulu", "nautilus",
      "xayah", "rakan", "azir", "renekton",
    ];
    for (const championId of sequence) {
      state = applyAction(state, championId);
    }
    expect(state.actions).toHaveLength(20);
    const next = commitCurrentGame(state);
    expect(next.gameNumber).toBe(2);
    expect(fearlessLockedChampions(next).size).toBe(10);
    expect(isChampionSelectable(next, "aatrox")).toBe(false);
    expect(isChampionSelectable(next, "leesin")).toBe(true);
  });

  it("locks all champions picked across Games 1–5 after Game 5 is committed", () => {
    let state = applyPreset("fresh-g1");
    const pickedChampionIds: string[] = [];

    for (let gameNumber = 1; gameNumber <= 5; gameNumber += 1) {
      for (let actionNumber = 0; actionNumber < 20; actionNumber += 1) {
        const champion = availableChampions(state)[0];
        if (!champion) throw new Error(`no champion available for Game ${gameNumber}`);
        state = applyAction(state, champion.id);
      }
      pickedChampionIds.push(...state.actions.filter((action) => action.type === "pick").map((action) => action.championId));
      state = commitCurrentGame(state);
    }

    expect(state.completedGames).toHaveLength(5);
    expect(state.actions).toHaveLength(20);
    expect(pickedChampionIds).toHaveLength(50);
    expect(fearlessLockedChampions(state).size).toBe(50);
    for (const championId of pickedChampionIds) {
      expect(fearlessLockedChampions(state).has(championId)).toBe(true);
      expect(isChampionSelectable(state, championId)).toBe(false);
      expect(availableChampions(state).some((champion) => champion.id === championId)).toBe(false);
    }
    expect(() => commitCurrentGame(state)).toThrow(/Series is already complete/);
    expect(() => applyAction(state, "leesin")).toThrow(/Series is already complete/);
  });

  it("shrinks remaining comfort pools as Fearless games accumulate", () => {
    const cloud9 = SAMPLE_TEAMS.find((team) => team.id === "cloud9");
    if (!cloud9) throw new Error("missing Cloud9");
    const game1 = remainingComfortGauges(cloud9, applyPreset("fresh-g1"));
    const game5 = remainingComfortGauges(cloud9, applyPreset("jump-g5"));
    const remaining1 = game1.reduce((sum, gauge) => sum + gauge.remaining, 0);
    const remaining5 = game5.reduce((sum, gauge) => sum + gauge.remaining, 0);
    expect(remaining5).toBeLessThan(remaining1);
    expect(game5.some((gauge) => gauge.pinched)).toBe(true);
  });

  it("reports no available champion once the series is complete", () => {
    let state = applyPreset("jump-g5");
    for (let actionNumber = 0; actionNumber < 20; actionNumber += 1) {
      const champion = availableChampions(state)[0];
      if (!champion) throw new Error("no champion available in Game 5");
      state = applyAction(state, champion.id);
    }
    expect(availableChampions(state).length).toBeGreaterThan(0);
    const complete = commitCurrentGame(state);
    expect(availableChampions(complete)).toHaveLength(0);
    for (const champion of getSampleDataset().champions) {
      expect(isChampionSelectable(complete, champion.id)).toBe(false);
    }
  });

  it("keeps Fearless pressure independent from current-game bans and picks", () => {
    const cloud9 = SAMPLE_TEAMS.find((team) => team.id === "cloud9");
    if (!cloud9) throw new Error("missing Cloud9");
    let state = applyPreset("fresh-g1");
    const fearlessOnly = { includeCurrentGame: false };
    const before = remainingComfortGauges(cloud9, state, fearlessOnly);
    for (const championId of ["aatrox", "vi", "ksante", "maokai"]) {
      state = applyAction(state, championId);
    }
    expect(remainingComfortGauges(cloud9, state, fearlessOnly)).toEqual(before);
    expect(fearlessPressureScore(remainingComfortGauges(cloud9, state, fearlessOnly))).toBe(0);
    // The live comfort gauges still reflect champions used in the current game.
    const liveBefore = remainingComfortGauges(cloud9, applyPreset("fresh-g1")).reduce((sum, g) => sum + g.remaining, 0);
    const liveAfter = remainingComfortGauges(cloud9, state).reduce((sum, g) => sum + g.remaining, 0);
    expect(liveAfter).toBeLessThan(liveBefore);
  });

  it("starts each preset on the side that normal game advancement would reach", () => {
    const sequence = [
      "leesin", "pantheon", "jayce", "darius", "camille", "sion",
      "aatrox", "gnar", "sejuani", "vi", "ahri", "orianna",
      "jinx", "kaisa", "lulu", "nautilus",
      "xayah", "rakan", "azir", "renekton",
    ];
    let played = applyPreset("fresh-g1");
    const sidesByGame = new Map<number, { blue: string; red: string }>();
    for (let gameNumber = 1; gameNumber <= 5; gameNumber += 1) {
      sidesByGame.set(gameNumber, { blue: played.blueTeamId, red: played.redTeamId });
      if (gameNumber === 5) break;
      for (const championId of sequence) {
        if (played.actions.length >= 20) break;
        if (isChampionSelectable(played, championId)) played = applyAction(played, championId);
      }
      while (played.actions.length < 20) {
        const champion = availableChampions(played)[0];
        if (!champion) throw new Error("no champion available");
        played = applyAction(played, champion.id);
      }
      played = commitCurrentGame(played);
    }

    const presets = [
      { presetId: "fresh-g1", gameNumber: 1 },
      { presetId: "jump-g3", gameNumber: 3 },
      { presetId: "jump-g4", gameNumber: 4 },
      { presetId: "jump-g5", gameNumber: 5 },
    ] as const;
    for (const { presetId, gameNumber } of presets) {
      const preset = applyPreset(presetId);
      const expected = sidesByGame.get(gameNumber);
      expect({ blue: preset.blueTeamId, red: preset.redTeamId }).toEqual(expected);
    }
    const game4 = applyPreset("jump-g4");
    expect(game4.blueTeamId).toBe("north-circuit");
    expect(game4.redTeamId).toBe("cloud9");
  });
});
