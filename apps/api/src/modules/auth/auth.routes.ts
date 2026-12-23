import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { UserType } from '@prisma/client';
import { loginSchema, registerCustomerSchema, changePasswordSchema } from '@aloka/shared';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  authenticate,
  loadUserWithPermissions,
} from '../../middleware/auth.js';
import { asyncHandler, validate } from '../../middleware/errorHandler.js';
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  generateOpaqueToken,
  generateCsrfToken,
  sha256,
} from '../../utils/crypto.js';
import { AppError, ok } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';
import { sendEmail } from '../../services/email.js';

export const authRouter = Router();

function setAuthCookies(res: Response, accessToken: string, refreshToken: string, csrfToken: string) {
  const base = {
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    path: '/',
  };
  res.cookie(ACCESS_COOKIE_NAME, accessToken, { ...base, httpOnly: true, maxAge: 15 * 60 * 1000 });
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...base,
    httpOnly: true,
    maxAge: env.JWT_REFRESH_EXPIRES_IN_DAYS * 86400 * 1000,
  });
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...base,
    httpOnly: false,
    maxAge: env.JWT_REFRESH_EXPIRES_IN_DAYS * 86400 * 1000,
  });
}

function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE_NAME, { path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
}

function serializeUser(u: NonNullable<Awaited<ReturnType<typeof loadUserWithPermissions>>>) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    userType: u.userType,
    roleSlug: u.roleSlug,
    roleName: u.roleName,
    staffProfileId: u.staffProfileId,
    mustChangePassword: u.mustChangePassword,
    permissions: Array.from(u.permissions),
  };
}

authRouter.get('/csrf', (_req, res) => {
  const token = generateCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
  });
  ok(res, { csrfToken: token });
});

authRouter.post(
  '/register',
  validate(registerCustomerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw AppError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
    }
    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: { name, email, passwordHash, userType: UserType.CUSTOMER },
    });

    const refreshToken = generateOpaqueToken();
    const familyId = crypto.randomUUID();
    await prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        familyId,
        userAgent: req.headers['user-agent']?.slice(0, 250),
        ipAddress: req.ip,
        expiresAt: new Date(Date.now() + env.JWT_REFRESH_EXPIRES_IN_DAYS * 86400 * 1000),
      },
    });

    const accessToken = signAccessToken({ sub: user.id, email: user.email, userType: user.userType });
    const csrfToken = generateCsrfToken();
    setAuthCookies(res, accessToken, refreshToken, csrfToken);

    const hydrated = await loadUserWithPermissions(user.id);
    await recordAuditLog({ req, actorUserId: user.id, actorEmail: user.email, action: 'CUSTOMER_REGISTERED', entityType: 'User', entityId: user.id });
    ok(res, { user: serializeUser(hydrated!), csrfToken }, undefined, 201);
  })
);

function getClientIp(req: { headers: Record<string, string | string[] | undefined>; ip?: string }): string | undefined {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.ip;
}

authRouter.post(
  '/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.deletedAt) {
      await recordAuditLog({
        req,
        actorEmail: email,
        action: 'USER_LOGIN_FAILED',
        entityType: 'User',
        changes: { reason: 'UNKNOWN_EMAIL' },
      });
      throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }
    if (!user.isActive) {
      await recordAuditLog({
        req,
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'USER_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        changes: { reason: 'ACCOUNT_DISABLED' },
      });
      throw AppError.forbidden('This account has been deactivated', 'ACCOUNT_DISABLED');
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await recordAuditLog({
        req,
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'USER_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        changes: { reason: 'WRONG_PASSWORD' },
      });
      throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

    const refreshToken = generateOpaqueToken();
    const familyId = crypto.randomUUID();
    await prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        familyId,
        userAgent: req.headers['user-agent']?.slice(0, 250),
        ipAddress: getClientIp(req),
        expiresAt: new Date(Date.now() + env.JWT_REFRESH_EXPIRES_IN_DAYS * 86400 * 1000),
      },
    });

    const hydrated = await loadUserWithPermissions(user.id);
    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      userType: user.userType,
      roleSlug: hydrated?.roleSlug,
    });
    const csrfToken = generateCsrfToken();
    setAuthCookies(res, accessToken, refreshToken, csrfToken);

    await recordAuditLog({
      req,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id,
      changes: { userType: user.userType, role: hydrated?.roleName || user.userType },
    });
    ok(res, { user: serializeUser(hydrated!), csrfToken });
  })
);

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefresh || typeof rawRefresh !== 'string') {
      throw AppError.unauthorized('Refresh token missing');
    }
    const tokenHash = sha256(rawRefresh);
    const session = await prisma.refreshSession.findUnique({ where: { tokenHash } });
    if (!session) {
      clearAuthCookies(res);
      throw AppError.unauthorized('Invalid refresh token');
    }

    // Reuse detection: revoke whole family if already rotated/revoked
    if (session.revokedAt) {
      await prisma.refreshSession.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      clearAuthCookies(res);
      throw AppError.unauthorized('Refresh session revoked due to reuse detection');
    }

    if (session.expiresAt < new Date()) {
      await prisma.refreshSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
      clearAuthCookies(res);
      throw AppError.unauthorized('Refresh session expired');
    }

    const hydrated = await loadUserWithPermissions(session.userId);
    if (!hydrated) {
      clearAuthCookies(res);
      throw AppError.unauthorized('User inactive');
    }

    const newRefreshToken = generateOpaqueToken();
    const newSession = await prisma.$transaction(async (tx) => {
      const created = await tx.refreshSession.create({
        data: {
          userId: session.userId,
          tokenHash: sha256(newRefreshToken),
          familyId: session.familyId,
          userAgent: req.headers['user-agent']?.slice(0, 250),
          ipAddress: req.ip,
          expiresAt: new Date(Date.now() + env.JWT_REFRESH_EXPIRES_IN_DAYS * 86400 * 1000),
        },
      });
      await tx.refreshSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date(), replacedByTokenId: created.id },
      });
      return created;
    });

    const accessToken = signAccessToken({
      sub: hydrated.id,
      email: hydrated.email,
      userType: hydrated.userType,
      roleSlug: hydrated.roleSlug,
    });
    const csrfToken = generateCsrfToken();
    setAuthCookies(res, accessToken, newRefreshToken, csrfToken);

    ok(res, { user: serializeUser(hydrated), csrfToken, sessionId: newSession.id });
  })
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    let logoutUser: { id: string; email: string } | null = null;
    if (typeof rawRefresh === 'string' && rawRefresh.length > 0) {
      const existing = await prisma.refreshSession.findUnique({
        where: { tokenHash: sha256(rawRefresh) },
        include: { user: { select: { id: true, email: true } } },
      });
      if (existing) logoutUser = existing.user;
      await prisma.refreshSession.updateMany({
        where: { tokenHash: sha256(rawRefresh), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    if (logoutUser) {
      await recordAuditLog({
        req,
        actorUserId: logoutUser.id,
        actorEmail: logoutUser.email,
        action: 'USER_LOGOUT',
        entityType: 'User',
        entityId: logoutUser.id,
      });
    }
    clearAuthCookies(res);
    ok(res, { loggedOut: true });
  })
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    ok(res, { user: serializeUser({ ...req.user! }) });
  })
);

authRouter.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw AppError.notFound('User not found');

    const matches = await verifyPassword(currentPassword, user.passwordHash);
    if (!matches) {
      throw AppError.badRequest('Current password is incorrect', undefined, 'INVALID_CURRENT_PASSWORD');
    }

    const newHash = await hashPassword(newPassword);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash, mustChangePassword: false },
      }),
      prisma.refreshSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await recordAuditLog({ req, action: 'PASSWORD_CHANGED', entityType: 'User', entityId: user.id });
    clearAuthCookies(res);
    ok(res, { changed: true, message: 'Password updated. Please sign in again.' });
  })
);

authRouter.post(
  '/forgot-password',
  validate(z.object({ email: z.string().trim().toLowerCase().email() })),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (user && user.isActive) {
      const token = generateOpaqueToken(32);
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      await sendEmail({
        to: user.email,
        subject: 'ALOKA — Password Reset Request',
        html: `<p>Hello ${user.name},</p><p>Use this link within 1 hour to reset your password:</p><p><a href="${env.FRONTEND_URL}/reset-password?token=${token}">Reset Password</a></p>`,
      });
    }
    ok(res, { message: 'If an account matches that email, a reset link has been sent.' });
  })
);

authRouter.post(
  '/reset-password',
  validate(
    z.object({
      token: z.string().min(16),
      newPassword: z.string().min(8),
    })
  ),
  asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body;
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw AppError.badRequest('Reset token is invalid or expired');
    }
    const passwordHash = await hashPassword(newPassword);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash, mustChangePassword: false } }),
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.refreshSession.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    ok(res, { reset: true });
  })
);
