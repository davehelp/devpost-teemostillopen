import { readGridApiKey } from "@/lib/grid/client";
import { loadStudioDataset } from "@/lib/grid/adapter";
import { getGridStarterStatus } from "@/lib/grid-starter";

export const dynamic = "force-dynamic";

export async function GET() {
  const dataset = await loadStudioDataset();
  const starter = getGridStarterStatus();
  const dataSource = starter.loaded ? "grid-starter" : dataset.meta.source === "grid" ? "grid-live" : "sample";
  return Response.json(
    {
      app: "TeemoStillOpen",
      gridConfigured: Boolean(readGridApiKey()),
      source: dataset.meta.source,
      sourceLabel: dataset.meta.sourceLabel,
      detail: dataset.meta.gridDetail ?? dataset.meta.disclaimer,
      dataSource,
      gridStarterLoaded: starter.loaded,
      gridStarter: starter.counts,
      ...(starter.counts ?? {}),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
