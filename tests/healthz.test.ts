import { describe, expect, it } from "vitest";
import { GET } from "../src/app/healthz/route";

describe("GET /healthz", () => {
  it("returns 200 with status ok and no-store caching", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });
});
