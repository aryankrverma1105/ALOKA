import { Router } from 'express';
import { z } from 'zod';
import { dimmerConfigSchema } from '@aloka/shared';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok, parsePagination } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const productsRouter = Router();

// Public storefront listing
productsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { page, limit, skip, search, sortOrder } = parsePagination(req.query as Record<string, unknown>);
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : undefined;
    const collectionSlug = typeof req.query.collection === 'string' ? req.query.collection.trim() : undefined;
    const featured = req.query.featured === 'true' ? true : undefined;
    const includeUnpublished = req.query.includeUnpublished === 'true';

    const where = {
      deletedAt: null,
      ...(includeUnpublished ? {} : { isPublished: true }),
      ...(featured !== undefined ? { isFeatured: featured } : {}),
      ...(categorySlug ? { category: { slug: categorySlug } } : {}),
      ...(collectionSlug ? { collections: { some: { collection: { slug: collectionSlug } } } } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' as const } },
              { subtitle: { contains: search, mode: 'insensitive' as const } },
              { material: { contains: search, mode: 'insensitive' as const } },
              { variants: { some: { sku: { contains: search, mode: 'insensitive' as const } } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isFeatured: 'desc' }, { createdAt: sortOrder }],
        include: {
          category: { select: { id: true, name: true, slug: true, code: true } },
          images: { orderBy: { sortOrder: 'asc' } },
          dimmer: true,
          variants: { where: { isActive: true }, include: { shopifyMapping: true }, orderBy: { pricePaise: 'asc' } },
          shopifyMapping: true,
          collections: { include: { collection: { select: { id: true, title: true, slug: true } } } },
        },
      }),
      prisma.product.count({ where }),
    ]);

    ok(res, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

// Public or admin product detail by slug or UUID
productsRouter.get(
  '/:idOrSlug',
  asyncHandler(async (req, res) => {
    const idOrSlug = String(req.params.idOrSlug);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const product = await prisma.product.findFirst({
      where: isUuid ? { id: idOrSlug, deletedAt: null } : { slug: idOrSlug, deletedAt: null },
      include: {
        category: true,
        images: { orderBy: { sortOrder: 'asc' } },
        dimmer: true,
        variants: {
          include: {
            shopifyMapping: true,
            inventoryBalances: { where: { itemType: 'FINISHED_GOOD' }, include: { warehouse: { select: { id: true, name: true, code: true } } } },
          },
          orderBy: { pricePaise: 'asc' },
        },
        shopifyMapping: true,
        collections: { include: { collection: true } },
        boms: { include: { versions: { orderBy: { versionNumber: 'desc' } } } },
      },
    });
    if (!product) throw AppError.notFound('Product not found');
    ok(res, product);
  })
);

const createProductSchema = z.object({
  title: z.string().trim().min(2).max(200),
  slug: z.string().trim().min(2).max(200),
  subtitle: z.string().max(240).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  editorialNote: z.string().max(2000).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  designer: z.string().max(150).nullable().optional(),
  material: z.string().max(500).nullable().optional(),
  dimensions: z.string().max(250).nullable().optional(),
  weightGrams: z.number().int().min(0).nullable().optional(),
  wattage: z.number().min(0).nullable().optional(),
  lumens: z.number().int().min(0).nullable().optional(),
  cctKelvin: z.number().int().min(1000).max(10000).nullable().optional(),
  cri: z.number().int().min(50).max(100).nullable().optional(),
  bulbType: z.string().max(200).nullable().optional(),
  ipRating: z.string().max(32).nullable().optional(),
  leadTimeDays: z.number().int().min(0).default(14),
  warrantyYears: z.number().int().min(0).default(3),
  isPublished: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
  imageUrl: z.string().trim().min(1).nullable().optional(),
  nightImageUrl: z.string().trim().min(1).nullable().optional(),
  variants: z
    .array(
      z.object({
        sku: z.string().trim().min(2).max(64),
        title: z.string().trim().min(1).max(120),
        finish: z.string().max(100).nullable().optional(),
        colorHex: z.string().max(16).nullable().optional(),
        pricePaise: z.number().int().min(0),
        compareAtPricePaise: z.number().int().min(0).nullable().optional(),
      })
    )
    .optional(),
});

productsRouter.post(
  '/',
  authenticate,
  requirePermission('products.edit'),
  validate(createProductSchema),
  asyncHandler(async (req, res) => {
    const { variants, imageUrl, nightImageUrl, ...rest } = req.body;
    const product = await prisma.product.create({
      data: {
        ...rest,
        source: 'LOCAL_DRAFT',
        ...(variants?.length ? { variants: { create: variants } } : {}),
        ...(imageUrl
          ? {
              images: {
                create: { url: imageUrl, altText: rest.title, isPrimary: true, sortOrder: 0 },
              },
            }
          : {}),
        // Automatically enable interactive day/night dimmer on every newly created product
        dimmer: {
          create: {
            enabled: true,
            dayImageUrl: imageUrl ?? null,
            dayAltText: `${rest.title} — daylight view`,
            nightImageUrl: nightImageUrl ?? null,
            nightAltText: nightImageUrl ? `${rest.title} — illuminated night view` : null,
            minVal: 100,
            maxVal: 2000,
            initialVal: 100,
            step: 1,
          },
        },
      },
      include: { variants: true, category: true, dimmer: true, images: true },
    });
    await recordAuditLog({ req, action: 'PRODUCT_CREATED', entityType: 'Product', entityId: product.id, changes: { title: product.title } });
    ok(res, product, undefined, 201);
  })
);

const updateSpecsSchema = z.object({
  subtitle: z.string().max(240).nullable().optional(),
  editorialNote: z.string().max(2000).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  designer: z.string().max(150).nullable().optional(),
  material: z.string().max(500).nullable().optional(),
  dimensions: z.string().max(250).nullable().optional(),
  weightGrams: z.number().int().min(0).nullable().optional(),
  wattage: z.number().min(0).nullable().optional(),
  lumens: z.number().int().min(0).nullable().optional(),
  cctKelvin: z.number().int().min(1000).max(10000).nullable().optional(),
  cri: z.number().int().min(50).max(100).nullable().optional(),
  bulbType: z.string().max(200).nullable().optional(),
  ipRating: z.string().max(32).nullable().optional(),
  leadTimeDays: z.number().int().min(0).optional(),
  warrantyYears: z.number().int().min(0).optional(),
  isFeatured: z.boolean().optional(),
  seoTitle: z.string().max(200).nullable().optional(),
  seoDescription: z.string().max(400).nullable().optional(),
  // Commerce fields allowed only when NOT Shopify-authoritative
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().max(5000).nullable().optional(),
  isPublished: z.boolean().optional(),
  // Optional drag-and-drop media & dimmer updates
  imageUrl: z.string().trim().nullable().optional(),
  nightImageUrl: z.string().trim().nullable().optional(),
  dimmerEnabled: z.boolean().optional(),
  // Optional primary variant updates (allowed only for non-Shopify-synced products)
  primaryVariant: z
    .object({
      id: z.string().uuid().optional(),
      sku: z.string().trim().min(2).max(64).optional(),
      title: z.string().trim().min(1).max(120).optional(),
      finish: z.string().max(100).nullable().optional(),
      pricePaise: z.number().int().min(0).optional(),
      shopifyInventoryQty: z.number().int().min(0).optional(),
    })
    .optional(),
});

productsRouter.patch(
  '/:id',
  authenticate,
  requirePermission('products.edit'),
  validate(updateSpecsSchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.product.findUnique({
      where: { id: String(req.params.id) },
      include: { shopifyMapping: true, images: { orderBy: { sortOrder: 'asc' } }, variants: true },
    });
    if (!existing) throw AppError.notFound('Product not found');

    const { imageUrl, nightImageUrl, dimmerEnabled, primaryVariant, ...productData } = req.body;
    const isShopifyAuthoritative = existing.source === 'SHOPIFY' && Boolean(existing.shopifyMapping);

    // Enforce Source-of-Truth Policy: Shopify-synced products reject local commerce title/description/price overwrites
    if (isShopifyAuthoritative) {
      delete productData.title;
      delete productData.description;
      delete productData.isPublished;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: existing.id },
        data: productData,
      });

      if (imageUrl !== undefined) {
        const cleanImg = imageUrl?.trim() || null;
        const primary = existing.images[0];
        if (cleanImg) {
          if (primary) {
            await tx.productImage.update({ where: { id: primary.id }, data: { url: cleanImg, isPrimary: true } });
          } else {
            await tx.productImage.create({
              data: { productId: existing.id, url: cleanImg, altText: productData.title || existing.title, isPrimary: true, sortOrder: 0 },
            });
          }
        }
      }

      if (imageUrl !== undefined || nightImageUrl !== undefined || dimmerEnabled !== undefined) {
        const currentDimmer = await tx.productDimmer.findUnique({ where: { productId: existing.id } });
        await tx.productDimmer.upsert({
          where: { productId: existing.id },
          update: {
            ...(dimmerEnabled !== undefined ? { enabled: dimmerEnabled } : {}),
            ...(imageUrl !== undefined ? { dayImageUrl: imageUrl?.trim() || null } : {}),
            ...(nightImageUrl !== undefined ? { nightImageUrl: nightImageUrl?.trim() || null } : {}),
          },
          create: {
            productId: existing.id,
            enabled: dimmerEnabled ?? true,
            dayImageUrl: imageUrl?.trim() || existing.images[0]?.url || null,
            nightImageUrl: nightImageUrl?.trim() || null,
            minVal: currentDimmer?.minVal ?? 100,
            maxVal: currentDimmer?.maxVal ?? 2000,
            initialVal: currentDimmer?.initialVal ?? 100,
            step: currentDimmer?.step ?? 1,
          },
        });
      }

      if (primaryVariant && !isShopifyAuthoritative) {
        const targetId = primaryVariant.id || existing.variants[0]?.id;
        if (targetId) {
          await tx.productVariant.update({
            where: { id: targetId },
            data: {
              ...(primaryVariant.sku ? { sku: primaryVariant.sku } : {}),
              ...(primaryVariant.title ? { title: primaryVariant.title } : {}),
              ...(primaryVariant.finish !== undefined ? { finish: primaryVariant.finish } : {}),
              ...(primaryVariant.pricePaise !== undefined ? { pricePaise: primaryVariant.pricePaise } : {}),
              ...(primaryVariant.shopifyInventoryQty !== undefined ? { shopifyInventoryQty: primaryVariant.shopifyInventoryQty } : {}),
            },
          });
        }
      }

      return tx.product.findUnique({
        where: { id: existing.id },
        include: { category: true, images: { orderBy: { sortOrder: 'asc' } }, dimmer: true, variants: { orderBy: { pricePaise: 'asc' } }, shopifyMapping: true },
      });
    });

    await recordAuditLog({ req, action: 'PRODUCT_UPDATED', entityType: 'Product', entityId: existing.id, changes: productData });
    ok(res, updated);
  })
);

productsRouter.delete(
  '/:id',
  authenticate,
  requirePermission('products.edit'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw AppError.notFound('Product not found');
    await prisma.product.update({ where: { id }, data: { deletedAt: new Date(), isPublished: false } });
    await recordAuditLog({ req, action: 'PRODUCT_ARCHIVED', entityType: 'Product', entityId: id });
    ok(res, { archived: true });
  })
);

// LightDimmer configuration
productsRouter.put(
  '/:id/dimmer',
  authenticate,
  requirePermission('products.dimmer.edit'),
  validate(dimmerConfigSchema),
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findUnique({ where: { id: String(req.params.id) } });
    if (!product) throw AppError.notFound('Product not found');

    const dimmer = await prisma.productDimmer.upsert({
      where: { productId: product.id },
      update: req.body,
      create: { productId: product.id, ...req.body },
    });
    await recordAuditLog({
      req,
      action: 'LIGHT_DIMMER_UPDATED',
      entityType: 'ProductDimmer',
      entityId: dimmer.id,
      changes: { productId: product.id, enabled: dimmer.enabled },
    });
    ok(res, dimmer);
  })
);

productsRouter.delete(
  '/:id/dimmer',
  authenticate,
  requirePermission('products.dimmer.edit'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    await prisma.productDimmer.deleteMany({ where: { productId: id } });
    await recordAuditLog({ req, action: 'LIGHT_DIMMER_REMOVED', entityType: 'Product', entityId: id });
    ok(res, { removed: true });
  })
);
