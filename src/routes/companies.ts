import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import type { Env } from "../lib/db";

const CompanySchema = z
  .object({
    organisasjonsnummer: z.string().openapi({
      example: "987654321",
      description: "9-digit Norwegian organization number.",
    }),
    navn: z.string().openapi({ example: "Eksempel AS" }),
    organisasjonsform: z.string().nullable().openapi({ example: "AS" }),
    naeringskode: z.string().nullable().openapi({ example: "62.010" }),
    postnummer: z.string().nullable().openapi({ example: "0150" }),
    kommunenummer: z.string().nullable().openapi({ example: "0301" }),
    stiftelsesdato: z.string().nullable().openapi({ example: "2010-04-12" }),
    antall_ansatte: z.number().int().nullable().openapi({ example: 24 }),
    konkurs: z.boolean().openapi({ example: false }),
    slettet: z.boolean().openapi({ example: false }),
    sist_oppdatert: z
      .string()
      .nullable()
      .openapi({ example: "2026-04-30T12:34:56Z" }),
  })
  .openapi("Company");

type Company = z.infer<typeof CompanySchema>;

const ErrorSchema = z
  .object({
    error: z.object({
      code: z.string().openapi({ example: "not_found" }),
      message: z.string().openapi({ example: "Resource not found" }),
    }),
  })
  .openapi("Error");

const PageSchema = z
  .object({
    data: z.array(CompanySchema),
    next_cursor: z.string().nullable().openapi({
      description:
        "Pass as ?cursor= on the next request. Null when no more results.",
      example: "987654321",
    }),
    limit: z.number().int().openapi({ example: 25 }),
  })
  .openapi("CompanyPage");

const ListQuerySchema = z.object({
  cursor: z
    .string()
    .regex(/^\d{9}$/)
    .optional()
    .openapi({
      param: { name: "cursor", in: "query" },
      description:
        "Primary-key value (organisasjonsnummer) of the last record from the previous page.",
      example: "987654321",
    }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(25)
    .openapi({
      param: { name: "limit", in: "query" },
      description: "Page size (max 100, default 25).",
      example: 25,
    }),
  navn: z
    .string()
    .optional()
    .openapi({
      param: { name: "navn", in: "query" },
      description: "Case-insensitive substring match on legal name.",
    }),
  organisasjonsform: z
    .string()
    .optional()
    .openapi({ param: { name: "organisasjonsform", in: "query" } }),
  naeringskode: z
    .string()
    .optional()
    .openapi({ param: { name: "naeringskode", in: "query" } }),
  postnummer: z
    .string()
    .optional()
    .openapi({ param: { name: "postnummer", in: "query" } }),
  kommunenummer: z
    .string()
    .optional()
    .openapi({ param: { name: "kommunenummer", in: "query" } }),
  konkurs: z
    .enum(["true", "false"])
    .optional()
    .openapi({ param: { name: "konkurs", in: "query" } }),
  slettet: z
    .enum(["true", "false"])
    .optional()
    .openapi({ param: { name: "slettet", in: "query" } }),
});

const IdParamSchema = z.object({
  id: z
    .string()
    .regex(/^\d{9}$/)
    .openapi({
      param: { name: "id", in: "path" },
      description: "9-digit Norwegian organisasjonsnummer.",
      example: "987654321",
    }),
});

const RateLimitSchema = z
  .object({
    error: z.object({
      code: z.literal("rate_limited"),
      message: z.string(),
      retry_after_seconds: z.number().int(),
    }),
  })
  .openapi("RateLimitError");

interface CompanyRow {
  organisasjonsnummer: string;
  navn: string;
  organisasjonsform: string | null;
  naeringskode: string | null;
  postnummer: string | null;
  kommunenummer: string | null;
  stiftelsesdato: string | null;
  antall_ansatte: number | null;
  konkurs: number | boolean | null;
  slettet: number | boolean | null;
  sist_oppdatert: string | null;
}

function rowToCompany(row: CompanyRow): Company {
  return {
    organisasjonsnummer: row.organisasjonsnummer,
    navn: row.navn,
    organisasjonsform: row.organisasjonsform,
    naeringskode: row.naeringskode,
    postnummer: row.postnummer,
    kommunenummer: row.kommunenummer,
    stiftelsesdato: row.stiftelsesdato,
    antall_ansatte: row.antall_ansatte,
    konkurs: Boolean(row.konkurs),
    slettet: Boolean(row.slettet),
    sist_oppdatert: row.sist_oppdatert,
  };
}

const listRoute = createRoute({
  method: "get",
  path: "/v1/companies",
  tags: ["Companies"],
  summary:
    "Search and filter Norwegian entities by name, org form, industry code, municipality, and status.",
  request: { query: ListQuerySchema },
  responses: {
    200: {
      description: "Paginated list of companies.",
      content: { "application/json": { schema: PageSchema } },
    },
    429: {
      description: "Rate limit exceeded.",
      content: { "application/json": { schema: RateLimitSchema } },
    },
  },
});

const detailRoute = createRoute({
  method: "get",
  path: "/v1/companies/{id}",
  tags: ["Companies"],
  summary: "Fetch a single entity by its 9-digit organisasjonsnummer.",
  request: { params: IdParamSchema },
  responses: {
    200: {
      description: "The matching company.",
      content: { "application/json": { schema: CompanySchema } },
    },
    404: {
      description: "No company found for the given organisasjonsnummer.",
      content: { "application/json": { schema: ErrorSchema } },
    },
    429: {
      description: "Rate limit exceeded.",
      content: { "application/json": { schema: RateLimitSchema } },
    },
  },
});

export function registerCompaniesRoutes(
  app: OpenAPIHono<{ Bindings: Env }>,
): void {
  app.openapi(listRoute, async (c) => {
    const q = c.req.valid("query");

    const where: string[] = [];
    const binds: unknown[] = [];

    if (q.cursor) {
      where.push("organisasjonsnummer > ?");
      binds.push(q.cursor);
    }
    if (q.navn) {
      where.push("LOWER(navn) LIKE ?");
      binds.push(`%${q.navn.toLowerCase()}%`);
    }
    if (q.organisasjonsform) {
      where.push("organisasjonsform = ?");
      binds.push(q.organisasjonsform);
    }
    if (q.naeringskode) {
      where.push("naeringskode = ?");
      binds.push(q.naeringskode);
    }
    if (q.postnummer) {
      where.push("postnummer = ?");
      binds.push(q.postnummer);
    }
    if (q.kommunenummer) {
      where.push("kommunenummer = ?");
      binds.push(q.kommunenummer);
    }
    if (q.konkurs !== undefined) {
      where.push("konkurs = ?");
      binds.push(q.konkurs === "true" ? 1 : 0);
    }
    if (q.slettet !== undefined) {
      where.push("slettet = ?");
      binds.push(q.slettet === "true" ? 1 : 0);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const sql = `SELECT organisasjonsnummer, navn, organisasjonsform, naeringskode, postnummer, kommunenummer, stiftelsesdato, antall_ansatte, konkurs, slettet, sist_oppdatert FROM companies ${whereSql} ORDER BY organisasjonsnummer ASC LIMIT ?`;
    binds.push(q.limit);

    const result = await c.env.DB.prepare(sql)
      .bind(...binds)
      .all<CompanyRow>();

    const rows = result.results ?? [];
    const data = rows.map(rowToCompany);
    const next_cursor =
      data.length === q.limit
        ? data[data.length - 1].organisasjonsnummer
        : null;

    return c.json({ data, next_cursor, limit: q.limit }, 200);
  });

  app.openapi(detailRoute, async (c) => {
    const { id } = c.req.valid("param");

    const row = await c.env.DB.prepare(
      "SELECT organisasjonsnummer, navn, organisasjonsform, naeringskode, postnummer, kommunenummer, stiftelsesdato, antall_ansatte, konkurs, slettet, sist_oppdatert FROM companies WHERE organisasjonsnummer = ? LIMIT 1",
    )
      .bind(id)
      .first<CompanyRow>();

    if (!row) {
      return c.json(
        {
          error: {
            code: "not_found",
            message: `No company found for organisasjonsnummer ${id}`,
          },
        },
        404,
      );
    }

    return c.json(rowToCompany(row), 200);
  });
}