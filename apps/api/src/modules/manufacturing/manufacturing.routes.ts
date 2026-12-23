import { Router } from 'express';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { ok } from '../../utils/http.js';

export const manufacturingRouter = Router();

manufacturingRouter.get(
  '/dashboard',
  authenticate,
  requirePermission('manufacturing.view'),
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const [
      activeOrders,
      plannedOrders,
      inProgressOrders,
      completedOrders,
      delayedOrders,
      pendingWorkOrders,
      rawMaterials,
      fgBalances,
      qcCounts,
      wipAggregate,
      openDemands,
      workCenters,
    ] = await Promise.all([
      prisma.workOrder.count({ where: { status: { in: ['PLANNED', 'RELEASED', 'IN_PROGRESS', 'ON_HOLD'] } } }),
      prisma.workOrder.count({ where: { status: 'PLANNED' } }),
      prisma.workOrder.count({ where: { status: 'IN_PROGRESS' } }),
      prisma.workOrder.count({ where: { status: 'COMPLETED' } }),
      prisma.workOrder.count({ where: { status: { in: ['PLANNED', 'RELEASED', 'IN_PROGRESS'] }, plannedEnd: { lt: now } } }),
      prisma.workOrder.count({ where: { status: { in: ['DRAFT', 'PLANNED', 'RELEASED'] } } }),
      prisma.rawMaterial.findMany({
        where: { isActive: true, deletedAt: null },
        include: { inventoryBalances: { where: { itemType: 'RAW_MATERIAL' } }, unit: true },
      }),
      prisma.inventoryBalance.findMany({ where: { itemType: 'FINISHED_GOOD' } }),
      prisma.qualityInspection.groupBy({ by: ['status'], _count: { status: true } }),
      prisma.workOrder.aggregate({
        where: { status: { in: ['RELEASED', 'IN_PROGRESS', 'ON_HOLD'] } },
        _sum: { wipValuePaise: true, plannedQuantity: true, completedQuantity: true, rejectedQuantity: true },
      }),
      prisma.manufacturingDemand.count({ where: { status: { in: ['OPEN', 'PARTIALLY_ALLOCATED', 'MANUFACTURING_REQUIRED'] } } }),
      prisma.workCenter.findMany({ include: { _count: { select: { workOrders: true } } } }),
    ]);

    const shortages = rawMaterials
      .map((rm) => {
        const available = rm.inventoryBalances.reduce(
          (sum, b) => sum + Math.max(0, Number(b.onHandQty) - Number(b.reservedQty)),
          0
        );
        return {
          id: rm.id,
          sku: rm.sku,
          name: rm.name,
          available,
          reorderLevel: Number(rm.reorderLevel),
          unitSymbol: rm.unit.symbol,
        };
      })
      .filter((r) => r.available <= r.reorderLevel);

    const finishedGoodsAvailable = fgBalances.reduce(
      (sum, b) => sum + Math.max(0, Number(b.onHandQty) - Number(b.reservedQty) - Number(b.quarantineQty)),
      0
    );

    const plannedSum = wipAggregate._sum.plannedQuantity ?? 0;
    const completedSum = wipAggregate._sum.completedQuantity ?? 0;
    const productionEfficiency = plannedSum > 0 ? Math.min(100, Math.round((completedSum / plannedSum) * 100)) : 100;

    ok(res, {
      kpis: {
        activeOrders,
        plannedOrders,
        inProgressOrders,
        completedOrders,
        delayedOrders,
        pendingWorkOrders,
        rawMaterialShortageCount: shortages.length,
        finishedGoodsAvailable: Math.round(finishedGoodsAvailable),
        productionEfficiency,
        wipValuePaise: wipAggregate._sum.wipValuePaise ?? 0,
        openDemandCount: openDemands,
      },
      shortages,
      qualitySummary: qcCounts.map((q) => ({ status: q.status, count: q._count.status })),
      workCenters,
    });
  })
);
