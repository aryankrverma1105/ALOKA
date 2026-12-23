# DATABASE.md — PostgreSQL & Prisma Schema

**Database**: PostgreSQL 16 (exclusively — MySQL and MongoDB are strictly prohibited).  
**ORM**: Prisma ORM with UUID primary keys, foreign keys, indexes, JSONB columns, UTC timestamps, and integer paise for all monetary fields.

## Domain Groups (40+ Tables)
- **Authentication & RBAC**: `users`, `refresh_sessions`, `password_reset_tokens`, `roles`, `permissions`, `role_permissions`, `staff_profiles`, `staff_permission_overrides`, `audit_logs`
- **Catalog, LightDimmer & Shopify Mappings**: `categories` (6 core editable slots), `collections`, `collection_products`, `products`, `product_variants`, `product_images`, `product_dimmers`, `shopify_product_mappings`, `shopify_variant_mappings`, `shopify_location_mappings`, `shopify_webhook_events`, `shopify_sync_logs`
- **Manufacturing ERP**: `units_of_measure`, `raw_material_categories`, `raw_materials`, `bill_of_materials`, `bom_versions`, `bom_items`, `warehouses`, `warehouse_locations`, `inventory_balances`, `inventory_movements`, `stock_reservations`, `stock_transfers`, `work_centers`, `production_plans`, `work_orders`, `work_order_materials`, `production_operations`, `production_logs`, `production_batches`, `quality_inspections`, `quality_checklist_items`, `quality_defects`
- **Commerce Demand Integration**: `shopify_order_mappings`, `manufacturing_demands`, `order_allocations`
- **CMS & Settings**: `cms_pages`, `cms_sections`, `cms_versions`, `navigation_items`, `site_settings`, `testimonials`, `banners`

Schema location: `apps/api/prisma/schema.prisma`.  
Seed script: `apps/api/prisma/seed.ts` (fully idempotent).
