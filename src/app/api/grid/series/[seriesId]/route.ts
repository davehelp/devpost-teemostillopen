import { gridAccessDenied } from "@/lib/grid-auth";
import { getProSeriesReplay, isGridStarterLoaded } from "@/lib/grid-starter";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ seriesId: string }> }) {
  const denied = gridAccessDenied(request);
  if (denied) return denied;
  const { seriesId } = await context.params;
  if (!isGridStarterLoaded()) {
    return Response.json(
      { error: "GRID starter dataset not loaded. Run npm run sync:grid-data.", gridStarterLoaded: false },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
  const replay = getProSeriesReplay(seriesId);
  if (!replay) {
    return Response.json(
      { error: "Unknown or invalid series " + seriesId },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }
  return Response.json(replay, { headers: { "cache-control": "no-store" } });
}
