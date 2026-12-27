import { loadStudioDataset } from "@/lib/grid/adapter";
import { getGridChampionCatalog, getGridStarterStatus } from "@/lib/grid-starter";

export const dynamic = "force-dynamic";

export async function GET() {
  const dataset = await loadStudioDataset();
  const starter = getGridStarterStatus();
  // Real pro series use champions outside the bundled sample list; add them so
  // What-If replays can be drafted on the board.
  const extra = starter.loaded ? getGridChampionCatalog() : [];
  const known = new Set(dataset.champions.map((champion) => champion.id));
  const champions = [...dataset.champions, ...extra.filter((champion) => !known.has(champion.id))];
  return Response.json(
    {
      ...dataset,
      champions,
      gridStarter: starter.loaded ? starter.counts : null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
