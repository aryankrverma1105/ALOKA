import { Router } from 'express';
import { z } from 'zod';
import { UserType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { hashPassword } from '../../utils/crypto.js';
import { AppError, ok } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const staffRouter = Router();

staffRouter.get(
  '/',
  authenticate,
  requirePermission('staff.view'),
  asyncHandler(async (_req, res) => {
    const items = await prisma.staffProfile.findMany({
      orderBy: { employeeCode: 'asc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isActive: true,
            mustChangePassword: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
        role: { include: { rolePermissions: { include: { permission: true } } } },
        workCenter: { select: { id: true, code: true, name: true } },
        permissionOverrides: { include: { permission: true } },
      },
    });
    ok(res, items);
  })
);

staffRouter.post(
  '/',
  authenticate,
  requirePermission('staff.manage'),
  validate(
    z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().toLowerCase().email(),
      temporaryPassword: z.string().min(8),
      employeeCode: z.string().trim().min(2).max(32),
      department: z.string().max(100).optional(),
      designation: z.string().max(120).optional(),
      roleId: z.string().uuid(),
      workCenterId: z.string().uuid().nullable().optional(),
      phone: z.string().max(32).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const existing = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (existing) throw AppError.conflict('Email already registered');

    const role = await prisma.role.findUnique({ where: { id: req.body.roleId } });
    if (!role) throw AppError.notFound('Assigned role not found');

    const passwordHash = await hashPassword(req.body.temporaryPassword);
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: req.body.name,
          email: req.body.email,
          phone: req.body.phone,
          passwordHash,
          userType: UserType.STAFF,
          isActive: true,
          mustChangePassword: true, // Forced password change on first login
        },
      });
      return tx.staffProfile.create({
        data: {
          userId: user.id,
          employeeCode: req.body.employeeCode,
          department: req.body.department,
          designation: req.body.designation,
          roleId: role.id,
          workCenterId: req.body.workCenterId ?? null,
        },
        include: {
          user: { select: { id: true, name: true, email: true, isActive: true, mustChangePassword: true } },
          role: true,
        },
      });
    });

    await recordAuditLog({ req, action: 'STAFF_CREATED', entityType: 'StaffProfile', entityId: created.id, changes: { email: req.body.email, role: role.slug } });
    ok(res, created, undefined, 201);
  })
);

staffRouter.patch(
  '/:id',
  authenticate,
  requirePermission('staff.manage'),
  validate(
    z.object({
      roleId: z.string().uuid().optional(),
      department: z.string().max(100).optional(),
      designation: z.string().max(120).optional(),
      workCenterId: z.string().uuid().nullable().optional(),
      isActive: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const profile = await prisma.staffProfile.findUnique({ where: { id: String(req.params.id) } });
    if (!profile) throw AppError.notFound('Staff profile not found');

    const { isActive, ...profileUpdates } = req.body;
    await prisma.$transaction(async (tx) => {
      if (Object.keys(profileUpdates).length) {
        await tx.staffProfile.update({ where: { id: profile.id }, data: profileUpdates });
      }
      if (isActive !== undefined) {
        await tx.user.update({ where: { id: profile.userId }, data: { isActive } });
        if (!isActive) {
          await tx.refreshSession.updateMany({ where: { userId: profile.userId, revokedAt: null }, data: { revokedAt: new Date() } });
        }
      }
    });

    await recordAuditLog({ req, action: 'STAFF_UPDATED', entityType: 'StaffProfile', entityId: profile.id, changes: req.body });
    ok(res, { updated: true });
  })
);

staffRouter.put(
  '/:id/overrides',
  authenticate,
  requirePermission('staff.manage'),
  validate(
    z.object({
      overrides: z.array(
        z.object({
          permissionId: z.string().uuid(),
          allowed: z.boolean(),
          reason: z.string().max(300).optional(),
        })
      ),
    })
  ),
  asyncHandler(async (req, res) => {
    const profile = await prisma.staffProfile.findUnique({ where: { id: String(req.params.id) } });
    if (!profile) throw AppError.notFound('Staff profile not found');

    await prisma.$transaction(async (tx) => {
      await tx.staffPermissionOverride.deleteMany({ where: { staffProfileId: profile.id } });
      if (req.body.overrides.length) {
        await tx.staffPermissionOverride.createMany({
          data: req.body.overrides.map((o: { permissionId: string; allowed: boolean; reason?: string }) => ({
            staffProfileId: profile.id,
            permissionId: o.permissionId,
            allowed: o.allowed,
            reason: o.reason ?? null,
          })),
        });
      }
    });

    await recordAuditLog({ req, action: 'STAFF_PERMISSION_OVERRIDES_SET', entityType: 'StaffProfile', entityId: profile.id, changes: { count: req.body.overrides.length } });
    ok(res, { updated: true });
  })
);
