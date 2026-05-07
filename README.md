# Norwegian Brreg Entity Lookup API

A clean REST wrapper over the Brønnøysundregistrene (Brreg) Enhetsregisteret, providing lookup and search of all registered Norwegian legal entities. Data is sourced from the official open Brreg API under the NLOD license and refreshed regularly to reflect the daily updates feed.

## Quick start

```bash
curl -H "Authorization: Bearer YOUR_KEY" https://brreg-entity-lookup.workers.dev/v1/companies
```

## Endpoints

- `GET /healthz` — liveness check (no auth)
- `GET /openapi.json` — machine-readable spec
- `GET /docs` — interactive Swagger UI
- `GET /v1/companies` — list with pagination
- `GET /v1/companies/:id` — single record

Full schema: see `/openapi.json`.

## Pricing

| Tier    | Requests / month | Price |
|---------|------------------|-------|
| Free    | 100              | $0    |
| Starter | 10,000           | $9    |
| Pro     | 100,000          | $29   |

Get a key: https://brreg-entity-lookup.workers.dev/docs

## Source data

This API is a clean wrapper of the public source at https://data.brreg.no/enhetsregisteret/api/docs/index.html.
We refresh the cache on a `0 */6 * * *` schedule.

## License

The wrapped API itself is MIT. Underlying data: see https://data.brreg.no/enhetsregisteret/api/docs/index.html.
