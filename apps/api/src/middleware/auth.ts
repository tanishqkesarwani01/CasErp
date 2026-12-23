import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { Permission, RoleCode } from '@cas-erp/shared';
import { env } from '../config/env.js';
import { InstitutionSettingsModel, SessionModel, UserModel } from '../models/index.js';
import { getPermissionsForRole } from '../utils/roles.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  roleCode: RoleCode;
  permissions: Permission[];
  departmentId?: string | null;
  programId?: string | null;
  semesterNumber?: number | null;
  rollNo?: string | null;
  employeeId?: string | null;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function getSessionIdleMinutes(): Promise<number> {
  const settings = await InstitutionSettingsModel.findOne({ key: 'PRIMARY' }).lean<{
    sessionIdleMinutes?: number;
  }>();
  return settings?.sessionIdleMinutes || env.sessionIdleMinutes;
}

export async function getAttendanceThreshold(): Promise<number> {
  const settings = await InstitutionSettingsModel.findOne({ key: 'PRIMARY' }).lean<{
    attendanceThreshold?: number;
  }>();
  return settings?.attendanceThreshold || env.defaultAttendanceThreshold;
}

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const token =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    res.status(401).json({ error: 'Authentication required', code: 'UNAUTHENTICATED' });
    return;
  }

  let payload: { sub: string; sid: string; role: RoleCode };
  try {
    payload = jwt.verify(token, env.jwtAccessSecret) as {
      sub: string;
      sid: string;
      role: RoleCode;
    };
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token', code: 'TOKEN_INVALID' });
    return;
  }

  void (async () => {
    try {
      const session = await SessionModel.findById(payload.sid).lean<{
        _id: unknown;
        userId: unknown;
        revokedAt?: Date | null;
        expiresAt: Date;
        lastActivityAt: Date;
      }>();

      if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) {
        res.status(401).json({ error: 'Session expired or revoked', code: 'SESSION_REVOKED' });
        return;
      }

      const idleMinutes = await getSessionIdleMinutes();
      const idleMs = Date.now() - new Date(session.lastActivityAt).getTime();
      if (idleMs > idleMinutes * 60 * 1000) {
        await SessionModel.updateOne(
          { _id: session._id },
          { $set: { revokedAt: new Date() } }
        );
        res.status(401).json({
          error: `Session expired after ${idleMinutes} minutes of inactivity`,
          code: 'SESSION_IDLE_TIMEOUT',
        });
        return;
      }

      const user = await UserModel.findById(payload.sub).lean<{
        _id: unknown;
        email: string;
        name: string;
        roleCode: RoleCode;
        status: string;
        departmentId?: unknown;
        programId?: unknown;
        semesterNumber?: number | null;
        rollNo?: string | null;
        employeeId?: string | null;
      }>();

      if (!user || user.status !== 'ACTIVE') {
        res.status(403).json({ error: 'Account is inactive or missing', code: 'ACCOUNT_INACTIVE' });
        return;
      }

      await SessionModel.updateOne(
        { _id: session._id },
        { $set: { lastActivityAt: new Date() } }
      );

      const permissions = await getPermissionsForRole(user.roleCode);
      req.user = {
        id: String(user._id),
        email: user.email,
        name: user.name,
        roleCode: user.roleCode,
        permissions,
        departmentId: user.departmentId ? String(user.departmentId) : null,
        programId: user.programId ? String(user.programId) : null,
        semesterNumber: user.semesterNumber ?? null,
        rollNo: user.rollNo ?? null,
        employeeId: user.employeeId ?? null,
        sessionId: String(session._id),
      };

      next();
    } catch (err) {
      next(err);
    }
  })();
}

export function requirePermission(...needed: Permission[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required', code: 'UNAUTHENTICATED' });
      return;
    }
    if (req.user.roleCode === 'SUPER_ADMIN') {
      next();
      return;
    }
    const allowed = needed.some((p) => req.user!.permissions.includes(p));
    if (!allowed) {
      res.status(403).json({
        error: 'You do not have permission to perform this action',
        code: 'FORBIDDEN',
        required: needed,
      });
      return;
    }
    next();
  };
}

export function requireRole(...roles: RoleCode[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required', code: 'UNAUTHENTICATED' });
      return;
    }
    if (!roles.includes(req.user.roleCode)) {
      res.status(403).json({
        error: 'Access denied for current role',
        code: 'FORBIDDEN_ROLE',
      });
      return;
    }
    next();
  };
}
