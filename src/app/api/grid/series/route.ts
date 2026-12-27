import { gridAccessDenied } from "@/lib/grid-auth";
import { isGridStarterLoaded, listProSeries } from "@/lib/grid-starter";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = gridAccessDenied(request);
  if (denied) return denied;
  const url = new URL(request.url);
  const teamId = url.searchParams.get("teamId") || undefined;
  const event = url.searchParams.get("event") || undefined;
  const search = url.searchParams.get("search") ?? url.searchParams.get("q") ?? undefined;
  const limitParam = Number(url.searchParams.get("limit") ?? "25");
  const offsetParam = Number(url.searchParams.get("offset") ?? "0");
  const result = listProSeries({
    teamId,
    event,
    search,
    limit: Number.isFinite(limitParam) ? limitParam : 25,
    offset: Number.isFinite(offsetParam) ? offsetParam : 0,
  });
  const loaded = isGridStarterLoaded();
  return Response.json(
    {
      source: loaded ? "grid-starter" : "sample",
      gridStarterLoaded: loaded,
      total: result.total,
      series: result.series,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
