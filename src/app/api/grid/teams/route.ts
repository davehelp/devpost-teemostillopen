import { gridAccessDenied } from "@/lib/grid-auth";
import { getGridStarterStatus, listGridEvents, listGridTeams } from "@/lib/grid-starter";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = gridAccessDenied(request);
  if (denied) return denied;
  const url = new URL(request.url);
  const search = url.searchParams.get("search") ?? url.searchParams.get("q") ?? undefined;
  const status = getGridStarterStatus();
  const teams = listGridTeams(search);
  return Response.json(
    {
      source: status.loaded ? "grid-starter" : "sample",
      gridStarterLoaded: status.loaded,
      count: teams.length,
      teams,
      events: listGridEvents(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
