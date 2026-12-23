import type { Request, Response, NextFunction } from 'express';
import { PERMISSIONS, type PermissionCode } from '@aloka/shared';
import { prisma } from '../config/prisma.js';
import { verifyAccessToken } from '../utils/crypto.js';
import { AppError } from '../utils/http.js';

export const ACCESS_COOKIE_NAME = 'aloka_access_token';
export const REFRESH_COOKIE_NAME = 'aloka_refresh_token';
export const CSRF_COOKIE_NAME = 'aloka_csrf_token';

const ALL_PERMISSION_CODES = PERMISSIONS.map((p) => p.code) as PermissionCode[];

export async function loadUserWithPermissions(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      staffProfile: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
          permissionOverrides: {
            include: { permission: true },
          },
        },
      },
    },
  });

  if (!user || !user.isActive || user.deletedAt) {
    return null;
  }

  const permissions = new Set<PermissionCode>();
  let roleSlug: string | null = null;
  let roleName: string | null = null;
  let staffProfileId: string | null = null;

  if (user.userType === 'ADMIN') {
    for (const code of ALL_PERMISSION_CODES) {
      permissions.add(code);
    }
    roleSlug = 'admin';
    roleName = 'Administrator';
  } else if (user.userType === 'STAFF' && user.staffProfile) {
    staffProfileId = user.staffProfile.id;
    roleSlug = user.staffProfile.role.slug;
    roleName = user.staffProfile.role.name;

    for (const rp of user.staffProfile.role.rolePermissions) {
      permissions.add(rp.permission.code as PermissionCode);
    }
    // Apply granular overrides (never grants Admin implicitly)
    for (const override of user.staffProfile.permissionOverrides) {
      const code = override.permission.code as PermissionCode;
      if (override.allowed) {
        permissions.add(code);
      } else {
        permissions.delete(code);
      }
    }
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    userType: user.userType,
    roleSlug,
    roleName,
    staffProfileId,
    mustChangePassword: user.mustChangePassword,
    permissions,
  };
}

function extractAccessToken(req: Request): string | null {
  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return next(AppError.unauthorized('Authentication required'));
    }
    const payload = verifyAccessToken(token);
    const user = await loadUserWithPermissions(payload.sub);
    if (!user) {
      return next(AppError.unauthorized('Account inactive or no longer exists'));
    }
    req.user = user;
    next();
  } catch {
    next(AppError.unauthorized('Invalid or expired access token'));
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractAccessToken(req);
    if (!token) return next();
    const payload = verifyAccessToken(token);
    const user = await loadUserWithPermissions(payload.sub);
    if (user) req.user = user;
    next();
  } catch {
    next();
  }
}

export function requireUserTypes(...allowed: Array<'ADMIN' | 'STAFF' | 'CUSTOMER'>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!allowed.includes(req.user.userType)) {
      return next(AppError.forbidden('Access denied for this account type'));
    }
    next();
  };
}

export function requirePermission(...codes: PermissionCode[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(AppError.unauthorized());
    if (req.user.userType === 'ADMIN') return next();
    if (req.user.userType !== 'STAFF') {
      return next(AppError.forbidden('Staff or Admin access required'));
    }
    if (req.user.mustChangePassword) {
      return next(AppError.forbidden('You must change your temporary password before continuing', 'PASSWORD_CHANGE_REQUIRED'));
    }
    const missing = codes.filter((c) => !req.user!.permissions.has(c));
    if (missing.length > 0) {
      return next(AppError.forbidden(`Missing required permission: ${missing.join(', ')}`));
    }
    next();
  };
}

export function requireAnyPermission(...codes: PermissionCode[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(AppError.unauthorized());
    if (req.user.userType === 'ADMIN') return next();
    if (req.user.userType !== 'STAFF') {
      return next(AppError.forbidden('Staff or Admin access required'));
    }
    if (req.user.mustChangePassword) {
      return next(AppError.forbidden('You must change your temporary password before continuing', 'PASSWORD_CHANGE_REQUIRED'));
    }
    if (!codes.some((c) => req.user!.permissions.has(c))) {
      return next(AppError.forbidden(`Requires one of: ${codes.join(', ')}`));
    }
    next();
  };
}
