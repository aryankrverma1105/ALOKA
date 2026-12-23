# ARCHITECTURE.md — ALOKA System Architecture

## Source-of-Truth Separation
- **Shopify (Commerce Engine)**: Authoritative for public products, variants, pricing, collections, carts, hosted checkout, payments, discounts, orders, refunds, and fulfillments.
- **PostgreSQL (ALOKA ERP)**: Authoritative for manufacturing specifications, BOMs, raw materials, warehouses, inventory movement ledgers, production planning, work orders, scheduling, batches, quality inspections, staff RBAC, audit logs, and `LightDimmer` configurations.

## Request & Integration Flow
1. Browser loads React 18 SPA from Vite (`:5173` locally) or Nginx (`/var/www/aloka/apps/web/dist` in production).
2. Storefront communicates strictly with `/api/v1/*` on the Express backend — Shopify Admin tokens and Cloudinary API secrets **never** reach the browser.
3. Shopify checkout uses the backend Storefront API proxy to create a cart and redirect the customer to Shopify's native `checkoutUrl`.
4. Shopify sends HMAC-signed webhooks to `/api/v1/shopify-webhooks/:topic`, verified via raw request body and stored idempotently in `shopify_webhook_events`.
5. Incoming orders reserve approved finished goods stock transactionally and create `manufacturing_demands` when shortages exist — production never starts automatically without approval.
