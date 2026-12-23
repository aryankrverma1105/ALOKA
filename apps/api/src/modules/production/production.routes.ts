import { Router } from 'express';
import { z } from 'zod';
import { PriorityLevel, ProductionPlanStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok } from '../../utils/http.js';
import { generateDocCode } from '../../utils/crypto.js';
import { recordAuditLog } from '../../utils/audit.js';
import { calculateBomRequirements } from '../../services/erpCalculations.js';

export const productionRouter = Router();

productionRouter.get(
  '/plans',
  authenticate,
  requirePermission('production.view'),
  asyncHandler(async (_req, res) => {
    const plans = await prisma.productionPlan.findMany({
      orderBy: [{ plannedStart: 'asc' }, { createdAt: 'desc' }],
      include: {
        variant: { include: { product: { select: { title: true, slug: true } } } },
        _count: { select: { workOrders: true } },
      },
    });
    ok(res, plans);
  })
);

productionRouter.post(
  '/plans',
  authenticate,
  requirePermission('production.plan'),
  validate(
    z.object({
      title: z.string().trim().min(3).max(200),
      variantId: z.string().uuid(),
      targetQuantity: z.number().int().min(1).max(10000),
      plannedStart: z.string().datetime().or(z.string().min(8)),
      plannedEnd: z.string().datetime().or(z.string().min(8)),
      priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
      notes: z.string().max(1000).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const variant = await prisma.productVariant.findUnique({ where: { id: req.body.variantId } });
    if (!variant) throw AppError.notFound('Product variant not found');

    // Check latest approved BOM material availability automatically
    const bom = await prisma.billOfMaterial.findFirst({
      where: {
        OR: [{ variantId: variant.id }, { productId: variant.productId }],
        isActive: true,
      },
      include: {
        versions: {
          where: { status: 'APPROVED' },
          orderBy: { versionNumber: 'desc' },
          take: 1,
          include: { items: { include: { rawMaterial: true, unit: true } } },
        },
      },
    });

    let materialReady = false;
    let shortageSummary: unknown = null;
    const approvedVer = bom?.versions[0];
    if (approvedVer) {
      const rmIds = approvedVer.items.map((i) => i.rawMaterialId);
      const balances = await prisma.inventoryBalance.findMany({
        where: { itemType: 'RAW_MATERIAL', rawMaterialId: { in: rmIds } },
      });
      const availMap = new Map<string, number>();
      for (const b of balances) {
        if (!b.rawMaterialId) continue;
        availMap.set(
          b.rawMaterialId,
          (availMap.get(b.rawMaterialId) ?? 0) + Math.max(0, Number(b.onHandQty) - Number(b.reservedQty))
        );
      }
      const calc = calculateBomRequirements({
        items: approvedVer.items.map((i) => ({
          rawMaterialId: i.rawMaterialId,
          rawMaterialSku: i.rawMaterial.sku,
          rawMaterialName: i.rawMaterial.name,
          quantity: Number(i.quantity),
          wastagePercent: Number(i.wastagePercent),
          unitCostPaise: i.rawMaterial.unitCostPaise,
          unitSymbol: i.unit.symbol,
        })),
        targetQuantity: req.body.targetQuantity,
        yieldQuantity: Number(approvedVer.yieldQuantity),
        availableStockByMaterial: availMap,
        laborCostPaise: approvedVer.laborCostPaise,
        overheadPaise: approvedVer.overheadPaise,
      });
      materialReady = calc.materialReady;
      shortageSummary = calc.requirements.filter((r) => r.shortageQty > 0);
    }

    const plan = await prisma.productionPlan.create({
      data: {
        planNumber: generateDocCode('PP'),
        title: req.body.title,
        variantId: variant.id,
        targetQuantity: req.body.targetQuantity,
        plannedStart: new Date(req.body.plannedStart),
        plannedEnd: new Date(req.body.plannedEnd),
        priority: req.body.priority as PriorityLevel,
        status: ProductionPlanStatus.DRAFT,
        materialReady,
        shortageSummary: shortageSummary ? JSON.parse(JSON.stringify(shortageSummary)) : undefined,
        notes: req.body.notes,
      },
      include: { variant: { include: { product: true } } },
    });

    await recordAuditLog({ req, action: 'PRODUCTION_PLAN_CREATED', entityType: 'ProductionPlan', entityId: plan.id });
    ok(res, plan, undefined, 201);
  })
);

productionRouter.get(
  '/work-centers',
  authenticate,
  requirePermission('production.view'),
  asyncHandler(async (_req, res) => {
    const centers = await prisma.workCenter.findMany({
      orderBy: { code: 'asc' },
      include: {
        workOrders: {
          where: { status: { in: ['PLANNED', 'RELEASED', 'IN_PROGRESS', 'ON_HOLD'] } },
          include: { variant: { include: { product: { select: { title: true } } } } },
          orderBy: { plannedStart: 'asc' },
        },
      },
    });
    ok(res, centers);
  })
);

productionRouter.get(
  '/schedule',
  authenticate,
  requirePermission('production.view'),
  asyncHandler(async (_req, res) => {
    const orders = await prisma.workOrder.findMany({
      where: { status: { notIn: ['CANCELLED'] } },
      orderBy: [{ plannedStart: 'asc' }, { priority: 'desc' }],
      include: {
        workCenter: true,
        variant: { include: { product: { select: { title: true } } } },
        assignedTo: { select: { id: true, name: true } },
      },
    });
    const now = Date.now();
    const enriched = orders.map((wo) => ({
      ...wo,
      isDelayed: wo.status !== 'COMPLETED' && new Date(wo.plannedEnd).getTime() < now,
    }));
    ok(res, enriched);
  })
);

productionRouter.patch(
  '/schedule/:workOrderId',
  authenticate,
  requirePermission('production.plan'),
  validate(
    z.object({
      workCenterId: z.string().uuid().nullable().optional(),
      plannedStart: z.string().optional(),
      plannedEnd: z.string().optional(),
      priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const updated = await prisma.workOrder.update({
      where: { id: String(req.params.workOrderId) },
      data: {
        ...(req.body.workCenterId !== undefined ? { workCenterId: req.body.workCenterId } : {}),
        ...(req.body.plannedStart ? { plannedStart: new Date(req.body.plannedStart) } : {}),
        ...(req.body.plannedEnd ? { plannedEnd: new Date(req.body.plannedEnd) } : {}),
        ...(req.body.priority ? { priority: req.body.priority as PriorityLevel } : {}),
      },
      include: { workCenter: true },
    });
    await recordAuditLog({ req, action: 'WORK_ORDER_RESCHEDULED', entityType: 'WorkOrder', entityId: updated.id, changes: req.body });
    ok(res, updated);
  })
);
