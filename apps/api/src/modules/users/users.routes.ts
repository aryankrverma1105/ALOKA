import { Router } from 'express';
import { z } from 'zod';
import { UserType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission, requireUserTypes } from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import { hashPassword } from '../../utils/crypto.js';
import { AppError, ok, parsePagination } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const usersRouter = Router();

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  userType: z.enum(['ADMIN', 'STAFF', 'CUSTOMER']),
  phone: z.string().trim().max(32).optional().nullable(),
  mustChangePassword: z.boolean().default(false),
  // Required only when creating STAFF
  roleId: z.string().uuid().optional().nullable(),
  employeeCode: z.string().trim().min(2).max(32).optional().nullable(),
  department: z.string().trim().max(100).optional().nullable(),
  designation: z.string().trim().max(120).optional().nullable(),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(32).optional().nullable(),
  isActive: z.boolean().optional(),
  userType: z.enum(['ADMIN', 'STAFF', 'CUSTOMER']).optional(),
  mustChangePassword: z.boolean().optional(),
  roleId: z.string().uuid().optional().nullable(),
  employeeCode: z.string().trim().min(2).max(32).optional().nullable(),
  department: z.string().trim().max(100).optional().nullable(),
  designation: z.string().trim().max(120).optional().nullable(),
});

// List all users (Admins, Staff, Customers) with active session counts
usersRouter.get(
  '/',
  authenticate,
  requirePermission('staff.view'),
  asyncHandler(async (req, res) => {
    const { page, limit, skip, search } = parsePagination(req.query as Record<string, unknown>);
    const userTypeFilter =
      req.query.userType === 'ADMIN' || req.query.userType === 'STAFF' || req.query.userType === 'CUSTOMER'
        ? (req.query.userType as UserType)
        : undefined;

    const where = {
      deletedAt: null,
      ...(userTypeFilter ? { userType: userTypeFilter } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
              { phone: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const now = new Date();
    const [items, total, countsByType, activeCount] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ userType: 'asc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          userType: true,
          isActive: true,
          mustChangePassword: true,
          lastLoginAt: true,
          createdAt: true,
          staffProfile: {
            include: {
              role: { select: { id: true, name: true, slug: true } },
            },
          },
          _count: {
            select: {
              refreshSessions: {
                where: { revokedAt: null, expiresAt: { gt: now } },
              },
            },
          },
        },
      }),
      prisma.user.count({ where }),
      prisma.user.groupBy({
        by: ['userType'],
        where: { deletedAt: null },
        _count: { id: true },
      }),
      prisma.user.count({ where: { deletedAt: null, isActive: true } }),
    ]);

    const summary = {
      total: countsByType.reduce((s, c) => s + c._count.id, 0),
      active: activeCount,
      admins: countsByType.find((c) => c.userType === 'ADMIN')?._count.id ?? 0,
      staff: countsByType.find((c) => c.userType === 'STAFF')?._count.id ?? 0,
      customers: countsByType.find((c) => c.userType === 'CUSTOMER')?._count.id ?? 0,
    };

    ok(
      res,
      items.map((u) => ({
        ...u,
        activeSessions: u._count.refreshSessions,
      })),
      { page, limit, total, totalPages: Math.ceil(total / limit), summary }
    );
  })
);

// Create a new Admin, Staff, or Customer account (Admins only for creating ADMIN accounts)
usersRouter.post(
  '/',
  authenticate,
  requireUserTypes('ADMIN'),
  validate(createUserSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createUserSchema>;
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      throw AppError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
    }

    if (body.userType === 'STAFF') {
      if (!body.roleId) {
        throw AppError.badRequest('Please select a system role for Staff accounts.');
      }
      if (!body.employeeCode) {
        throw AppError.badRequest('Employee code is required for Staff accounts.');
      }
      const role = await prisma.role.findUnique({ where: { id: body.roleId } });
      if (!role) throw AppError.notFound('Selected role not found.');
    }

    const passwordHash = await hashPassword(body.password);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: body.name,
          email: body.email,
          phone: body.phone || null,
          passwordHash,
          userType: body.userType as UserType,
          isActive: true,
          mustChangePassword: body.mustChangePassword,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          userType: true,
          isActive: true,
          mustChangePassword: true,
          createdAt: true,
        },
      });

      if (body.userType === 'STAFF' && body.roleId && body.employeeCode) {
        await tx.staffProfile.create({
          data: {
            userId: user.id,
            roleId: body.roleId,
            employeeCode: body.employeeCode,
            department: body.department || null,
            designation: body.designation || null,
          },
        });
      }

      return user;
    });

    await recordAuditLog({
      req,
      action: `${body.userType}_ACCOUNT_CREATED`,
      entityType: 'User',
      entityId: created.id,
      changes: { email: created.email, name: created.name, userType: created.userType, mustChangePassword: body.mustChangePassword },
    });

    ok(res, created, undefined, 201);
  })
);

// Update user account details, status, or role (with last-admin & self-lockout protection)
usersRouter.patch(
  '/:id',
  authenticate,
  requireUserTypes('ADMIN'),
  validate(updateUserSchema),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const body = req.body as z.infer<typeof updateUserSchema>;
    const existing = await prisma.user.findUnique({
      where: { id },
      include: { staffProfile: true },
    });
    if (!existing || existing.deletedAt) throw AppError.notFound('User not found');

    // Safety guardrails: prevent self-deactivation or removing your own Admin access
    if (existing.id === req.user!.id && body.isActive === false) {
      throw AppError.badRequest('You cannot deactivate your own Admin account.');
    }
    if (existing.id === req.user!.id && body.userType && body.userType !== 'ADMIN') {
      throw AppError.badRequest('You cannot remove Admin privileges from your own account.');
    }

    // Prevent disabling/demoting the last active Admin
    if (
      existing.userType === 'ADMIN' &&
      (body.isActive === false || (body.userType && body.userType !== 'ADMIN'))
    ) {
      const otherActiveAdmins = await prisma.user.count({
        where: { userType: 'ADMIN', isActive: true, deletedAt: null, id: { not: existing.id } },
      });
      if (otherActiveAdmins === 0) {
        throw AppError.badRequest('Cannot disable or demote the last active Admin account.');
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
          ...(body.userType !== undefined ? { userType: body.userType as UserType } : {}),
          ...(body.mustChangePassword !== undefined ? { mustChangePassword: body.mustChangePassword } : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          userType: true,
          isActive: true,
          mustChangePassword: true,
          lastLoginAt: true,
        },
      });

      const targetType = (body.userType ?? existing.userType) as UserType;
      if (targetType === 'STAFF' && (body.roleId || body.department !== undefined || body.designation !== undefined)) {
        if (existing.staffProfile) {
          await tx.staffProfile.update({
            where: { id: existing.staffProfile.id },
            data: {
              ...(body.roleId ? { roleId: body.roleId } : {}),
              ...(body.department !== undefined ? { department: body.department || null } : {}),
              ...(body.designation !== undefined ? { designation: body.designation || null } : {}),
              ...(body.employeeCode ? { employeeCode: body.employeeCode } : {}),
            },
          });
        } else if (body.roleId) {
          await tx.staffProfile.create({
            data: {
              userId: id,
              roleId: body.roleId,
              employeeCode: body.employeeCode || `EMP-${id.slice(0, 5).toUpperCase()}`,
              department: body.department || null,
              designation: body.designation || null,
            },
          });
        }
      }

      if (body.isActive === false) {
        await tx.refreshSession.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return user;
    });

    await recordAuditLog({
      req,
      action: body.isActive === false ? 'USER_DEACTIVATED' : body.isActive === true ? 'USER_ACTIVATED' : 'USER_UPDATED',
      entityType: 'User',
      entityId: id,
      changes: { email: existing.email, ...body },
    });

    ok(res, updated);
  })
);

// Admin password reset for any account
usersRouter.post(
  '/:id/reset-password',
  authenticate,
  requireUserTypes('ADMIN'),
  validate(
    z.object({
      newPassword: z.string().min(8, 'Password must be at least 8 characters'),
      mustChangePassword: z.boolean().default(true),
    })
  ),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) throw AppError.notFound('User not found');

    const passwordHash = await hashPassword(req.body.newPassword);
    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        data: { passwordHash, mustChangePassword: req.body.mustChangePassword },
      }),
      prisma.refreshSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await recordAuditLog({
      req,
      action: 'USER_PASSWORD_RESET',
      entityType: 'User',
      entityId: id,
      changes: { email: existing.email, mustChangePassword: req.body.mustChangePassword },
    });

    ok(res, { reset: true });
  })
);
