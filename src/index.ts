import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import { AnalysisStore } from "./analysis-store.js";
import { buildDataService } from "./server.js";

const apiKey = process.env.INTERNAL_API_KEY;
if (!apiKey || apiKey.length < 32) {
  throw new Error("INTERNAL_API_KEY must contain at least 32 characters");
}
const databasePath = resolve(
  process.cwd(),
  process.env.DATABASE_PATH ?? "data/tsunagu.db",
);
await mkdir(dirname(databasePath), { recursive: true });
const store = new AnalysisStore(databasePath);
const app = buildDataService({
  apiKey,
  store,
  supabase: {
    supabaseUrl: process.env.SUPABASE_URL ?? "",
    supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  },
});
app.addHook("onClose", async () => store.close());
await app.listen({
  host: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? "5060"),
});
