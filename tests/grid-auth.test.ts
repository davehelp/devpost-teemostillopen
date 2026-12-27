import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isGridAuthorized, judgeCodeMatches } from "../src/lib/grid-auth";
import { resetGridStarterCache } from "../src/lib/grid-starter";
import { GET as statusGET } from "../src/app/api/status/route";
import { GET as teamsGET } from "../src/app/api/grid/teams/route";
import { GET as cliffGET } from "../src/app/api/grid/comfort-cliff/route";
import { GET as seriesGET } from "../src/app/api/grid/series/route";
import { GET as replayGET } from "../src/app/api/grid/series/[seriesId]/route";
import { GET as signalGET } from "../src/app/api/grid/signal-check/route";

const REAL_DIR = path.resolve(__dirname, "..", ".grid-data");
const originalCode = process.env.GRID_JUDGE_CODE;
const originalDir = process.env.GRID_DATA_DIR;
const TEST_CODE = "unit-test-judge-code";

afterEach(() => {
  if (originalCode === undefined) delete process.env.GRID_JUDGE_CODE;
  else process.env.GRID_JUDGE_CODE = originalCode;
  if (originalDir === undefined) delete process.env.GRID_DATA_DIR;
  else process.env.GRID_DATA_DIR = originalDir;
  resetGridStarterCache();
});

function useData() {
  if (fs.existsSync(path.join(REAL_DIR, "meta", "games.csv"))) process.env.GRID_DATA_DIR = REAL_DIR;
  resetGridStarterCache();
}

const routes: Array<[string, (request: Request) => Promise<Response>]> = [
  ["/api/grid/teams", (request) => teamsGET(request)],
  ["/api/grid/comfort-cliff?teamId=47351", (request) => cliffGET(request)],
  ["/api/grid/series?limit=5", (request) => seriesGET(request)],
  ["/api/grid/signal-check", (request) => signalGET(request)],
];

async function replay(query = "", headers?: Record<string, string>) {
  const list = await (await seriesGET(new Request("http://localhost/api/grid/series?limit=1", { headers }))).json();
  const id = list.series?.[0]?.seriesId ?? "1";
  return replayGET(new Request("http://localhost/api/grid/series/" + id + query, { headers }), {
    params: Promise.resolve({ seriesId: String(id) }),
  });
}

describe("GRID judge access gate", () => {
  it("is open when GRID_JUDGE_CODE is unset or blank", async () => {
    useData();
    delete process.env.GRID_JUDGE_CODE;
    expect(isGridAuthorized(new Request("http://localhost/api/grid/teams"))).toEqual({ authorized: true, gated: false });
    process.env.GRID_JUDGE_CODE = "   ";
    expect(isGridAuthorized(new Request("http://localhost/api/grid/teams"))).toEqual({ authorized: true, gated: false });
    for (const [route, handler] of routes) {
      const response = await handler(new Request("http://localhost" + route));
      expect(response.status, route).toBe(200);
    }
    const status = await (await statusGET(new Request("http://localhost/api/status"))).json();
    expect(status.gridAuthorized).toBe(true);
    expect(["open", "sample"]).toContain(status.gridAccessMode);
  });

  it("returns 401 on every GRID route when gated and unauthorized", async () => {
    useData();
    process.env.GRID_JUDGE_CODE = TEST_CODE;
    for (const [route, handler] of routes) {
      const response = await handler(new Request("http://localhost" + route));
      expect(response.status, route).toBe(401);
      expect(response.headers.get("cache-control")).toBe("no-store");
      await expect(response.json()).resolves.toEqual({
        error: "Judge access code required to query official GRID dataset on the public deployment.",
        gated: true,
      });
    }
    const wrong = await teamsGET(new Request("http://localhost/api/grid/teams", { headers: { "x-judge-code": "nope" } }));
    expect(wrong.status).toBe(401);
    const wrongQuery = await teamsGET(new Request("http://localhost/api/grid/teams?judge=nope"));
    expect(wrongQuery.status).toBe(401);

    const status = await (await statusGET(new Request("http://localhost/api/status"))).json();
    expect(status.gridAccessMode).toBe(status.gridStarterLoaded ? "judge-gated" : "sample");
    expect(status.gridAuthorized).toBe(false);
  });

  it("authorizes gated requests with the x-judge-code header", async () => {
    useData();
    process.env.GRID_JUDGE_CODE = TEST_CODE;
    const headers = { "x-judge-code": TEST_CODE };
    for (const [route, handler] of routes) {
      const response = await handler(new Request("http://localhost" + route, { headers }));
      expect(response.status, route).toBe(200);
    }
    const status = await (await statusGET(new Request("http://localhost/api/status", { headers }))).json();
    expect(status.gridAuthorized).toBe(true);
    if (status.gridStarterLoaded) {
      expect((await replay("", headers)).status).toBe(200);
      expect((await replay()).status).toBe(401);
    }
  });

  it("authorizes gated requests with the ?judge= query param", async () => {
    useData();
    process.env.GRID_JUDGE_CODE = " " + TEST_CODE + " ";
    for (const [route, handler] of routes) {
      const joiner = route.includes("?") ? "&" : "?";
      const response = await handler(new Request("http://localhost" + route + joiner + "judge=" + TEST_CODE));
      expect(response.status, route).toBe(200);
    }
    const status = await (await statusGET(new Request("http://localhost/api/status?judge=" + TEST_CODE))).json();
    expect(status.gridAuthorized).toBe(true);
  });

  it("compares codes safely regardless of length", () => {
    expect(judgeCodeMatches(TEST_CODE, TEST_CODE)).toBe(true);
    expect(judgeCodeMatches(TEST_CODE + "-longer", TEST_CODE)).toBe(false);
    expect(judgeCodeMatches("", TEST_CODE)).toBe(false);
  });
});
