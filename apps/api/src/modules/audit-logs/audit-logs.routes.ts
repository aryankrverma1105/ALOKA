import { Router } from 'express';
import { prisma } from '../../config/prisma.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { AppError, ok, parsePagination } from '../../utils/http.js';
import { recordAuditLog } from '../../utils/audit.js';

export const auditLogsRouter = Router();

function parseUserAgent(ua: string | null | undefined) {
  if (!ua) return { browser: 'Unknown', os: 'Unknown', device: 'Unknown' };
  let browser = 'Other Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  else if (/curl/i.test(ua)) browser = 'cURL / Script';
  else if (/PowerShell/i.test(ua)) browser = 'PowerShell';

  let os = 'Other OS';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  const device = /Mobile|Android|iPhone|iPad/i.test(ua) ? 'Mobile' : 'Desktop';
  return { browser, os, device };
}

function normalizeIp(ip: string | null | undefined): string {
  if (!ip) return 'Unknown';
  return ip.replace(/^::ffff:/, '');
}

// Activity & Audit Log (who did what, when, from which IP & device)
auditLogsRouter.get(
  '/',
  authenticate,
  requirePermission('audit_logs.view'),
  asyncHandler(async (req, res) => {
    const { page, limit, skip, search } = parsePagination(req.query as Record<string, unknown>);
    const actionFilter = typeof req.query.action === 'string' && req.query.action.trim() ? req.query.action.trim() : undefined;
    const entityFilter = typeof req.query.entityType === 'string' && req.query.entityType.trim() ? req.query.entityType.trim() : undefined;

    const where = {
      ...(actionFilter ? { action: { contains: actionFilter, mode: 'insensitive' as const } } : {}),
      ...(entityFilter ? { entityType: { equals: entityFilter, mode: 'insensitive' as const } } : {}),
      ...(search
        ? {
            OR: [
              { action: { contains: search, mode: 'insensitive' as const } },
              { entityType: { contains: search, mode: 'insensitive' as const } },
              { actorEmail: { contains: search, mode: 'insensitive' as const } },
              { ipAddress: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total, distinctActions] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { name: true, email: true, userType: true } },
        },
      }),
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        select: { action: true },
        distinct: ['action'],
        orderBy: { action: 'asc' },
        take: 100,
      }),
    ]);

    ok(
      res,
      items.map((a) => ({
        ...a,
        ipAddress: normalizeIp(a.ipAddress),
        client: parseUserAgent(a.userAgent),
      })),
      {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        actions: distinctActions.map((d) => d.action),
      }
    );
  })
);

// Live Login Sessions (who is logged in right now, from where & on which device)
auditLogsRouter.get(
  '/sessions',
  authenticate,
  requirePermission('audit_logs.view'),
  asyncHandler(async (req, res) => {
    const includeRevoked = req.query.includeRevoked === 'true';
    const now = new Date();

    const sessions = await prisma.refreshSession.findMany({
      where: includeRevoked
        ? {}
        : { revokedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            userType: true,
            isActive: true,
            lastLoginAt: true,
            staffProfile: {
              select: { role: { select: { name: true } } },
            },
          },
        },
      },
    });

    ok(
      res,
      sessions.map((s) => ({
        id: s.id,
        userId: s.userId,
        user: {
          ...s.user,
          roleName: s.user.staffProfile?.role?.name || s.user.userType,
        },
        ipAddress: normalizeIp(s.ipAddress),
        client: parseUserAgent(s.userAgent),
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        revokedAt: s.revokedAt,
        isActive: !s.revokedAt && s.expiresAt > now,
      }))
    );
  })
);

// Force-logout any session immediately
auditLogsRouter.post(
  '/sessions/:id/revoke',
  authenticate,
  requirePermission('audit_logs.view'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const session = await prisma.refreshSession.findUnique({
      where: { id },
      include: { user: { select: { email: true } } },
    });
    if (!session) throw AppError.notFound('Session not found');

    await prisma.refreshSession.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog({
      req,
      action: 'SESSION_REVOKED',
      entityType: 'RefreshSession',
      entityId: id,
      changes: { targetEmail: session.user.email, targetIp: normalizeIp(session.ipAddress) },
    });

    ok(res, { revoked: true });
  })
);
