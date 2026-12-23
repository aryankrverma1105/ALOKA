import { Router } from 'express';
import { z } from 'zod';
import { InventoryItemType, InventoryMovementType } from '@prisma/client';
import { inventoryAdjustmentSchema } from '@aloka/shared';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok, parsePagination } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';
import { generateDocCode } from '../../utils/crypto.js';
import { isStockDecreaseMovement } from '../../services/erpCalculations.js';

export const inventoryRouter = Router();

inventoryRouter.get(
  '/balances',
  authenticate,
  requirePermission('inventory.view'),
  asyncHandler(async (req, res) => {
    const itemType = req.query.itemType === 'RAW_MATERIAL' || req.query.itemType === 'FINISHED_GOOD'
      ? (req.query.itemType as InventoryItemType)
      : undefined;
    const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId : undefined;

    const items = await prisma.inventoryBalance.findMany({
      where: {
        ...(itemType ? { itemType } : {}),
        ...(warehouseId ? { warehouseId } : {}),
      },
      include: {
        warehouse: { select: { id: true, code: true, name: true } },
        location: { select: { id: true, code: true, name: true } },
        rawMaterial: { include: { unit: true, category: true } },
        variant: { include: { product: { select: { id: true, title: true, slug: true } } } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const data = items.map((b) => ({
      ...b,
      onHandQty: Number(b.onHandQty),
      reservedQty: Number(b.reservedQty),
      quarantineQty: Number(b.quarantineQty),
      availableQty: Math.max(0, Number(b.onHandQty) - Number(b.reservedQty) - Number(b.quarantineQty)),
    }));
    ok(res, data);
  })
);

inventoryRouter.get(
  '/movements',
  authenticate,
  requirePermission('inventory.view'),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const itemType = req.query.itemType === 'RAW_MATERIAL' || req.query.itemType === 'FINISHED_GOOD'
      ? (req.query.itemType as InventoryItemType)
      : undefined;

    const [items, total] = await Promise.all([
      prisma.inventoryMovement.findMany({
        where: itemType ? { itemType } : {},
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          warehouse: { select: { code: true, name: true } },
          rawMaterial: { select: { sku: true, name: true } },
          variant: { select: { sku: true, title: true, product: { select: { title: true } } } },
          actor: { select: { name: true, email: true } },
        },
      }),
      prisma.inventoryMovement.count({ where: itemType ? { itemType } : {} }),
    ]);

    ok(res, items, { page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

inventoryRouter.post(
  '/adjust',
  authenticate,
  requirePermission('inventory.adjust'),
  validate(inventoryAdjustmentSchema),
  asyncHandler(async (req, res) => {
    const { warehouseId, locationId, itemType, rawMaterialId, variantId, movementType, quantity, unitCostPaise, referenceType, referenceId, notes } = req.body;

    if (itemType === 'RAW_MATERIAL' && !rawMaterialId) {
      throw AppError.badRequest('rawMaterialId is required for RAW_MATERIAL adjustments');
    }
    if (itemType === 'FINISHED_GOOD' && !variantId) {
      throw AppError.badRequest('variantId is required for FINISHED_GOOD adjustments');
    }

    const result = await prisma.$transaction(async (tx) => {
      let balance = await tx.inventoryBalance.findFirst({
        where: {
          warehouseId,
          itemType: itemType as InventoryItemType,
          rawMaterialId: itemType === 'RAW_MATERIAL' ? rawMaterialId : null,
          variantId: itemType === 'FINISHED_GOOD' ? variantId : null,
        },
      });

      const currentOnHand = balance ? Number(balance.onHandQty) : 0;
      const decrease = isStockDecreaseMovement(movementType);
      const nextOnHand = decrease ? currentOnHand - quantity : currentOnHand + quantity;

      if (nextOnHand < 0) {
        throw AppError.conflict(
          `Negative inventory prevented. Current on-hand is ${currentOnHand}, cannot deduct ${quantity}.`,
          'NEGATIVE_INVENTORY_PREVENTED'
        );
      }

      if (!balance) {
        balance = await tx.inventoryBalance.create({
          data: {
            warehouseId,
            locationId: locationId ?? null,
            itemType: itemType as InventoryItemType,
            rawMaterialId: itemType === 'RAW_MATERIAL' ? rawMaterialId : null,
            variantId: itemType === 'FINISHED_GOOD' ? variantId : null,
            onHandQty: nextOnHand,
            reservedQty: 0,
          },
        });
      } else {
        balance = await tx.inventoryBalance.update({
          where: { id: balance.id },
          data: { onHandQty: nextOnHand, ...(locationId ? { locationId } : {}) },
        });
      }

      const movement = await tx.inventoryMovement.create({
        data: {
          warehouseId,
          locationId: locationId ?? null,
          itemType: itemType as InventoryItemType,
          rawMaterialId: itemType === 'RAW_MATERIAL' ? rawMaterialId : null,
          variantId: itemType === 'FINISHED_GOOD' ? variantId : null,
          movementType: movementType as InventoryMovementType,
          quantity,
          balanceAfter: nextOnHand,
          unitCostPaise: unitCostPaise ?? null,
          referenceType: referenceType ?? 'MANUAL_ADJUSTMENT',
          referenceId: referenceId ?? null,
          notes: notes ?? null,
          actorUserId: req.user!.id,
        },
      });

      return { balance, movement };
    });

    await recordAuditLog({
      req,
      action: `INVENTORY_${movementType}`,
      entityType: 'InventoryBalance',
      entityId: result.balance.id,
      changes: { itemType, quantity, balanceAfter: Number(result.balance.onHandQty) },
    });

    ok(res, result, undefined, 201);
  })
);

inventoryRouter.post(
  '/transfer',
  authenticate,
  requirePermission('inventory.transfer'),
  validate(
    z.object({
      fromWarehouseId: z.string().uuid(),
      toWarehouseId: z.string().uuid(),
      itemType: z.enum(['RAW_MATERIAL', 'FINISHED_GOOD']),
      rawMaterialId: z.string().uuid().nullable().optional(),
      variantId: z.string().uuid().nullable().optional(),
      quantity: z.number().positive(),
      notes: z.string().max(500).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { fromWarehouseId, toWarehouseId, itemType, rawMaterialId, variantId, quantity, notes } = req.body;
    if (fromWarehouseId === toWarehouseId) {
      throw AppError.badRequest('Source and destination warehouses must be different');
    }

    const transfer = await prisma.$transaction(async (tx) => {
      const fromBal = await tx.inventoryBalance.findFirst({
        where: {
          warehouseId: fromWarehouseId,
          itemType: itemType as InventoryItemType,
          rawMaterialId: itemType === 'RAW_MATERIAL' ? rawMaterialId : null,
          variantId: itemType === 'FINISHED_GOOD' ? variantId : null,
        },
      });
      const available = fromBal ? Number(fromBal.onHandQty) - Number(fromBal.reservedQty) - Number(fromBal.quarantineQty) : 0;
      if (!fromBal || available < quantity) {
        throw AppError.conflict(`Insufficient available stock (${available}) at source warehouse`, 'INSUFFICIENT_STOCK');
      }

      const newFrom = Number(fromBal.onHandQty) - quantity;
      await tx.inventoryBalance.update({ where: { id: fromBal.id }, data: { onHandQty: newFrom } });

      let toBal = await tx.inventoryBalance.findFirst({
        where: {
          warehouseId: toWarehouseId,
          itemType: itemType as InventoryItemType,
          rawMaterialId: itemType === 'RAW_MATERIAL' ? rawMaterialId : null,
          variantId: itemType === 'FINISHED_GOOD' ? variantId : null,
        },
      });
      const newTo = (toBal ? Number(toBal.onHandQty) : 0) + quantity;
      if (!toBal) {
        toBal = await tx.inventoryBalance.create({
          data: {
            warehouseId: toWarehouseId,
            itemType: itemType as InventoryItemType,
            rawMaterialId: itemType === 'RAW_MATERIAL' ? rawMaterialId : null,
            variantId: itemType === 'FINISHED_GOOD' ? variantId : null,
            onHandQty: newTo,
          },
        });
      } else {
        await tx.inventoryBalance.update({ where: { id: toBal.id }, data: { onHandQty: newTo } });
      }

      const doc = await tx.stockTransfer.create({
        data: {
          transferNumber: generateDocCode('TRF'),
          fromWarehouseId,
          toWarehouseId,
          itemType: itemType as InventoryItemType,
          rawMaterialId: itemType === 'RAW_MATERIAL' ? rawMaterialId : null,
          variantId: itemType === 'FINISHED_GOOD' ? variantId : null,
          quantity,
          status: 'COMPLETED',
          notes: notes ?? null,
          createdByUserId: req.user!.id,
          completedAt: new Date(),
        },
      });

      await tx.inventoryMovement.createMany({
        data: [
          {
            warehouseId: fromWarehouseId,
            itemType: itemType as InventoryItemType,
            rawMaterialId: itemType === 'RAW_MATERIAL' ? rawMaterialId : null,
            variantId: itemType === 'FINISHED_GOOD' ? variantId : null,
            movementType: InventoryMovementType.TRANSFER_OUT,
            quantity,
            balanceAfter: newFrom,
            referenceType: 'STOCK_TRANSFER',
            referenceId: doc.id,
            notes,
            actorUserId: req.user!.id,
          },
          {
            warehouseId: toWarehouseId,
            itemType: itemType as InventoryItemType,
            rawMaterialId: itemType === 'RAW_MATERIAL' ? rawMaterialId : null,
            variantId: itemType === 'FINISHED_GOOD' ? variantId : null,
            movementType: InventoryMovementType.TRANSFER_IN,
            quantity,
            balanceAfter: newTo,
            referenceType: 'STOCK_TRANSFER',
            referenceId: doc.id,
            notes,
            actorUserId: req.user!.id,
          },
        ],
      });

      return doc;
    });

    await recordAuditLog({ req, action: 'STOCK_TRANSFER_COMPLETED', entityType: 'StockTransfer', entityId: transfer.id, changes: { quantity } });
    ok(res, transfer, undefined, 201);
  })
);
