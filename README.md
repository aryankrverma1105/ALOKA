# ALOKA — Complete E-Commerce, Shopify Headless & Manufacturing ERP Platform

ALOKA (*light, radiance, and clarity*) is an integrated luxury architectural lighting platform built for the Indian market. It unifies a warm, minimal editorial React storefront, Shopify Headless Commerce, and a PostgreSQL-backed Manufacturing ERP system in one cohesive TypeScript monorepo.

## Platform Architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| **Storefront, Admin & Staff UI** | React 18, Vite, TypeScript, Tailwind CSS, Framer Motion, TanStack Query | Editorial storefront, interactive `LightDimmer`, Admin Portal (`/admin`), Staff ERP Portal (`/staff`) |
| **Backend API** | Node.js, Express, TypeScript, Zod, Winston | REST API (`/api/v1`), Shopify API proxy, HMAC webhooks, RBAC/permissions, ERP transactions |
| **Database** | PostgreSQL 16 + Prisma ORM | Exclusive database for manufacturing, BOM, inventory, work orders, QC, RBAC, audit logs, and mappings |
| **Commerce Engine** | Shopify Storefront & Admin GraphQL APIs | Authoritative for products, variants, pricing, carts, checkout, payments, orders, and fulfillments |
| **Media Storage** | Cloudinary (signed uploads) | Product images/videos, `LightDimmer` day/night photography, CMS imagery |

## Monorepo Structure

```text
├── apps/
│   ├── api/          # Express + Prisma + PostgreSQL + Shopify + ERP API
│   └── web/          # React + Vite storefront, Admin Portal, Staff Portal
├── packages/
│   └── shared/       # Shared Zod schemas, permissions catalog, constants
├── scripts/          # Ubuntu VM deploy, safe update, backup/restore, Nginx, PM2
└── docs/             # Full technical & operational guides
```

## Quick Start (Windows Local Development)

```powershell
# 1. Copy environment template
Copy-Item .env.example .env

# 2. Install dependencies
npm install

# 3. Start local PostgreSQL via Docker Compose
docker compose up -d

# 4. Generate Prisma client, run migrations, and seed initial data
npm run db:generate
npm run db:migrate
npm run db:seed

# 5. Start API (http://localhost:5000) and Web (http://localhost:5173)
npm run dev
```

### Local URLs
- **Storefront**: http://localhost:5173
- **Admin Portal**: http://localhost:5173/admin
- **Staff ERP Portal**: http://localhost:5173/staff
- **API Base**: http://localhost:5000/api/v1
- **Health Check**: http://localhost:5000/api/v1/health
- **OpenAPI 3.1 Spec**: http://localhost:5000/api/v1/openapi.json

## Documentation Index
1. [ARCHITECTURE.md](docs/ARCHITECTURE.md)
2. [DATABASE.md](docs/DATABASE.md)
3. [API.md](docs/API.md)
4. [SHOPIFY_SETUP.md](docs/SHOPIFY_SETUP.md)
5. [SHOPIFY_SYNC.md](docs/SHOPIFY_SYNC.md)
6. [MANUFACTURING_GUIDE.md](docs/MANUFACTURING_GUIDE.md)
7. [BOM_GUIDE.md](docs/BOM_GUIDE.md)
8. [INVENTORY_GUIDE.md](docs/INVENTORY_GUIDE.md)
9. [PRODUCTION_GUIDE.md](docs/PRODUCTION_GUIDE.md)
10. [QUALITY_GUIDE.md](docs/QUALITY_GUIDE.md)
11. [PERMISSIONS.md](docs/PERMISSIONS.md)
12. [LOCAL_SETUP.md](LOCAL_SETUP.md)
13. [DEPLOYMENT.md](DEPLOYMENT.md)
14. [PRODUCTION_UPDATE.md](PRODUCTION_UPDATE.md)
15. [BACKUP_RESTORE.md](BACKUP_RESTORE.md)
16. [SECURITY.md](docs/SECURITY.md)
