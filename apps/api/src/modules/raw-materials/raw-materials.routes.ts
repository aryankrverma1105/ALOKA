import { Router } from 'express';
import { z } from 'zod';
import { rawMaterialSchema } from '@aloka/shared';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok, parsePagination } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const rawMaterialsRouter = Router();

rawMaterialsRouter.get(
  '/meta',
  authenticate,
  requirePermission('inventory.view'),
  asyncHandler(async (_req, res) => {
    const [units, categories] = await Promise.all([
      prisma.unitOfMeasure.findMany({ orderBy: { code: 'asc' } }),
      prisma.rawMaterialCategory.findMany({ orderBy: { name: 'asc' } }),
    ]);
    ok(res, { units, categories });
  })
);

rawMaterialsRouter.get(
  '/',
  authenticate,
  requirePermission('inventory.view'),
  asyncHandler(async (req, res) => {
    const { page, limit, skip, search } = parsePagination(req.query as Record<string, unknown>);
    const where = {
      deletedAt: null,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { sku: { contains: search, mode: 'insensitive' as const } },
              { preferredSupplier: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      prisma.rawMaterial.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          unit: true,
          category: true,
          inventoryBalances: { where: { itemType: 'RAW_MATERIAL' }, include: { warehouse: { select: { id: true, code: true, name: true } } } },
        },
      }),
      prisma.rawMaterial.count({ where }),
    ]);

    const enriched = items.map((item) => {
      const totalOnHand = item.inventoryBalances.reduce((s, b) => s + Number(b.onHandQty), 0);
      const totalReserved = item.inventoryBalances.reduce((s, b) => s + Number(b.reservedQty), 0);
      const available = Math.max(0, totalOnHand - totalReserved);
      return {
        ...item,
        totalOnHand,
        totalReserved,
        available,
        isLowStock: available <= Number(item.reorderLevel),
      };
    });

    ok(res, enriched, { page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

rawMaterialsRouter.post(
  '/',
  authenticate,
  requirePermission('raw_materials.manage'),
  validate(rawMaterialSchema),
  asyncHandler(async (req, res) => {
    const created = await prisma.rawMaterial.create({
      data: req.body,
      include: { unit: true, category: true },
    });
    await recordAuditLog({ req, action: 'RAW_MATERIAL_CREATED', entityType: 'RawMaterial', entityId: created.id, changes: req.body });
    ok(res, created, undefined, 201);
  })
);

rawMaterialsRouter.patch(
  '/:id',
  authenticate,
  requirePermission('raw_materials.manage'),
  validate(rawMaterialSchema.partial()),
  asyncHandler(async (req, res) => {
    const existing = await prisma.rawMaterial.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw AppError.notFound('Raw material not found');
    const updated = await prisma.rawMaterial.update({
      where: { id: existing.id },
      data: req.body,
      include: { unit: true, category: true },
    });
    await recordAuditLog({ req, action: 'RAW_MATERIAL_UPDATED', entityType: 'RawMaterial', entityId: updated.id, changes: req.body });
    ok(res, updated);
  })
);

rawMaterialsRouter.post(
  '/categories',
  authenticate,
  requirePermission('raw_materials.manage'),
  validate(z.object({ name: z.string().min(2), slug: z.string().min(2), description: z.string().optional() })),
  asyncHandler(async (req, res) => {
    const cat = await prisma.rawMaterialCategory.create({ data: req.body });
    ok(res, cat, undefined, 201);
  })
);
