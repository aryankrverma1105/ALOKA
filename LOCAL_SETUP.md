# LOCAL_SETUP.md — Windows Local-First Setup Guide

## Prerequisites
1. **Node.js 20+** (tested on Node 24)
2. **Docker Desktop for Windows** (used to run PostgreSQL 16 locally without installing Postgres globally)
3. **Git**

## Step-by-Step Setup

```powershell
# 1. Copy env template
Copy-Item .env.example .env
Copy-Item .env.example apps/api/.env

# 2. Install all workspace packages
npm install

# 3. Start local PostgreSQL container (bound to 127.0.0.1:5432)
docker compose up -d

# 4. Verify PostgreSQL is healthy
docker compose ps

# 5. Generate Prisma client & create/apply database migrations
npm run db:generate
npm run db:migrate

# 6. Run idempotent development seed
npm run db:seed

# 7. Launch API + Storefront together
npm run dev
```

## Default Local Seed Accounts (Development Only)
Change these values in `.env` before seeding any shared environment.
- **Admin**: `admin@aloka.in` / `AlokaAdmin#2026!`
- **Manufacturing Manager**: `manufacturing@aloka.in` / `AlokaTemp#2026!`
- **Production Supervisor**: `supervisor@aloka.in` / `AlokaTemp#2026!`
- **Quality Inspector**: `quality@aloka.in` / `AlokaTemp#2026!`
- **Inventory Manager**: `inventory@aloka.in` / `AlokaTemp#2026!`

## Running Without Shopify or Cloudinary Credentials
The platform boots and operates locally with PostgreSQL seed data even before Shopify/Cloudinary tokens are added. Storefront checkout and live Shopify sync endpoints will clearly report which environment variables need to be populated in Admin → Shopify Connection.

## Running Automated Tests & Builds
```powershell
npm run typecheck
npm run test
npm run build
```
