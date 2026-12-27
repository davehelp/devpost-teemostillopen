import { SAMPLE_CHAMPIONS } from "./champions";
import { SAMPLE_MATCHUPS, SAMPLE_SYNERGIES } from "./relations";
import { SAMPLE_PATCHES, buildSampleGames } from "./sampleGames";
import { SAMPLE_TEAMS } from "./teams";
import type { StudioDataset } from "../types";

let cached: StudioDataset | null = null;

export function getSampleDataset(): StudioDataset {
  if (cached) return cached;
  cached = {
    meta: {
      source: "sample",
      sourceLabel: "Sample Pro Dataset",
      patchFocus: "16.23",
      patches: SAMPLE_PATCHES,
      generatedAt: "2026-12-23T00:00:00.000Z",
      disclaimer:
        "Illustrative pro-meta sample for coaching workflows. Champion names are used descriptively. Handles, rates, and series results are studio sample values, not official GRID or league statistics.",
    },
    champions: SAMPLE_CHAMPIONS,
    teams: SAMPLE_TEAMS,
    matchups: SAMPLE_MATCHUPS,
    synergies: SAMPLE_SYNERGIES,
    games: buildSampleGames(),
  };
  return cached;
}
