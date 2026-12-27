import { describe, expect, it } from "vitest";
import { applyAction } from "../src/lib/draft/engine";
import { applyPreset } from "../src/lib/draft/presets";
import { getSampleDataset } from "../src/lib/data/sampleDataset";
import { recommendNextActions } from "../src/lib/model/recommend";
import { evaluateWinRate, momentumSeries } from "../src/lib/model/winrate";

describe("Win-rate estimator determinism", () => {
  const dataset = getSampleDataset();

  it("returns the same snapshot for the same draft state", () => {
    let state = applyPreset("fresh-g1");
    state = applyAction(state, "renekton");
    state = applyAction(state, "leesin");
    state = applyAction(state, "aatrox");
    const first = evaluateWinRate(state, dataset);
    const second = evaluateWinRate(state, dataset);
    expect(second).toEqual(first);
    expect(first.blueWinRate + first.redWinRate).toBeCloseTo(1, 4);
    expect(first.factors).toHaveLength(5);
    expect(first.factors.every((factor) => factor.sample.n > 0)).toBe(true);
  });

  it("builds a deterministic  momentum series that grows with each action", () => {
    let state = applyPreset("jump-g4");
    state = applyAction(state, "leesin");
    state = applyAction(state, "jayce");
    const seriesA = momentumSeries(state, dataset);
    const seriesB = momentumSeries(state, dataset);
    expect(seriesA).toEqual(seriesB);
    expect(seriesA).toHaveLength(3);
    expect(seriesA[0].step).toBe(0);
    expect(seriesA[2].step).toBe(2);
  });

  it("never recommends a Fearless-locked champion", () => {
    const state = applyPreset("jump-g5");
    const locked = new Set(
      state.completedGames.flatMap((game) => [...game.bluePicks, ...game.redPicks]),
    );
    const recommendations = recommendNextActions(state, dataset, 8);
    expect(recommendations.length).toBeGreaterThan(0);
    for (const entry of recommendations) {
      expect(locked.has(entry.championId)).toBe(false);
    }
    const again = recommendNextActions(state, dataset, 8);
    expect(again).toEqual(recommendations);
  });
});
