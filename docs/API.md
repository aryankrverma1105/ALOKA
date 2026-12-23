# API.md — REST API Reference (`/api/v1`)

Interactive machine-readable OpenAPI 3.1 schema: `GET /api/v1/openapi.json`.

## Key Endpoint Groups
- `GET /api/v1/health` — API + PostgreSQL liveness check
- `/api/v1/auth/*` — CSRF, customer registration, login, refresh token rotation, logout, password change/reset
- `/api/v1/products`, `/api/v1/categories`, `/api/v1/collections` — Catalog & `LightDimmer` config
- `/api/v1/shopify/*` — Storefront Cart proxy, Admin connection test, full product sync, orders, customers, location mappings
- `/api/v1/shopify-webhooks/:topic` — Raw-body HMAC-verified idempotent webhook receiver
- `/api/v1/media/sign` — Signed Cloudinary upload params
- `/api/v1/raw-materials`, `/api/v1/warehouses`, `/api/v1/inventory/*` — Transaction-safe inventory ledger
- `/api/v1/bom/*` — Versioned multi-level BOM, approval gate, requirements calculator
- `/api/v1/manufacturing/dashboard`, `/api/v1/production/*`, `/api/v1/work-orders/*`, `/api/v1/quality/*` — Full ERP execution
- `/api/v1/staff/*`, `/api/v1/permissions/*`, `/api/v1/audit-logs`, `/api/v1/reports/overview`, `/api/v1/cms/*`

All mutations validate payloads with Zod and enforce CSRF + server-side permission checks.
