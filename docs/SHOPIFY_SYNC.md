# SHOPIFY_SYNC.md — Synchronization & Reconciliation Policy

## Product Sync
- **Checksum idempotency**: Unchanged Shopify products are skipped during repeated sync runs.
- **No duplicates**: Mapped via unique `shopify_product_id` and `shopify_variant_id`.
- **Safe field merge**: Sync updates Shopify-authoritative fields (`title`, `description`, `pricePaise`, `isPublished`, images) without wiping ALOKA manufacturing specs, BOMs, or `LightDimmer` images.

## Order → Demand → Reservation
1. Verify `X-Shopify-Hmac-Sha256` against the raw request body.
2. Check `shopify_webhook_events.webhook_id` for idempotency.
3. Upsert `shopify_order_mappings`.
4. Reserve eligible approved finished goods stock and log `RESERVATION` movements.
5. Create `manufacturing_demands` for shortages without auto-starting production.
6. On cancellation (`orders/cancelled`), release active reservations and record `RESERVATION_RELEASE`.

## Outbound Inventory Sync
Controlled by `SHOPIFY_INVENTORY_SYNC_ENABLED=true` and explicit `shopify_location_mappings`. Never blindly overwrites unmapped Shopify locations.
