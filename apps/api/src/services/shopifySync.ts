import { Prisma, ProductSource, SyncStatus, DemandStatus, InventoryItemType, InventoryMovementType, ReservationStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { fetchAllShopifyAdminProducts, setShopifyInventoryLevel, type ShopifyAdminProductNode } from './shopifyAdmin.js';
import { sha256 } from '../utils/crypto.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

function stripHtml(html: string | undefined): string {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function priceToPaise(price: string | number | null | undefined): number {
  const num = Number(price || 0);
  return Math.round(num * 100);
}

/**
 * Idempotent upsert of a single Shopify product & its variants into ALOKA PostgreSQL.
 * Preserves local manufacturing specs, BOMs, and LightDimmer configuration.
 */
export async function upsertShopifyProductLocally(node: ShopifyAdminProductNode) {
  const checksum = sha256(JSON.stringify(node));
  const existingMap = await prisma.shopifyProductMapping.findUnique({
    where: { shopifyProductId: node.id },
  });

  if (existingMap && existingMap.rawChecksum === checksum && existingMap.syncStatus === SyncStatus.SYNCED) {
    return { status: 'unchanged' as const, productId: existingMap.localProductId };
  }

  return prisma.$transaction(async (tx) => {
    let productId = existingMap?.localProductId;

    if (!productId) {
      const existingSlug = await tx.product.findUnique({ where: { slug: node.handle } });
      const finalSlug = existingSlug ? `${node.handle}-${node.id.slice(-6).replace(/[^a-zA-Z0-9]/g, '')}` : node.handle;

      const created = await tx.product.create({
        data: {
          title: node.title,
          slug: finalSlug,
          description: stripHtml(node.descriptionHtml),
          source: ProductSource.SHOPIFY,
          isPublished: node.status === 'ACTIVE',
          tags: node.tags || [],
        },
      });
      productId = created.id;
    } else {
      // Only update Shopify-authoritative commerce fields; never wipe ALOKA manufacturing specs
      await tx.product.update({
        where: { id: productId },
        data: {
          title: node.title,
          description: stripHtml(node.descriptionHtml),
          source: ProductSource.SHOPIFY,
          isPublished: node.status === 'ACTIVE',
          tags: node.tags || [],
        },
      });
    }

    const firstSku = node.variants.edges[0]?.node.sku ?? null;

    await tx.shopifyProductMapping.upsert({
      where: { shopifyProductId: node.id },
      update: {
        shopifyHandle: node.handle,
        sku: firstSku,
        lastSyncedAt: new Date(),
        syncStatus: SyncStatus.SYNCED,
        syncError: null,
        rawChecksum: checksum,
      },
      create: {
        shopifyProductId: node.id,
        shopifyHandle: node.handle,
        localProductId: productId,
        sku: firstSku,
        lastSyncedAt: new Date(),
        syncStatus: SyncStatus.SYNCED,
        rawChecksum: checksum,
      },
    });

    // Synchronize images
    const imgNodes = node.images?.edges?.map((e) => e.node) ?? [];
    if (imgNodes.length > 0) {
      await tx.productImage.deleteMany({
        where: { productId, publicId: null }, // keep Cloudinary-managed local editorial images
      });
      for (let i = 0; i < imgNodes.length; i++) {
        await tx.productImage.create({
          data: {
            productId,
            url: imgNodes[i].url,
            altText: imgNodes[i].altText || node.title,
            sortOrder: i,
            isPrimary: i === 0,
          },
        });
      }
    }

    // Synchronize variants idempotently
    for (const vEdge of node.variants?.edges ?? []) {
      const v = vEdge.node;
      const vMap = await tx.shopifyVariantMapping.findUnique({ where: { shopifyVariantId: v.id } });
      const sku = v.sku?.trim() || `SHP-${v.id.split('/').pop()}`;

      let localVariantId = vMap?.localVariantId;
      if (!localVariantId) {
        const bySku = await tx.productVariant.findUnique({ where: { sku } });
        if (bySku) {
          localVariantId = bySku.id;
          await tx.productVariant.update({
            where: { id: bySku.id },
            data: {
              title: v.title,
              pricePaise: priceToPaise(v.price),
              compareAtPricePaise: v.compareAtPrice ? priceToPaise(v.compareAtPrice) : null,
              availableForSale: v.availableForSale,
              shopifyInventoryQty: v.inventoryQuantity ?? 0,
            },
          });
        } else {
          const createdVar = await tx.productVariant.create({
            data: {
              productId,
              sku,
              title: v.title,
              pricePaise: priceToPaise(v.price),
              compareAtPricePaise: v.compareAtPrice ? priceToPaise(v.compareAtPrice) : null,
              availableForSale: v.availableForSale,
              shopifyInventoryQty: v.inventoryQuantity ?? 0,
            },
          });
          localVariantId = createdVar.id;
        }
      } else {
        await tx.productVariant.update({
          where: { id: localVariantId },
          data: {
            title: v.title,
            pricePaise: priceToPaise(v.price),
            compareAtPricePaise: v.compareAtPrice ? priceToPaise(v.compareAtPrice) : null,
            availableForSale: v.availableForSale,
            shopifyInventoryQty: v.inventoryQuantity ?? 0,
          },
        });
      }

      await tx.shopifyVariantMapping.upsert({
        where: { shopifyVariantId: v.id },
        update: {
          shopifyProductId: node.id,
          shopifyInventoryItemId: v.inventoryItem?.id ?? null,
          sku,
          lastSyncedAt: new Date(),
          syncStatus: SyncStatus.SYNCED,
          syncError: null,
        },
        create: {
          shopifyVariantId: v.id,
          shopifyProductId: node.id,
          shopifyInventoryItemId: v.inventoryItem?.id ?? null,
          localVariantId,
          sku,
          lastSyncedAt: new Date(),
          syncStatus: SyncStatus.SYNCED,
        },
      });
    }

    return { status: existingMap ? ('updated' as const) : ('created' as const), productId };
  });
}

export async function runFullProductSync(triggeredById?: string) {
  const syncLog = await prisma.shopifySyncLog.create({
    data: {
      syncType: 'FULL_PRODUCT_SYNC',
      direction: 'INBOUND',
      status: SyncStatus.PENDING,
      triggeredById: triggeredById ?? null,
    },
  });

  let processed = 0;
  let failed = 0;
  const counts = { created: 0, updated: 0, unchanged: 0 };

  try {
    let cursor: string | undefined;
    let hasNext = true;

    while (hasNext) {
      const page = await fetchAllShopifyAdminProducts(cursor);
      for (const edge of page.products.edges) {
        try {
          const result = await upsertShopifyProductLocally(edge.node);
          counts[result.status]++;
          processed++;
        } catch (err) {
          failed++;
          logger.error('Failed syncing Shopify product', { id: edge.node.id, error: (err as Error).message });
        }
      }
      hasNext = page.products.pageInfo.hasNextPage;
      cursor = page.products.pageInfo.endCursor ?? undefined;
    }

    return prisma.shopifySyncLog.update({
      where: { id: syncLog.id },
      data: {
        status: failed === 0 ? SyncStatus.SYNCED : SyncStatus.FAILED,
        itemsProcessed: processed,
        itemsFailed: failed,
        details: counts,
        completedAt: new Date(),
      },
    });
  } catch (err) {
    return prisma.shopifySyncLog.update({
      where: { id: syncLog.id },
      data: {
        status: SyncStatus.FAILED,
        itemsProcessed: processed,
        itemsFailed: failed,
        errorMessage: (err as Error).message,
        completedAt: new Date(),
      },
    });
  }
}

/**
 * Process an incoming Shopify order webhook payload transactionally:
 * 1. Upsert shopify_order_mappings
 * 2. Match order lines to local variants
 * 3. Create manufacturing demand records
 * 4. Reserve available approved finished goods (never starts production automatically)
 */
export async function processShopifyOrderPayload(payload: Record<string, unknown>) {
  const shopifyOrderId = String(payload.admin_graphql_api_id || `gid://shopify/Order/${payload.id}`);
  const orderNumber = String(payload.name || payload.order_number || payload.id);
  const financialStatus = String(payload.financial_status || 'pending').toUpperCase();
  const fulfillmentStatus = String(payload.fulfillment_status || 'unfulfilled').toUpperCase();
  const lineItems = (Array.isArray(payload.line_items) ? payload.line_items : []) as Array<Record<string, unknown>>;
  const customer = (payload.customer || {}) as Record<string, unknown>;
  const cancelledAt = payload.cancelled_at ? new Date(String(payload.cancelled_at)) : null;

  return prisma.$transaction(async (tx) => {
    const orderMap = await tx.shopifyOrderMapping.upsert({
      where: { shopifyOrderId },
      update: {
        financialStatus,
        fulfillmentStatus,
        totalPricePaise: priceToPaise(payload.total_price as string),
        cancelledAt,
        syncedAt: new Date(),
        lineItems: lineItems as Prisma.InputJsonValue,
      },
      create: {
        shopifyOrderId,
        orderNumber,
        customerEmail: (payload.email as string) || (customer.email as string) || null,
        customerName: [customer.first_name, customer.last_name].filter(Boolean).join(' ') || null,
        financialStatus,
        fulfillmentStatus,
        totalPricePaise: priceToPaise(payload.total_price as string),
        currency: String(payload.currency || 'INR'),
        lineItems: lineItems as Prisma.InputJsonValue,
        shippingAddress: (payload.shipping_address || null) as Prisma.InputJsonValue,
        cancelledAt,
        orderCreatedAt: payload.created_at ? new Date(String(payload.created_at)) : new Date(),
      },
    });

    // If order cancelled, release active reservations safely
    if (cancelledAt || financialStatus === 'VOIDED') {
      const activeRes = await tx.stockReservation.findMany({
        where: { referenceType: 'SHOPIFY_ORDER', referenceId: orderMap.id, status: ReservationStatus.ACTIVE },
      });
      for (const r of activeRes) {
        const balance = await tx.inventoryBalance.findFirst({
          where: { warehouseId: r.warehouseId, itemType: InventoryItemType.FINISHED_GOOD, variantId: r.variantId, rawMaterialId: null },
        });
        if (balance) {
          const newReserved = Math.max(0, Number(balance.reservedQty) - Number(r.quantity));
          await tx.inventoryBalance.update({ where: { id: balance.id }, data: { reservedQty: newReserved } });
          await tx.inventoryMovement.create({
            data: {
              warehouseId: r.warehouseId,
              itemType: InventoryItemType.FINISHED_GOOD,
              variantId: r.variantId,
              movementType: InventoryMovementType.RESERVATION_RELEASE,
              quantity: r.quantity,
              balanceAfter: balance.onHandQty,
              referenceType: 'SHOPIFY_ORDER',
              referenceId: orderMap.id,
              notes: `Released on cancellation of order ${orderNumber}`,
            },
          });
        }
        await tx.stockReservation.update({ where: { id: r.id }, data: { status: ReservationStatus.RELEASED } });
      }
      await tx.orderAllocation.updateMany({
        where: { shopifyOrderMapId: orderMap.id, status: ReservationStatus.ACTIVE },
        data: { status: ReservationStatus.RELEASED },
      });
      await tx.manufacturingDemand.updateMany({
        where: { shopifyOrderMapId: orderMap.id },
        data: { status: DemandStatus.CANCELLED },
      });
      return orderMap;
    }

    const defaultWarehouse = await tx.warehouse.findFirst({ where: { isDefault: true, isActive: true } });

    for (const item of lineItems) {
      const lineItemId = String(item.id || item.variant_id || item.sku);
      const sku = typeof item.sku === 'string' ? item.sku.trim() : '';
      const qty = Math.max(1, Number(item.quantity) || 1);

      let localVariant = sku ? await tx.productVariant.findUnique({ where: { sku } }) : null;
      if (!localVariant && item.variant_id) {
        const gid = `gid://shopify/ProductVariant/${item.variant_id}`;
        const vMap = await tx.shopifyVariantMapping.findUnique({
          where: { shopifyVariantId: gid },
          include: { localVariant: true },
        });
        localVariant = vMap?.localVariant ?? null;
      }
      if (!localVariant) continue;

      const existingDemand = await tx.manufacturingDemand.findUnique({
        where: { shopifyOrderMapId_shopifyLineItemId: { shopifyOrderMapId: orderMap.id, shopifyLineItemId: lineItemId } },
      });
      if (existingDemand) continue;

      let allocated = 0;
      if (defaultWarehouse) {
        const bal = await tx.inventoryBalance.findFirst({
          where: { warehouseId: defaultWarehouse.id, itemType: InventoryItemType.FINISHED_GOOD, variantId: localVariant.id, rawMaterialId: null },
        });
        const available = bal ? Math.max(0, Number(bal.onHandQty) - Number(bal.reservedQty) - Number(bal.quarantineQty)) : 0;
        allocated = Math.min(qty, Math.floor(available));
        if (allocated > 0 && bal) {
          await tx.inventoryBalance.update({
            where: { id: bal.id },
            data: { reservedQty: Number(bal.reservedQty) + allocated },
          });
          await tx.stockReservation.create({
            data: {
              warehouseId: defaultWarehouse.id,
              itemType: InventoryItemType.FINISHED_GOOD,
              variantId: localVariant.id,
              quantity: allocated,
              status: ReservationStatus.ACTIVE,
              referenceType: 'SHOPIFY_ORDER',
              referenceId: orderMap.id,
            },
          });
          await tx.orderAllocation.create({
            data: {
              shopifyOrderMapId: orderMap.id,
              variantId: localVariant.id,
              quantity: allocated,
              status: ReservationStatus.ACTIVE,
            },
          });
          await tx.inventoryMovement.create({
            data: {
              warehouseId: defaultWarehouse.id,
              itemType: InventoryItemType.FINISHED_GOOD,
              variantId: localVariant.id,
              movementType: InventoryMovementType.RESERVATION,
              quantity: allocated,
              balanceAfter: bal.onHandQty,
              referenceType: 'SHOPIFY_ORDER',
              referenceId: orderMap.id,
              notes: `Reserved for Shopify order ${orderNumber}`,
            },
          });
        }
      }

      const shortage = qty - allocated;
      await tx.manufacturingDemand.create({
        data: {
          shopifyOrderMapId: orderMap.id,
          shopifyLineItemId: lineItemId,
          variantId: localVariant.id,
          requestedQty: qty,
          allocatedQty: allocated,
          shortageQty: shortage,
          status: shortage === 0 ? DemandStatus.ALLOCATED : allocated > 0 ? DemandStatus.PARTIALLY_ALLOCATED : DemandStatus.MANUFACTURING_REQUIRED,
          notes: shortage > 0 ? `Shortage of ${shortage} units — requires manual production plan approval.` : 'Fully allocated from approved stock.',
        },
      });
    }

    return orderMap;
  });
}

/**
 * Controlled outbound inventory push for explicitly mapped Shopify locations only.
 */
export async function reconcileVariantStockToShopify(variantId: string, warehouseId: string) {
  if (!env.SHOPIFY_INVENTORY_SYNC_ENABLED) {
    return { skipped: true, reason: 'SHOPIFY_INVENTORY_SYNC_ENABLED is false' };
  }
  const [locMap, varMap, balance] = await Promise.all([
    prisma.shopifyLocationMapping.findFirst({ where: { warehouseId, syncEnabled: true } }),
    prisma.shopifyVariantMapping.findUnique({ where: { localVariantId: variantId } }),
    prisma.inventoryBalance.findFirst({
      where: { warehouseId, itemType: InventoryItemType.FINISHED_GOOD, variantId, rawMaterialId: null },
    }),
  ]);

  if (!locMap || !varMap?.shopifyInventoryItemId || !balance) {
    return { skipped: true, reason: 'Missing explicit Shopify location or variant inventory item mapping' };
  }

  const sellableQty = Math.max(
    0,
    Math.floor(Number(balance.onHandQty) - Number(balance.reservedQty) - Number(balance.quarantineQty))
  );

  await setShopifyInventoryLevel({
    inventoryItemId: varMap.shopifyInventoryItemId,
    locationId: locMap.shopifyLocationId,
    availableQuantity: sellableQty,
  });

  await prisma.productVariant.update({
    where: { id: variantId },
    data: { shopifyInventoryQty: sellableQty, availableForSale: sellableQty > 0 },
  });

  await prisma.shopifyLocationMapping.update({
    where: { id: locMap.id },
    data: { lastReconciledAt: new Date(), syncStatus: SyncStatus.SYNCED },
  });

  return { skipped: false, sellableQty };
}
