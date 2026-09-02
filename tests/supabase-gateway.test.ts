import { describe, expect, it, vi } from "vitest";

import { AnalysisStore } from "../src/analysis-store.js";
import { buildDataService } from "../src/server.js";

describe("Supabase gateway", () => {
  const apiKey = "test-key-that-is-at-least-32-characters";

  it("forwards allowed PostgREST requests with the Supabase secret", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      JSON.stringify([{ id: "record-1" }]),
      { status: 200, headers: { "content-type": "application/json" } },
    ));
    const store = new AnalysisStore(":memory:");
    const app = buildDataService({
      apiKey,
      store,
      supabase: {
        supabaseUrl: "https://project.supabase.co",
        supabaseSecretKey: "supabase-secret",
        fetchImpl,
      },
    });

    const response = await app.inject({
      method: "GET",
      url: "/rest/v1/daily_state?select=id&limit=1",
      headers: { apikey: apiKey },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([{ id: "record-1" }]);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe("https://project.supabase.co/rest/v1/daily_state?select=id&limit=1");
    expect(new Headers(init?.headers).get("apikey")).toBe("supabase-secret");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer supabase-secret");

    await app.close();
    store.close();
  });

  it("rejects unknown resources before contacting Supabase", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const store = new AnalysisStore(":memory:");
    const app = buildDataService({
      apiKey,
      store,
      supabase: {
        supabaseUrl: "https://project.supabase.co",
        supabaseSecretKey: "supabase-secret",
        fetchImpl,
      },
    });

    const response = await app.inject({
      method: "GET",
      url: "/rest/v1/private_table?select=*",
      headers: { apikey: apiKey },
    });

    expect(response.statusCode).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
    await app.close();
    store.close();
  });

  it("keeps the gateway private", async () => {
    const store = new AnalysisStore(":memory:");
    const app = buildDataService({ apiKey, store });
    const response = await app.inject({ method: "GET", url: "/rest/v1/daily_state" });
    expect(response.statusCode).toBe(401);
    await app.close();
    store.close();
  });
});
