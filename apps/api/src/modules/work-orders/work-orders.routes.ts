import { Router } from 'express';
import { z } from 'zod';
import { WorkOrderStatus, PriorityLevel, InventoryItemType, InventoryMovementType, QualityStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok } from '../../utils/http.js';
import { generateDocCode } from '../../utils/crypto.js';
import { recordAuditLog } from '../../utils/audit.js';

export const workOrdersRouter = Router();

workOrdersRouter.get(
  '/',
  authenticate,
  requirePermission('production.view'),
  asyncHandler(async (req, res) => {
    const assignedOnly = req.query.mine === 'true';
    const status = typeof req.query.status === 'string' && req.query.status ? (req.query.status as WorkOrderStatus) : undefined;
    const orders = await prisma.workOrder.findMany({
      where: {
        ...(assignedOnly ? { assignedToUserId: req.user!.id } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: [{ priority: 'desc' }, { plannedStart: 'asc' }],
      include: {
        variant: { include: { product: { select: { id: true, title: true, slug: true } } } },
        bomVersion: { include: { bom: { select: { code: true, name: true } } } },
        warehouse: { select: { id: true, code: true, name: true } },
        workCenter: { select: { id: true, code: true, name: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        materials: { include: { rawMaterial: { include: { unit: true } } } },
        batches: { include: { inspections: true } },
        logs: { orderBy: { createdAt: 'desc' }, take: 20, include: { actor: { select: { name: true } } } },
      },
    });
    ok(res, orders);
  })
);

workOrdersRouter.post(
  '/',
  authenticate,
  requirePermission('work_orders.create'),
  validate(
    z.object({
      productionPlanId: z.string().uuid().nullable().optional(),
      variantId: z.string().uuid(),
      bomVersionId: z.string().uuid(),
      warehouseId: z.string().uuid(),
      workCenterId: z.string().uuid().nullable().optional(),
      assignedToUserId: z.string().uuid().nullable().optional(),
      plannedQuantity: z.number().int().min(1).max(10000),
      priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
      plannedStart: z.string(),
      plannedEnd: z.string(),
      notes: z.string().max(1000).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    // Only approved BOM versions can be used for production
    const bomVersion = await prisma.bomVersion.findUnique({
      where: { id: req.body.bomVersionId },
      include: { items: { include: { rawMaterial: true } } },
    });
    if (!bomVersion) throw AppError.notFound('BOM version not found');
    if (bomVersion.status !== 'APPROVED') {
      throw AppError.unprocessable('Only APPROVED BOM versions can be used to create production work orders.', undefined, 'BOM_NOT_APPROVED');
    }

    const wo = await prisma.$transaction(async (tx) => {
      const created = await tx.workOrder.create({
        data: {
          workOrderNumber: generateDocCode('WO'),
          productionPlanId: req.body.productionPlanId ?? null,
          variantId: req.body.variantId,
          bomVersionId: bomVersion.id,
          warehouseId: req.body.warehouseId,
          workCenterId: req.body.workCenterId ?? null,
          assignedToUserId: req.body.assignedToUserId ?? null,
          createdByUserId: req.user!.id,
          plannedQuantity: req.body.plannedQuantity,
          authorizedQuantity: req.body.plannedQuantity,
          priority: req.body.priority as PriorityLevel,
          status: WorkOrderStatus.PLANNED,
          plannedStart: new Date(req.body.plannedStart),
          plannedEnd: new Date(req.body.plannedEnd),
          notes: req.body.notes,
        },
      });

      const multiplier = req.body.plannedQuantity / Math.max(1, Number(bomVersion.yieldQuantity));
      for (const item of bomVersion.items) {
        const reqQty = Number((Number(item.quantity) * multiplier * (1 + Number(item.wastagePercent) / 100)).toFixed(4));
        await tx.workOrderMaterial.create({
          data: {
            workOrderId: created.id,
            rawMaterialId: item.rawMaterialId,
            requiredQty: reqQty,
            unitCostPaise: item.rawMaterial.unitCostPaise,
          },
        });
      }

      await tx.productionLog.create({
        data: {
          workOrderId: created.id,
          eventType: 'CREATED',
          notes: `Work order planned for ${req.body.plannedQuantity} units`,
          actorUserId: req.user!.id,
        },
      });

      return created;
    });

    await recordAuditLog({ req, action: 'WORK_ORDER_CREATED', entityType: 'WorkOrder', entityId: wo.id, changes: { qty: wo.plannedQuantity } });
    ok(res, wo, undefined, 201);
  })
);

workOrdersRouter.post(
  '/:id/release',
  authenticate,
  requirePermission('work_orders.release'),
  asyncHandler(async (req, res) => {
    const wo = await prisma.workOrder.findUnique({ where: { id: String(req.params.id) } });
    if (!wo) throw AppError.notFound('Work order not found');
    const updated = await prisma.workOrder.update({
      where: { id: wo.id },
      data: { status: WorkOrderStatus.RELEASED },
    });
    await prisma.productionLog.create({
      data: { workOrderId: wo.id, eventType: 'RELEASED', notes: 'Released to shop floor', actorUserId: req.user!.id },
    });
    await recordAuditLog({ req, action: 'WORK_ORDER_RELEASED', entityType: 'WorkOrder', entityId: wo.id });
    ok(res, updated);
  })
);

workOrdersRouter.post(
  '/:id/start',
  authenticate,
  requirePermission('work_orders.execute'),
  asyncHandler(async (req, res) => {
    const wo = await prisma.workOrder.findUnique({ where: { id: String(req.params.id) } });
    if (!wo) throw AppError.notFound('Work order not found');
    if (!['RELEASED', 'ON_HOLD', 'PLANNED'].includes(wo.status)) {
      throw AppError.badRequest(`Cannot start work order from status ${wo.status}`);
    }
    const updated = await prisma.workOrder.update({
      where: { id: wo.id },
      data: { status: WorkOrderStatus.IN_PROGRESS, actualStart: wo.actualStart ?? new Date() },
    });
    await prisma.productionLog.create({
      data: { workOrderId: wo.id, eventType: wo.actualStart ? 'RESUMED' : 'STARTED', actorUserId: req.user!.id },
    });
    await recordAuditLog({ req, action: 'WORK_ORDER_STARTED', entityType: 'WorkOrder', entityId: wo.id });
    ok(res, updated);
  })
);

workOrdersRouter.post(
  '/:id/pause',
  authenticate,
  requirePermission('work_orders.execute'),
  validate(z.object({ reason: z.string().max(500).optional() })),
  asyncHandler(async (req, res) => {
    const wo = await prisma.workOrder.findUnique({ where: { id: String(req.params.id) } });
    if (!wo) throw AppError.notFound('Work order not found');
    const updated = await prisma.workOrder.update({ where: { id: wo.id }, data: { status: WorkOrderStatus.ON_HOLD } });
    await prisma.productionLog.create({
      data: { workOrderId: wo.id, eventType: 'PAUSED', notes: req.body.reason ?? 'Paused on floor', actorUserId: req.user!.id },
    });
    ok(res, updated);
  })
);

workOrdersRouter.post(
  '/:id/consume',
  authenticate,
  requirePermission('work_orders.execute'),
  validate(
    z.object({
      rawMaterialId: z.string().uuid(),
      consumedQty: z.number().positive(),
      wastageQty: z.number().min(0).default(0),
      notes: z.string().max(400).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { rawMaterialId, consumedQty, wastageQty, notes } = req.body;
    const totalDeduct = consumedQty + wastageQty;

    const workOrderId = String(req.params.id);
    const result = await prisma.$transaction(async (tx) => {
      const wo = await tx.workOrder.findUnique({ where: { id: workOrderId } });
      if (!wo) throw AppError.notFound('Work order not found');

      const wom = await tx.workOrderMaterial.findUnique({
        where: { workOrderId_rawMaterialId: { workOrderId: wo.id, rawMaterialId } },
      });
      if (!wom) throw AppError.badRequest('Material is not part of this work order BOM');

      const bal = await tx.inventoryBalance.findFirst({
        where: { warehouseId: wo.warehouseId, itemType: InventoryItemType.RAW_MATERIAL, rawMaterialId, variantId: null },
      });
      const current = bal ? Number(bal.onHandQty) : 0;
      if (!bal || current < totalDeduct) {
        throw AppError.conflict(`Insufficient raw material stock (${current}) to consume ${totalDeduct}`, 'INSUFFICIENT_STOCK');
      }

      const nextBal = current - totalDeduct;
      await tx.inventoryBalance.update({ where: { id: bal.id }, data: { onHandQty: nextBal } });

      await tx.inventoryMovement.create({
        data: {
          warehouseId: wo.warehouseId,
          itemType: InventoryItemType.RAW_MATERIAL,
          rawMaterialId,
          movementType: InventoryMovementType.ISSUE,
          quantity: consumedQty,
          balanceAfter: current - consumedQty,
          unitCostPaise: wom.unitCostPaise,
          referenceType: 'WORK_ORDER',
          referenceId: wo.id,
          notes: notes ?? `Consumed on ${wo.workOrderNumber}`,
          actorUserId: req.user!.id,
        },
      });

      if (wastageQty > 0) {
        await tx.inventoryMovement.create({
          data: {
            warehouseId: wo.warehouseId,
            itemType: InventoryItemType.RAW_MATERIAL,
            rawMaterialId,
            movementType: InventoryMovementType.WASTAGE,
            quantity: wastageQty,
            balanceAfter: nextBal,
            unitCostPaise: wom.unitCostPaise,
            referenceType: 'WORK_ORDER',
            referenceId: wo.id,
            notes: `Wastage on ${wo.workOrderNumber}`,
            actorUserId: req.user!.id,
          },
        });
      }

      const updatedWom = await tx.workOrderMaterial.update({
        where: { id: wom.id },
        data: {
          issuedQty: Number(wom.issuedQty) + totalDeduct,
          consumedQty: Number(wom.consumedQty) + consumedQty,
          wastageQty: Number(wom.wastageQty) + wastageQty,
        },
      });

      const addedWip = Math.round(totalDeduct * wom.unitCostPaise);
      await tx.workOrder.update({ where: { id: wo.id }, data: { wipValuePaise: wo.wipValuePaise + addedWip } });

      await tx.productionLog.create({
        data: {
          workOrderId: wo.id,
          eventType: 'MATERIAL_CONSUMED',
          quantity: consumedQty,
          details: { rawMaterialId, wastageQty },
          notes,
          actorUserId: req.user!.id,
        },
      });

      return updatedWom;
    });

    await recordAuditLog({ req, action: 'WORK_ORDER_MATERIAL_CONSUMED', entityType: 'WorkOrder', entityId: String(req.params.id), changes: req.body });
    ok(res, result);
  })
);

workOrdersRouter.post(
  '/:id/output',
  authenticate,
  requirePermission('work_orders.execute'),
  validate(
    z.object({
      producedQuantity: z.number().int().min(1).max(10000),
      rejectedQuantity: z.number().int().min(0).default(0),
      notes: z.string().max(500).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { producedQuantity, rejectedQuantity, notes } = req.body;
    const workOrderId = String(req.params.id);
    const result = await prisma.$transaction(async (tx) => {
      const wo = await tx.workOrder.findUnique({ where: { id: workOrderId } });
      if (!wo) throw AppError.notFound('Work order not found');

      // Guardrail: cannot exceed authorizedQuantity without explicit approval adjustment
      const newTotal = wo.completedQuantity + producedQuantity;
      if (newTotal > wo.authorizedQuantity) {
        throw AppError.unprocessable(
          `Output (${newTotal}) exceeds authorized quantity (${wo.authorizedQuantity}). Request an approved adjustment first.`,
          undefined,
          'EXCEEDS_AUTHORIZED_QUANTITY'
        );
      }

      const updatedWo = await tx.workOrder.update({
        where: { id: wo.id },
        data: {
          completedQuantity: newTotal,
          rejectedQuantity: wo.rejectedQuantity + rejectedQuantity,
          status: newTotal >= wo.plannedQuantity ? WorkOrderStatus.COMPLETED : WorkOrderStatus.IN_PROGRESS,
          actualEnd: newTotal >= wo.plannedQuantity ? new Date() : wo.actualEnd,
        },
      });

      // Create quarantined batch pending Quality Inspection (never directly sellable!)
      const batch = await tx.productionBatch.create({
        data: {
          batchCode: generateDocCode('BCH'),
          workOrderId: wo.id,
          variantId: wo.variantId,
          producedQuantity,
          qualityStatus: QualityStatus.PENDING,
          releasedToStock: false,
        },
      });

      // Auto-create standard lighting Quality Inspection checklist
      const inspection = await tx.qualityInspection.create({
        data: {
          inspectionNumber: generateDocCode('QC'),
          batchId: batch.id,
          status: QualityStatus.PENDING,
          checklistItems: {
            create: [
              { criterion: 'Dielectric Hi-Pot Safety Test (1.5kV)', category: 'SAFETY', result: 'PENDING', sortOrder: 1 },
              { criterion: 'CCT & CRI Photometric Check', category: 'OPTICAL', result: 'PENDING', sortOrder: 2 },
              { criterion: 'Surface Finish & Visual Inspection', category: 'COSMETIC', result: 'PENDING', sortOrder: 3 },
              { criterion: 'Wiring & Strain Relief Continuity', category: 'SAFETY', result: 'PENDING', sortOrder: 4 },
              { criterion: 'Dimmer Flicker-Free Range Test', category: 'OPTICAL', result: 'PENDING', sortOrder: 5 },
            ],
          },
        },
      });

      await tx.productionLog.create({
        data: {
          workOrderId: wo.id,
          eventType: 'OUTPUT_RECORDED',
          quantity: producedQuantity,
          details: { batchCode: batch.batchCode, inspectionNumber: inspection.inspectionNumber, rejectedQuantity },
          notes,
          actorUserId: req.user!.id,
        },
      });

      return { workOrder: updatedWo, batch, inspection };
    });

    await recordAuditLog({ req, action: 'WORK_ORDER_OUTPUT_RECORDED', entityType: 'WorkOrder', entityId: String(req.params.id), changes: { producedQuantity } });
    ok(res, result, undefined, 201);
  })
);
