import Fastify, { type FastifyInstance } from "fastify";

import { AnalysisStore } from "./analysis-store.js";
import { historyQuerySchema, storedAnalysisSchema } from "./contracts.js";
import { forwardSupabaseRequest, SupabaseGatewayError, type SupabaseGatewayConfig } from "./supabase-gateway.js";

export function buildDataService(input: {
  apiKey: string;
  store: AnalysisStore;
  supabase?: SupabaseGatewayConfig;
}): FastifyInstance {
  const app = Fastify({ logger: false });

  app.addHook("onRequest", async (request, reply) => {
    if (request.url === "/health") return;
    if (request.headers.authorization !== `Bearer ${input.apiKey}` && request.headers.apikey !== input.apiKey) {
      return reply.code(401).send({ error: "unauthorized" });
    }
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.all("/rest/v1/*", async (request, reply) => {
    if (!input.supabase) return reply.code(503).send({ error: "supabase_not_configured" });
    try {
      const result = await forwardSupabaseRequest(input.supabase, {
        method: request.method,
        url: request.url,
        headers: request.headers,
        ...(request.body === undefined ? {} : { body: request.body }),
      });
      Object.entries(result.headers).forEach(([name, value]) => reply.header(name, value));
      return reply.code(result.status).send(result.body);
    } catch (error) {
      if (error instanceof SupabaseGatewayError) return reply.code(error.status).send({ error: error.code });
      return reply.code(503).send({ error: "supabase_unavailable" });
    }
  });

  app.get("/api/internal/analysis-history", async (request, reply) => {
    const query = historyQuerySchema.safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_request" });
    const items = input.store.history({
      familyId: query.data.family_id,
      personId: query.data.person_id,
      before: query.data.before,
      maxAgeDays: query.data.max_age_days,
      limit: query.data.limit,
      ...(query.data.exclude_call_id
        ? { excludeCallId: query.data.exclude_call_id }
        : {}),
    });
    return { items };
  });

  app.post("/api/internal/call-analyses", async (request, reply) => {
    const body = storedAnalysisSchema.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_request" });
    input.store.save(body.data);
    return reply.code(204).send();
  });

  return app;
}
