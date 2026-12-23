import { Router } from 'express';
import { z } from 'zod';
import { BomStatus } from '@prisma/client';
import { bomItemInputSchema } from '@aloka/shared';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';
import { calculateBomRequirements } from '../../services/erpCalculations.js';

export const bomRouter = Router();

bomRouter.get(
  '/',
  authenticate,
  requirePermission('bom.view'),
  asyncHandler(async (_req, res) => {
    const boms = await prisma.billOfMaterial.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        product: { select: { id: true, title: true, slug: true } },
        variant: { select: { id: true, sku: true, title: true } },
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: {
            approvedBy: { select: { name: true, email: true } },
            items: {
              orderBy: { sortOrder: 'asc' },
              include: {
                rawMaterial: { include: { unit: true } },
                unit: true,
              },
            },
          },
        },
      },
    });
    ok(res, boms);
  })
);

bomRouter.post(
  '/',
  authenticate,
  requirePermission('bom.edit'),
  validate(
    z.object({
      code: z.string().trim().min(2).max(64),
      name: z.string().trim().min(2).max(180),
      productId: z.string().uuid(),
      variantId: z.string().uuid().nullable().optional(),
      description: z.string().max(1000).optional(),
      laborCostPaise: z.number().int().min(0).default(0),
      overheadPaise: z.number().int().min(0).default(0),
      yieldQuantity: z.number().positive().default(1),
      items: z.array(bomItemInputSchema).min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    const { items, laborCostPaise, overheadPaise, yieldQuantity, ...bomData } = req.body;
    const bom = await prisma.billOfMaterial.create({
      data: {
        ...bomData,
        versions: {
          create: {
            versionNumber: 1,
            label: 'v1.0 — Draft',
            status: BomStatus.DRAFT,
            laborCostPaise,
            overheadPaise,
            yieldQuantity,
            items: { create: items },
          },
        },
      },
      include: { versions: { include: { items: { include: { rawMaterial: true, unit: true } } } } },
    });
    await recordAuditLog({ req, action: 'BOM_CREATED', entityType: 'BillOfMaterial', entityId: bom.id, changes: { code: bom.code } });
    ok(res, bom, undefined, 201);
  })
);

bomRouter.post(
  '/:bomId/versions',
  authenticate,
  requirePermission('bom.edit'),
  validate(
    z.object({
      label: z.string().min(2).max(120),
      laborCostPaise: z.number().int().min(0).default(0),
      overheadPaise: z.number().int().min(0).default(0),
      yieldQuantity: z.number().positive().default(1),
      notes: z.string().max(1000).optional(),
      items: z.array(bomItemInputSchema).min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    const bom = await prisma.billOfMaterial.findUnique({
      where: { id: String(req.params.bomId) },
      include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
    });
    if (!bom) throw AppError.notFound('BOM not found');
    const nextVersion = (bom.versions[0]?.versionNumber ?? 0) + 1;
    const version = await prisma.bomVersion.create({
      data: {
        bomId: bom.id,
        versionNumber: nextVersion,
        label: req.body.label,
        status: BomStatus.DRAFT,
        laborCostPaise: req.body.laborCostPaise,
        overheadPaise: req.body.overheadPaise,
        yieldQuantity: req.body.yieldQuantity,
        notes: req.body.notes,
        items: { create: req.body.items },
      },
      include: { items: { include: { rawMaterial: true, unit: true } } },
    });
    await recordAuditLog({ req, action: 'BOM_VERSION_CREATED', entityType: 'BomVersion', entityId: version.id, changes: { versionNumber: nextVersion } });
    ok(res, version, undefined, 201);
  })
);

bomRouter.post(
  '/versions/:versionId/approve',
  authenticate,
  requirePermission('bom.approve'),
  asyncHandler(async (req, res) => {
    const version = await prisma.bomVersion.findUnique({ where: { id: String(req.params.versionId) }, include: { items: true } });
    if (!version) throw AppError.notFound('BOM version not found');
    if (version.items.length === 0) throw AppError.badRequest('Cannot approve an empty BOM version');

    const updated = await prisma.bomVersion.update({
      where: { id: version.id },
      data: {
        status: BomStatus.APPROVED,
        approvedByUserId: req.user!.id,
        approvedAt: new Date(),
        effectiveFrom: version.effectiveFrom ?? new Date(),
      },
    });
    await recordAuditLog({ req, action: 'BOM_VERSION_APPROVED', entityType: 'BomVersion', entityId: updated.id });
    ok(res, updated);
  })
);

bomRouter.post(
  '/versions/:versionId/calculate',
  authenticate,
  requirePermission('bom.view'),
  validate(z.object({ targetQuantity: z.number().int().min(1).max(100000), warehouseId: z.string().uuid().optional() })),
  asyncHandler(async (req, res) => {
    const version = await prisma.bomVersion.findUnique({
      where: { id: String(req.params.versionId) },
      include: {
        items: { include: { rawMaterial: true, unit: true } },
      },
    });
    if (!version) throw AppError.notFound('BOM version not found');

    const rmIds = version.items.map((i) => i.rawMaterialId);
    const balances = await prisma.inventoryBalance.findMany({
      where: {
        itemType: 'RAW_MATERIAL',
        rawMaterialId: { in: rmIds },
        ...(req.body.warehouseId ? { warehouseId: req.body.warehouseId } : {}),
      },
    });
    const availMap = new Map<string, number>();
    for (const b of balances) {
      if (!b.rawMaterialId) continue;
      const avail = Math.max(0, Number(b.onHandQty) - Number(b.reservedQty) - Number(b.quarantineQty));
      availMap.set(b.rawMaterialId, (availMap.get(b.rawMaterialId) ?? 0) + avail);
    }

    const result = calculateBomRequirements({
      items: version.items.map((i) => ({
        rawMaterialId: i.rawMaterialId,
        rawMaterialSku: i.rawMaterial.sku,
        rawMaterialName: i.rawMaterial.name,
        quantity: Number(i.quantity),
        wastagePercent: Number(i.wastagePercent),
        unitCostPaise: i.rawMaterial.unitCostPaise,
        unitSymbol: i.unit.symbol,
      })),
      targetQuantity: req.body.targetQuantity,
      yieldQuantity: Number(version.yieldQuantity),
      availableStockByMaterial: availMap,
      laborCostPaise: version.laborCostPaise,
      overheadPaise: version.overheadPaise,
    });

    ok(res, result);
  })
);
