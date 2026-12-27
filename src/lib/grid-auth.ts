import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Optional judge access gate for the official GRID starter dataset routes.
 *
 * - GRID_JUDGE_CODE unset or empty  -> "open": every request is authorized
 *   (local development, or a judge running the repo with npm run sync:grid-data).
 * - GRID_JUDGE_CODE set            -> "judge-gated": /api/grid/* requires the code,
 *   sent either as the "x-judge-code" request header or as the "?judge=" query param.
 */

export type GridAccessMode = "open" | "judge-gated" | "sample";

export interface GridAuthResult {
  authorized: boolean;
  gated: boolean;
}

export const GRID_JUDGE_HEADER = "x-judge-code";
export const GRID_JUDGE_QUERY_PARAM = "judge";

export function readGridJudgeCode(env: Record<string, string | undefined> = process.env): string {
  return env.GRID_JUDGE_CODE?.trim() || "";
}

export function isGridJudgeGated(): boolean {
  return readGridJudgeCode() !== "";
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Constant-time comparison: both inputs are hashed to equal-length SHA-256 buffers first. */
export function judgeCodeMatches(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false;
  return timingSafeEqual(digest(candidate), digest(expected));
}

export function isGridAuthorized(request: Request): GridAuthResult {
  const expected = readGridJudgeCode();
  if (!expected) return { authorized: true, gated: false };
  const headerCode = request.headers.get(GRID_JUDGE_HEADER)?.trim() ?? "";
  let queryCode = "";
  try {
    queryCode = new URL(request.url).searchParams.get(GRID_JUDGE_QUERY_PARAM)?.trim() ?? "";
  } catch {
    queryCode = "";
  }
  const authorized = judgeCodeMatches(headerCode, expected) || judgeCodeMatches(queryCode, expected);
  return { authorized, gated: true };
}

export const GRID_JUDGE_REQUIRED_ERROR = "Judge access code required to query official GRID dataset on the public deployment.";

/** Returns a 401 response when the request may not read official GRID data, otherwise null. */
export function gridAccessDenied(request: Request): Response | null {
  const { authorized } = isGridAuthorized(request);
  if (authorized) return null;
  return Response.json(
    { error: GRID_JUDGE_REQUIRED_ERROR, gated: true },
    { status: 401, headers: { "cache-control": "no-store" } },
  );
}

export function gridAccessMode(starterLoaded: boolean): GridAccessMode {
  if (!starterLoaded) return "sample";
  return isGridJudgeGated() ? "judge-gated" : "open";
}
