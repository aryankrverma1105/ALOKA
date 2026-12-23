import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import {
  env,
  isShopifyAdminConfigured,
  isShopifyStorefrontConfigured,
  isCloudinaryConfigured,
} from '../../config/env.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { ok, parsePagination } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';
import { testShopifyAdminConnection, fetchShopifyLocations } from '../../services/shopifyAdmin.js';
import {
  createShopifyCart,
  getShopifyCart,
  addShopifyCartLines,
  updateShopifyCartLines,
  removeShopifyCartLines,
  applyShopifyCartDiscount,
} from '../../services/shopifyStorefront.js';
import { runFullProductSync, reconcileVariantStockToShopify } from '../../services/shopifySync.js';

export const shopifyRouter = Router();

// --- Public Shopify Headless Cart Proxy (credentials never leave backend) ---
shopifyRouter.post(
  '/cart',
  validate(
    z.object({
      lines: z
        .array(z.object({ merchandiseId: z.string().min(1), quantity: z.number().int().min(1).max(99) }))
        .default([]),
    })
  ),
  asyncHandler(async (req, res) => {
    const cart = await createShopifyCart(req.body.lines);
    ok(res, cart, undefined, 201);
  })
);

shopifyRouter.get(
  '/cart/:cartId',
  asyncHandler(async (req, res) => {
    const cart = await getShopifyCart(decodeURIComponent(String(req.params.cartId)));
    ok(res, cart);
  })
);

shopifyRouter.post(
  '/cart/lines',
  validate(
    z.object({
      cartId: z.string().min(1),
      lines: z.array(z.object({ merchandiseId: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    const cart = await addShopifyCartLines(req.body.cartId, req.body.lines);
    ok(res, cart);
  })
);

shopifyRouter.patch(
  '/cart/lines',
  validate(
    z.object({
      cartId: z.string().min(1),
      lines: z.array(z.object({ id: z.string().min(1), quantity: z.number().int().min(0).max(99) })).min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    const cart = await updateShopifyCartLines(req.body.cartId, req.body.lines);
    ok(res, cart);
  })
);

shopifyRouter.delete(
  '/cart/lines',
  validate(z.object({ cartId: z.string().min(1), lineIds: z.array(z.string().min(1)).min(1) })),
  asyncHandler(async (req, res) => {
    const cart = await removeShopifyCartLines(req.body.cartId, req.body.lineIds);
    ok(res, cart);
  })
);

shopifyRouter.post(
  '/cart/discount',
  validate(z.object({ cartId: z.string().min(1), discountCodes: z.array(z.string()) })),
  asyncHandler(async (req, res) => {
    const cart = await applyShopifyCartDiscount(req.body.cartId, req.body.discountCodes);
    ok(res, cart);
  })
);

// --- Admin / Authorized Staff Shopify Management ---
shopifyRouter.get(
  '/status',
  authenticate,
  requirePermission('shopify.sync.manage'),
  asyncHandler(async (_req, res) => {
    const [mappedProducts, mappedVariants, mappedLocations, recentLogs, webhookCount, failedWebhooks] = await Promise.all([
      prisma.shopifyProductMapping.count(),
      prisma.shopifyVariantMapping.count(),
      prisma.shopifyLocationMapping.count(),
      prisma.shopifySyncLog.findMany({ orderBy: { startedAt: 'desc' }, take: 15 }),
      prisma.shopifyWebhookEvent.count(),
      prisma.shopifyWebhookEvent.count({ where: { status: 'FAILED' } }),
    ]);

    ok(res, {
      storeDomain: env.SHOPIFY_STORE_DOMAIN || null,
      apiVersion: env.SHOPIFY_API_VERSION,
      storefrontConfigured: isShopifyStorefrontConfigured(),
      adminConfigured: isShopifyAdminConfigured(),
      webhookSecretConfigured: Boolean(env.SHOPIFY_WEBHOOK_SECRET),
      inventorySyncEnabled: env.SHOPIFY_INVENTORY_SYNC_ENABLED,
      cloudinaryConfigured: isCloudinaryConfigured(),
      counts: { mappedProducts, mappedVariants, mappedLocations, webhookCount, failedWebhooks },
      recentLogs,
    });
  })
);

shopifyRouter.post(
  '/test-connection',
  authenticate,
  requirePermission('shopify.sync.manage'),
  asyncHandler(async (req, res) => {
    const info = await testShopifyAdminConnection();
    await recordAuditLog({ req, action: 'SHOPIFY_CONNECTION_TESTED', entityType: 'Shopify', changes: { shop: info.shop.myshopifyDomain } });
    ok(res, info.shop);
  })
);

shopifyRouter.post(
  '/sync/products',
  authenticate,
  requirePermission('shopify.sync.manage'),
  asyncHandler(async (req, res) => {
    const log = await runFullProductSync(req.user!.id);
    await recordAuditLog({ req, action: 'SHOPIFY_PRODUCT_SYNC_TRIGGERED', entityType: 'ShopifySyncLog', entityId: log.id });
    ok(res, log);
  })
);

shopifyRouter.get(
  '/locations',
  authenticate,
  requirePermission('shopify.sync.manage'),
  asyncHandler(async (_req, res) => {
    const mappings = await prisma.shopifyLocationMapping.findMany({
      include: { warehouse: true },
      orderBy: { createdAt: 'asc' },
    });
    ok(res, mappings);
  })
);

shopifyRouter.get(
  '/locations/remote',
  authenticate,
  requirePermission('shopify.sync.manage'),
  asyncHandler(async (_req, res) => {
    const remote = await fetchShopifyLocations();
    ok(res, remote);
  })
);

shopifyRouter.post(
  '/locations',
  authenticate,
  requirePermission('shopify.sync.manage'),
  validate(
    z.object({
      shopifyLocationId: z.string().min(1),
      shopifyLocationName: z.string().min(1),
      warehouseId: z.string().uuid(),
      isDefault: z.boolean().default(false),
      syncEnabled: z.boolean().default(true),
    })
  ),
  asyncHandler(async (req, res) => {
    const mapping = await prisma.shopifyLocationMapping.upsert({
      where: { shopifyLocationId: req.body.shopifyLocationId },
      update: req.body,
      create: req.body,
      include: { warehouse: true },
    });
    await recordAuditLog({ req, action: 'SHOPIFY_LOCATION_MAPPED', entityType: 'ShopifyLocationMapping', entityId: mapping.id });
    ok(res, mapping, undefined, 201);
  })
);

shopifyRouter.post(
  '/reconcile-inventory',
  authenticate,
  requirePermission('shopify.sync.manage'),
  validate(z.object({ variantId: z.string().uuid(), warehouseId: z.string().uuid() })),
  asyncHandler(async (req, res) => {
    const result = await reconcileVariantStockToShopify(req.body.variantId, req.body.warehouseId);
    await recordAuditLog({ req, action: 'SHOPIFY_INVENTORY_RECONCILED', entityType: 'ProductVariant', entityId: req.body.variantId, changes: result });
    ok(res, result);
  })
);

shopifyRouter.get(
  '/orders',
  authenticate,
  requirePermission('shopify.orders.view'),
  asyncHandler(async (req, res) => {
    const { page, limit, skip, search } = parsePagination(req.query as Record<string, unknown>);
    const where = search
      ? {
          OR: [
            { orderNumber: { contains: search, mode: 'insensitive' as const } },
            { customerEmail: { contains: search, mode: 'insensitive' as const } },
            { customerName: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};
    const [items, total] = await Promise.all([
      prisma.shopifyOrderMapping.findMany({
        where,
        skip,
        take: limit,
        orderBy: { orderCreatedAt: 'desc' },
        include: {
          demands: { include: { variant: { include: { product: { select: { title: true } } } } } },
          allocations: true,
        },
      }),
      prisma.shopifyOrderMapping.count({ where }),
    ]);
    ok(res, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

shopifyRouter.get(
  '/customers',
  authenticate,
  requirePermission('shopify.customers.view'),
  asyncHandler(async (req, res) => {
    const { page, limit, skip, search } = parsePagination(req.query as Record<string, unknown>);
    const where = {
      userType: 'CUSTOMER' as const,
      deletedAt: null,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, email: true, phone: true, shopifyCustomerId: true, isActive: true, lastLoginAt: true, createdAt: true },
      }),
      prisma.user.count({ where }),
    ]);
    ok(res, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

shopifyRouter.get(
  '/webhooks',
  authenticate,
  requirePermission('shopify.sync.manage'),
  asyncHandler(async (_req, res) => {
    const events = await prisma.shopifyWebhookEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    ok(res, events);
  })
);
