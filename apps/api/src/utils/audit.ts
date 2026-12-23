import type { Request } from 'express';
import { AuditEventModel } from '../models/index.js';

export interface AuditInput {
  req?: Request;
  actorId?: string | null;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
}

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    const authUser = (input.req as any)?.user;
    await AuditEventModel.create({
      actorId: input.actorId ?? authUser?.id ?? null,
      actorEmail: input.actorEmail ?? authUser?.email ?? 'SYSTEM',
      actorRole: input.actorRole ?? authUser?.roleCode ?? 'SYSTEM',
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      summary: input.summary,
      ip: input.req?.ip || input.req?.socket?.remoteAddress || '',
    });
  } catch (err) {
    console.error('[Audit] Failed to record audit event:', err);
  }
}
