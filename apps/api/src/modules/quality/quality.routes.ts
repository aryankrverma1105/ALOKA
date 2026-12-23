import { Router } from 'express';
import { z } from 'zod';
import { QualityStatus, InventoryItemType, InventoryMovementType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';
import { reconcileVariantStockToShopify } from '../../services/shopifySync.js';

export const qualityRouter = Router();

qualityRouter.get(
  '/inspections',
  authenticate,
  requirePermission('quality.view'),
  asyncHandler(async (_req, res) => {
    const items = await prisma.qualityInspection.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        batch: {
          include: {
            variant: { include: { product: { select: { title: true } } } },
            workOrder: { select: { workOrderNumber: true, warehouseId: true } },
          },
        },
        inspector: { select: { id: true, name: true } },
        approver: { select: { id: true, name: true } },
        checklistItems: { orderBy: { sortOrder: 'asc' } },
        defects: true,
      },
    });
    ok(res, items);
  })
);

qualityRouter.patch(
  '/inspections/:id',
  authenticate,
  requirePermission('quality.inspect'),
  validate(
    z.object({
      checklistItems: z
        .array(
          z.object({
            id: z.string().uuid(),
            result: z.enum(['PENDING', 'PASS', 'FAIL']),
            measuredVal: z.string().max(120).nullable().optional(),
            notes: z.string().max(300).nullable().optional(),
          })
        )
        .optional(),
      notes: z.string().max(1000).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const inspectionId = String(req.params.id);
    const inspection = await prisma.qualityInspection.findUnique({ where: { id: inspectionId } });
    if (!inspection) throw AppError.notFound('Quality inspection not found');

    if (req.body.checklistItems?.length) {
      for (const item of req.body.checklistItems) {
        await prisma.qualityChecklistItem.update({
          where: { id: item.id },
          data: { result: item.result, measuredVal: item.measuredVal ?? undefined, notes: item.notes ?? undefined },
        });
      }
    }

    const updated = await prisma.qualityInspection.update({
      where: { id: inspection.id },
      data: {
        inspectorUserId: req.user!.id,
        inspectedAt: new Date(),
        ...(req.body.notes !== undefined ? { notes: req.body.notes } : {}),
      },
      include: { checklistItems: true, defects: true },
    });
    ok(res, updated);
  })
);

qualityRouter.post(
  '/inspections/:id/defects',
  authenticate,
  requirePermission('quality.inspect'),
  validate(
    z.object({
      defectCode: z.string().min(2).max(32),
      severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
      quantity: z.number().int().min(1).default(1),
      description: z.string().min(3).max(500),
      reworkAction: z.string().max(500).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const defect = await prisma.qualityDefect.create({
      data: { inspectionId: String(req.params.id), ...req.body },
    });
    await recordAuditLog({ req, action: 'QUALITY_DEFECT_LOGGED', entityType: 'QualityDefect', entityId: defect.id, changes: req.body });
    ok(res, defect, undefined, 201);
  })
);

/**
 * Batch Quality Approval & Controlled Finished Goods Release.
 * ONLY approved quantity enters sellable inventory; defective/rework units never enter Shopify.
 */
qualityRouter.post(
  '/inspections/:id/approve',
  authenticate,
  requirePermission('quality.approve'),
  validate(
    z.object({
      status: z.enum(['PASS', 'FAIL', 'REWORK']),
      passedQuantity: z.number().int().min(0),
      failedQuantity: z.number().int().min(0).default(0),
      reworkQuantity: z.number().int().min(0).default(0),
      notes: z.string().max(1000).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { status, passedQuantity, failedQuantity, reworkQuantity, notes } = req.body;

    const inspectionId = String(req.params.id);
    const result = await prisma.$transaction(async (tx) => {
      const inspection = await tx.qualityInspection.findUnique({
        where: { id: inspectionId },
        include: { batch: { include: { workOrder: true } } },
      });
      if (!inspection) throw AppError.notFound('Quality inspection not found');
      if (inspection.batch.releasedToStock) {
        throw AppError.conflict('This batch has already been released to finished goods inventory.');
      }

      if (passedQuantity + failedQuantity + reworkQuantity > inspection.batch.producedQuantity) {
        throw AppError.badRequest(
          `Sum of passed/failed/rework cannot exceed batch produced quantity (${inspection.batch.producedQuantity}).`
        );
      }

      const updatedInspection = await tx.qualityInspection.update({
        where: { id: inspection.id },
        data: {
          status: status as QualityStatus,
          passedQuantity,
          failedQuantity,
          reworkQuantity,
          notes: notes ?? inspection.notes,
          approverUserId: req.user!.id,
          approvedAt: new Date(),
        },
      });

      const shouldRelease = status === 'PASS' && passedQuantity > 0;
      await tx.productionBatch.update({
        where: { id: inspection.batchId },
        data: {
          qualityStatus: status as QualityStatus,
          approvedQuantity: passedQuantity,
          rejectedQuantity: failedQuantity,
          releasedToStock: shouldRelease,
          releasedAt: shouldRelease ? new Date() : null,
        },
      });

      if (shouldRelease) {
        const whId = inspection.batch.workOrder.warehouseId;
        const variantId = inspection.batch.variantId;
        let bal = await tx.inventoryBalance.findFirst({
          where: { warehouseId: whId, itemType: InventoryItemType.FINISHED_GOOD, variantId, rawMaterialId: null },
        });
        const nextOnHand = (bal ? Number(bal.onHandQty) : 0) + passedQuantity;
        if (!bal) {
          bal = await tx.inventoryBalance.create({
            data: { warehouseId: whId, itemType: InventoryItemType.FINISHED_GOOD, variantId, onHandQty: nextOnHand },
          });
        } else {
          bal = await tx.inventoryBalance.update({ where: { id: bal.id }, data: { onHandQty: nextOnHand } });
        }

        await tx.inventoryMovement.create({
          data: {
            warehouseId: whId,
            itemType: InventoryItemType.FINISHED_GOOD,
            variantId,
            movementType: InventoryMovementType.PRODUCTION_OUTPUT,
            quantity: passedQuantity,
            balanceAfter: nextOnHand,
            referenceType: 'PRODUCTION_BATCH',
            referenceId: inspection.batchId,
            notes: `QC Approved batch ${inspection.batch.batchCode} released to sellable stock`,
            actorUserId: req.user!.id,
          },
        });
      }

      return { inspection: updatedInspection, released: shouldRelease, warehouseId: inspection.batch.workOrder.warehouseId, variantId: inspection.batch.variantId };
    });

    let shopifySync: unknown = null;
    if (result.released) {
      shopifySync = await reconcileVariantStockToShopify(result.variantId, result.warehouseId).catch((err) => ({
        skipped: true,
        error: (err as Error).message,
      }));
    }

    await recordAuditLog({
      req,
      action: `QUALITY_BATCH_${status}`,
      entityType: 'QualityInspection',
      entityId: String(req.params.id),
      changes: { passedQuantity, failedQuantity, reworkQuantity, released: result.released },
    });

    ok(res, { ...result, shopifySync });
  })
);
