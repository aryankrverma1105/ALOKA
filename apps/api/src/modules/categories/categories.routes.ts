import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const categoriesRouter = Router();

categoriesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { products: true } } },
    });
    ok(res, categories);
  })
);

categoriesRouter.patch(
  '/:id',
  authenticate,
  requirePermission('categories.manage'),
  validate(
    z.object({
      name: z.string().trim().min(2).max(120).optional(),
      slug: z.string().trim().min(2).max(120).optional(),
      description: z.string().max(500).nullable().optional(),
      imageUrl: z.string().nullable().optional(),
      imagePublicId: z.string().nullable().optional(),
      sortOrder: z.number().int().min(0).optional(),
      isActive: z.boolean().optional(),
      seoTitle: z.string().max(180).nullable().optional(),
      seoDescription: z.string().max(350).nullable().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const existing = await prisma.category.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw AppError.notFound('Category not found');

    const updated = await prisma.category.update({ where: { id: existing.id }, data: req.body });
    await recordAuditLog({ req, action: 'CATEGORY_UPDATED', entityType: 'Category', entityId: updated.id, changes: req.body });
    ok(res, updated);
  })
);
