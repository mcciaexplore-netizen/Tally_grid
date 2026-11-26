import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  it("returns 200 with a fixed body and no-store caching", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("exposes nothing but the status field (no versions, env or timestamps)", async () => {
    const body = (await GET().json()) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(["status"]);
  });
});
