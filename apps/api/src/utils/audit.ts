import type { Request } from 'express';
import { prisma } from '../config/prisma.js';
import { logger } from '../config/logger.js';

interface AuditInput {
  req?: Request;
  actorUserId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  changes?: unknown;
}

export async function recordAuditLog(input: AuditInput): Promise<void> {
  try {
    const actorUserId = input.actorUserId ?? input.req?.user?.id ?? null;
    const actorEmail = input.actorEmail ?? input.req?.user?.email ?? null;
    const ipAddress =
      (typeof input.req?.headers['x-forwarded-for'] === 'string'
        ? input.req.headers['x-forwarded-for'].split(',')[0].trim()
        : input.req?.ip) || null;
    const userAgent = input.req?.headers['user-agent']?.slice(0, 500) || null;

    await prisma.auditLog.create({
      data: {
        actorUserId,
        actorEmail,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        changes: input.changes !== undefined ? JSON.parse(JSON.stringify(input.changes)) : undefined,
        ipAddress,
        userAgent,
      },
    });
  } catch (err) {
    logger.warn('Failed to write audit log', { action: input.action, error: (err as Error).message });
  }
}
