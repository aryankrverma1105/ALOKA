import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { ok } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const cmsRouter = Router();

cmsRouter.get(
  '/public',
  asyncHandler(async (_req, res) => {
    const [navigation, testimonials, banners, homePage, settings] = await Promise.all([
      prisma.navigationItem.findMany({ where: { isVisible: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.testimonial.findMany({ where: { isFeatured: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.banner.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.cmsPage.findUnique({ where: { slug: 'home' }, include: { sections: { where: { isVisible: true }, orderBy: { sortOrder: 'asc' } } } }),
      prisma.siteSetting.findMany({ where: { group: 'GENERAL' } }),
    ]);
    ok(res, { navigation, testimonials, banners, homePage, settings });
  })
);

cmsRouter.get(
  '/settings',
  authenticate,
  requirePermission('settings.manage'),
  asyncHandler(async (_req, res) => {
    const settings = await prisma.siteSetting.findMany({ orderBy: [{ group: 'asc' }, { key: 'asc' }] });
    ok(res, settings);
  })
);

cmsRouter.put(
  '/settings/:key',
  authenticate,
  requirePermission('settings.manage'),
  validate(z.object({ value: z.any(), description: z.string().optional() })),
  asyncHandler(async (req, res) => {
    const key = String(req.params.key);
    const updated = await prisma.siteSetting.upsert({
      where: { key },
      update: { value: req.body.value, ...(req.body.description ? { description: req.body.description } : {}) },
      create: { key, value: req.body.value, description: req.body.description },
    });
    await recordAuditLog({ req, action: 'SITE_SETTING_UPDATED', entityType: 'SiteSetting', entityId: updated.key, changes: req.body.value });
    ok(res, updated);
  })
);
