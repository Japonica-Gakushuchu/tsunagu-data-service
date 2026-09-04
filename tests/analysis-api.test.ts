import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AnalysisStore } from "../src/analysis-store.js";
import { buildDataService } from "../src/server.js";

describe("analysis data API", () => {
  const apiKey = "test-key-that-is-at-least-32-characters";
  let store: AnalysisStore;

  beforeEach(() => {
    store = new AnalysisStore(":memory:");
  });

  afterEach(() => store.close());

  it("stores an analysis idempotently and returns subject-scoped history", async () => {
    const app = buildDataService({ apiKey, store });
    const headers = { authorization: `Bearer ${apiKey}` };
    const body = {
      call_id: "call-1",
      family_id: "family-1",
      person_id: "person-1",
      transcript: "user: hello",
      analysis: { status: "normal", analysisMetadata: { analyzedAt: "2026-09-01T10:00:00.000Z" } },
      analyzed_at: "2026-09-01T10:00:00.000Z",
    };
    expect((await app.inject({ method: "POST", url: "/api/internal/call-analyses", headers, payload: body })).statusCode).toBe(204);
    expect((await app.inject({ method: "POST", url: "/api/internal/call-analyses", headers, payload: { ...body, transcript: "updated" } })).statusCode).toBe(204);

    const response = await app.inject({
      method: "GET",
      url: "/api/internal/analysis-history?family_id=family-1&person_id=person-1&before=2026-09-02T10:00:00.000Z&max_age_days=30&limit=30",
      headers,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().items).toHaveLength(1);
    expect(response.json().items[0].transcript).toBe("判定: 普段通り");
    expect(JSON.stringify(response.json())).not.toContain("user: hello");
    expect(JSON.stringify(response.json())).not.toContain("updated");
    await app.close();
  });

  it("rejects requests without the internal key", async () => {
    const app = buildDataService({ apiKey, store });
    const response = await app.inject({ method: "GET", url: "/api/internal/analysis-history" });
    expect(response.statusCode).toBe(401);
    await app.close();
  });
});
