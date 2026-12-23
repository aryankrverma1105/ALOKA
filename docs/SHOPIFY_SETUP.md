# SHOPIFY_SETUP.md — Headless App & Credentials Setup

1. In Shopify Admin → **Settings → Apps and sales channels → Develop apps**, create a custom app named `ALOKA Platform`.
2. Configure **Storefront API scopes**: `unauthenticated_read_product_listings`, `unauthenticated_read_product_inventory`, `unauthenticated_write_checkouts`, `unauthenticated_read_checkouts`.
3. Configure **Admin API scopes**: `read_products`, `read_orders`, `read_inventory`, `write_inventory`, `read_locations`, `read_fulfillments`.
4. Install the app and copy the generated tokens into `.env`:
   ```env
   SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
   SHOPIFY_STOREFRONT_ACCESS_TOKEN=shpat_or_storefront_token
   SHOPIFY_ADMIN_ACCESS_TOKEN=shpat_admin_token
   SHOPIFY_API_VERSION=2025-10
   SHOPIFY_WEBHOOK_SECRET=your_webhook_signing_secret
   ```
5. Register HTTPS webhooks pointing to `https://your-domain/api/v1/shopify-webhooks/{topic}` for:
   - `products/create`, `products/update`, `products/delete`
   - `orders/create`, `orders/updated`, `orders/cancelled`
   - `refunds/create`, `fulfillments/create`, `fulfillments/update`, `inventory_levels/update`
