import { OpenAPIHono } from "@hono/zod-openapi";
import { swaggerUI } from "@hono/swagger-ui";
import { apiKey } from "./auth";
import { errorHandler, type ApiError } from "./lib/errors";
import { ensureSchema, type Env } from "./lib/db";
// Routes are appended below this line by the Builder agent. Do not edit manually.
import { registerCompaniesRoutes } from "./routes/companies";

const app = new OpenAPIHono<{ Bindings: Env }>();

app.onError((err, c) => errorHandler(err as Error & ApiError, c));

app.get("/healthz", async (c) => {
  await ensureSchema(c.env.DB);
  return c.json({ ok: true, slug: c.env.PRODUCT_SLUG, time: new Date().toISOString() });
});

app.doc("/openapi.json", {
  openapi: "3.1.0",
  info: { title: "Norwegian Brreg Entity Lookup API", version: "0.1.0", description: "A clean REST wrapper over the Brønnøysundregistrene (Brreg) Enhetsregisteret, providing lookup and search of all registered Norwegian legal entities. Data is sourced from the official open Brreg API under the NLOD license and refreshed regularly to reflect the daily updates feed." },
  servers: [{ url: "https://brreg-entity-lookup.workers.dev" }],
});
app.get("/docs", swaggerUI({ url: "/openapi.json" }));

// Public routes require an API key
app.use("/v1/*", apiKey);

registerCompaniesRoutes(app);

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    // Builder writes the scraper entry here.
    const { runScraper } = await import("./scraper");
    ctx.waitUntil(runScraper(env));
  },
} satisfies ExportedHandler<Env>;
