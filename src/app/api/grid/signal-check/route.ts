import { computeEmpiricalSignalCheck } from "@/lib/grid-starter";
import { gridAccessDenied } from "@/lib/grid-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = gridAccessDenied(request);
  if (denied) return denied;
  return Response.json(computeEmpiricalSignalCheck(), { headers: { "cache-control": "no-store" } });
}
