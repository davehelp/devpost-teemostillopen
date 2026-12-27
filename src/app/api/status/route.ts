import { readGridApiKey } from "@/lib/grid/client";
import { loadStudioDataset } from "@/lib/grid/adapter";
import { getGridStarterStatus } from "@/lib/grid-starter";
import { gridAccessMode, isGridAuthorized } from "@/lib/grid-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const dataset = await loadStudioDataset();
  const starter = getGridStarterStatus();
  const access = isGridAuthorized(request);
  const dataSource = starter.loaded ? "grid-starter" : dataset.meta.source === "grid" ? "grid-live" : "sample";
  return Response.json(
    {
      app: "TeemoStillOpen",
      gridConfigured: Boolean(readGridApiKey()),
      source: dataset.meta.source,
      sourceLabel: dataset.meta.sourceLabel,
      detail: dataset.meta.gridDetail ?? dataset.meta.disclaimer,
      dataSource,
      // Stays true while judge-gated so the UI can offer the unlock bar; only high-level counts are exposed here.
      gridStarterLoaded: starter.loaded,
      gridAccessMode: gridAccessMode(starter.loaded),
      gridAuthorized: access.authorized,
      gridStarter: starter.counts,
      ...(starter.counts ?? {}),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
