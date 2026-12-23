import { Router } from 'express';
import { Prisma, WebhookStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { verifyShopifyHmac } from '../../utils/crypto.js';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { AppError, ok } from '../../utils/http.js';
import { processShopifyOrderPayload } from '../../services/shopifySync.js';
import { logger } from '../../config/logger.js';

export const shopifyWebhooksRouter = Router();

shopifyWebhooksRouter.post(
  '/:topic',
  asyncHandler(async (req, res) => {
    const hmacHeader = req.headers['x-shopify-hmac-sha256'] as string | undefined;
    const topicHeader = (req.headers['x-shopify-topic'] as string | undefined) || String(req.params.topic).replace('-', '/');
    const webhookId =
      (req.headers['x-shopify-webhook-id'] as string | undefined) ||
      `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const shopDomain = req.headers['x-shopify-shop-domain'] as string | undefined;

    if (!req.rawBody) {
      throw AppError.badRequest('Raw request body missing for HMAC verification');
    }

    const secret = env.SHOPIFY_WEBHOOK_SECRET;
    const verified = verifyShopifyHmac(req.rawBody, hmacHeader, secret);
    if (!verified) {
      logger.warn('Rejected unverified Shopify webhook', { topic: topicHeader, webhookId, shopDomain });
      throw AppError.unauthorized('Invalid Shopify webhook HMAC signature', 'INVALID_WEBHOOK_HMAC');
    }

    // Idempotency check
    const existing = await prisma.shopifyWebhookEvent.findUnique({ where: { webhookId } });
    if (existing) {
      return ok(res, { received: true, duplicate: true, eventId: existing.id });
    }

    const payload = (req.body || {}) as Record<string, unknown>;
    const event = await prisma.shopifyWebhookEvent.create({
      data: {
        webhookId,
        topic: topicHeader,
        shopDomain: shopDomain ?? null,
        hmacVerified: true,
        status: WebhookStatus.PROCESSING,
        payload: payload as Prisma.InputJsonValue,
        attempts: 1,
      },
    });

    try {
      if (
        topicHeader === 'orders/create' ||
        topicHeader === 'orders/updated' ||
        topicHeader === 'orders/cancelled' ||
        topicHeader === 'refunds/create' ||
        topicHeader === 'fulfillments/create' ||
        topicHeader === 'fulfillments/update'
      ) {
        await processShopifyOrderPayload(payload);
      } else if (topicHeader === 'products/delete' && payload.id) {
        const gid = `gid://shopify/Product/${payload.id}`;
        const mapping = await prisma.shopifyProductMapping.findUnique({ where: { shopifyProductId: gid } });
        if (mapping) {
          await prisma.product.update({ where: { id: mapping.localProductId }, data: { isPublished: false } });
        }
      }
      // Note: products/create, products/update, inventory_levels/update are recorded and can trigger incremental sync

      await prisma.shopifyWebhookEvent.update({
        where: { id: event.id },
        data: { status: WebhookStatus.PROCESSED, processedAt: new Date() },
      });
    } catch (err) {
      await prisma.shopifyWebhookEvent.update({
        where: { id: event.id },
        data: { status: WebhookStatus.FAILED, errorMessage: (err as Error).message },
      });
      logger.error('Shopify webhook processing failed', { webhookId, topic: topicHeader, error: (err as Error).message });
    }

    ok(res, { received: true, eventId: event.id });
  })
);
