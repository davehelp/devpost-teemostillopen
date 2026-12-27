import { CLOUD9_KIA_TEAM_ID, getTeamComfortCliff } from "@/lib/grid-starter";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const teamId = url.searchParams.get("teamId") || CLOUD9_KIA_TEAM_ID;
  const cliff = getTeamComfortCliff(teamId);
  if (!cliff) {
    return Response.json({ error: "Unknown team " + teamId }, { status: 404, headers: { "cache-control": "no-store" } });
  }
  return Response.json(cliff, { headers: { "cache-control": "no-store" } });
}
