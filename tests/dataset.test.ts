import { describe, expect, it } from "vitest";
import { getSampleDataset } from "../src/lib/data/sampleDataset";
import { championTendencies, howToWinCards, rolePoolDropoff } from "../src/lib/model/scouting";
import { briefToMarkdown, buildPrepBrief } from "../src/lib/export/brief";
import { applyPreset } from "../src/lib/draft/presets";

describe("Sample dataset and scouting", () => {
  const dataset = getSampleDataset();

  it("ships 45+ champions and four complete team profiles", () => {
    expect(dataset.champions.length).toBeGreaterThanOrEqual(45);
    expect(dataset.teams).toHaveLength(4);
    expect(dataset.teams.map((team) => team.id)).toContain("cloud9");
    for (const team of dataset.teams) {
      expect(team.players).toHaveLength(5);
      expect(team.players.every((player) => player.comfort.length >= 5)).toBe(true);
    }
    expect(dataset.games.length).toBeGreaterThan(30);
    expect(dataset.meta.sourceLabel).toBe("Sample Pro Dataset");
  });

  it("answers the coach scouting questions with sample sizes", () => {
    const filters = { teamId: "cloud9", patch: "all" as const, side: "all" as const, stage: "fearless" as const };
    const tendencies = championTendencies(dataset, filters);
    expect(tendencies.length).toBeGreaterThan(0);
    expect(tendencies[0].games).toBeGreaterThan(0);
    const dropoff = rolePoolDropoff(dataset, "cloud9", "all");
    expect(dropoff).toHaveLength(5);
    const cards = howToWinCards(dataset, filters);
    expect(cards.map((card) => card.id)).toEqual(["objectives", "pinch", "scaling", "checklist"]);
  });

  it("exports a markdown prep brief", () => {
    const brief = buildPrepBrief(applyPreset("jump-g4"), dataset, {
      teamId: "north-circuit",
      patch: "all",
      side: "all",
      stage: "all",
    });
    const markdown = briefToMarkdown(brief, dataset);
    expect(markdown).toContain("TeemoStillOpen Prep Brief");
    expect(markdown).toContain("Fearless lockouts");
    expect(brief.series.fearlessLocked.length).toBe(30);
  });
});
