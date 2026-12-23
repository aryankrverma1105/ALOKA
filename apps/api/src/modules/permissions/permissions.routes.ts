import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { AppError, ok } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const permissionsRouter = Router();

permissionsRouter.get(
  '/roles',
  authenticate,
  requirePermission('staff.view'),
  asyncHandler(async (_req, res) => {
    const roles = await prisma.role.findMany({
      orderBy: { name: 'asc' },
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { staffProfiles: true } },
      },
    });
    ok(res, roles);
  })
);

permissionsRouter.get(
  '/',
  authenticate,
  requirePermission('staff.view'),
  asyncHandler(async (_req, res) => {
    const perms = await prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { code: 'asc' }] });
    ok(res, perms);
  })
);

permissionsRouter.put(
  '/roles/:roleId/permissions',
  authenticate,
  requirePermission('roles.manage'),
  validate(z.object({ permissionIds: z.array(z.string().uuid()) })),
  asyncHandler(async (req, res) => {
    const role = await prisma.role.findUnique({ where: { id: String(req.params.roleId) } });
    if (!role) throw AppError.notFound('Role not found');

    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (req.body.permissionIds.length) {
        await tx.rolePermission.createMany({
          data: req.body.permissionIds.map((permissionId: string) => ({ roleId: role.id, permissionId })),
        });
      }
    });

    await recordAuditLog({ req, action: 'ROLE_PERMISSIONS_UPDATED', entityType: 'Role', entityId: role.id, changes: { count: req.body.permissionIds.length } });
    ok(res, { updated: true });
  })
);
