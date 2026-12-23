import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const warehousesRouter = Router();

warehousesRouter.get(
  '/',
  authenticate,
  requirePermission('inventory.view'),
  asyncHandler(async (_req, res) => {
    const items = await prisma.warehouse.findMany({
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      include: {
        locations: { orderBy: { code: 'asc' } },
        shopifyLocationMappings: true,
        _count: { select: { inventoryBalances: true, workOrders: true } },
      },
    });
    ok(res, items);
  })
);

warehousesRouter.post(
  '/',
  authenticate,
  requirePermission('warehouses.manage'),
  validate(
    z.object({
      code: z.string().trim().min(2).max(32),
      name: z.string().trim().min(2).max(160),
      city: z.string().max(100).optional(),
      state: z.string().max(100).optional(),
      address: z.string().max(500).optional(),
      isDefault: z.boolean().default(false),
    })
  ),
  asyncHandler(async (req, res) => {
    const created = await prisma.warehouse.create({ data: req.body });
    await recordAuditLog({ req, action: 'WAREHOUSE_CREATED', entityType: 'Warehouse', entityId: created.id, changes: req.body });
    ok(res, created, undefined, 201);
  })
);

warehousesRouter.post(
  '/:id/locations',
  authenticate,
  requirePermission('warehouses.manage'),
  validate(
    z.object({
      code: z.string().trim().min(1).max(32),
      name: z.string().trim().min(2).max(160),
      zone: z.string().max(64).optional(),
      binType: z.string().max(32).default('STORAGE'),
    })
  ),
  asyncHandler(async (req, res) => {
    const wh = await prisma.warehouse.findUnique({ where: { id: String(req.params.id) } });
    if (!wh) throw AppError.notFound('Warehouse not found');
    const loc = await prisma.warehouseLocation.create({
      data: { warehouseId: wh.id, ...req.body },
    });
    await recordAuditLog({ req, action: 'WAREHOUSE_LOCATION_CREATED', entityType: 'WarehouseLocation', entityId: loc.id });
    ok(res, loc, undefined, 201);
  })
);
