import { Router } from 'express';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { ok } from '../../utils/http.js';

export const reportsRouter = Router();

reportsRouter.get(
  '/overview',
  authenticate,
  requirePermission('reports.view'),
  asyncHandler(async (_req, res) => {
    const [productsCount, ordersAgg, rmBalances, fgBalances, workOrdersByStatus, qcByStatus, demands] = await Promise.all([
      prisma.product.count({ where: { deletedAt: null } }),
      prisma.shopifyOrderMapping.aggregate({ _count: { id: true }, _sum: { totalPricePaise: true } }),
      prisma.inventoryBalance.findMany({ where: { itemType: 'RAW_MATERIAL' }, include: { rawMaterial: true } }),
      prisma.inventoryBalance.findMany({ where: { itemType: 'FINISHED_GOOD' }, include: { variant: true } }),
      prisma.workOrder.groupBy({ by: ['status'], _count: { status: true } }),
      prisma.qualityInspection.groupBy({ by: ['status'], _count: { status: true } }),
      prisma.manufacturingDemand.findMany({ where: { status: { in: ['PARTIALLY_ALLOCATED', 'MANUFACTURING_REQUIRED'] } } }),
    ]);

    const rawMaterialValuePaise = rmBalances.reduce(
      (sum, b) => sum + Math.round(Number(b.onHandQty) * (b.rawMaterial?.unitCostPaise ?? 0)),
      0
    );
    const finishedGoodsRetailValuePaise = fgBalances.reduce(
      (sum, b) => sum + Math.round(Number(b.onHandQty) * (b.variant?.pricePaise ?? 0)),
      0
    );

    ok(res, {
      productsCount,
      ordersCount: ordersAgg._count.id,
      grossOrdersValuePaise: ordersAgg._sum.totalPricePaise ?? 0,
      rawMaterialValuePaise,
      finishedGoodsRetailValuePaise,
      openShortageUnits: demands.reduce((s, d) => s + d.shortageQty, 0),
      workOrdersByStatus: workOrdersByStatus.map((w) => ({ status: w.status, count: w._count.status })),
      qcByStatus: qcByStatus.map((q) => ({ status: q.status, count: q._count.status })),
    });
  })
);
