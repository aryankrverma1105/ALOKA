import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const collectionsRouter = Router();

collectionsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const items = await prisma.collection.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: { _count: { select: { products: true } } },
    });
    ok(res, items);
  })
);

collectionsRouter.post(
  '/',
  authenticate,
  requirePermission('collections.manage'),
  validate(
    z.object({
      title: z.string().trim().min(2).max(150),
      slug: z.string().trim().min(2).max(150),
      description: z.string().max(1000).nullable().optional(),
      imageUrl: z.string().nullable().optional(),
      isFeatured: z.boolean().default(false),
      isActive: z.boolean().default(true),
      sortOrder: z.number().int().default(0),
    })
  ),
  asyncHandler(async (req, res) => {
    const item = await prisma.collection.create({ data: req.body });
    await recordAuditLog({ req, action: 'COLLECTION_CREATED', entityType: 'Collection', entityId: item.id, changes: req.body });
    ok(res, item, undefined, 201);
  })
);

collectionsRouter.patch(
  '/:id',
  authenticate,
  requirePermission('collections.manage'),
  validate(
    z.object({
      title: z.string().trim().min(2).max(150).optional(),
      description: z.string().max(1000).nullable().optional(),
      imageUrl: z.string().nullable().optional(),
      isFeatured: z.boolean().optional(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const existing = await prisma.collection.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw AppError.notFound('Collection not found');
    const updated = await prisma.collection.update({ where: { id: existing.id }, data: req.body });
    await recordAuditLog({ req, action: 'COLLECTION_UPDATED', entityType: 'Collection', entityId: updated.id, changes: req.body });
    ok(res, updated);
  })
);

collectionsRouter.delete(
  '/:id',
  authenticate,
  requirePermission('collections.manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    await prisma.collection.delete({ where: { id } });
    await recordAuditLog({ req, action: 'COLLECTION_DELETED', entityType: 'Collection', entityId: id });
    ok(res, { deleted: true });
  })
);
