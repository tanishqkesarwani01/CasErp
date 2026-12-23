import crypto from 'node:crypto';
import { canonicalJsonStringify } from '@cas-erp/shared';
import { env } from '../config/env.js';

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function signQrPayload(payload: unknown): string {
  const canonical = canonicalJsonStringify(payload);
  return crypto.createHmac('sha256', env.qrSigningSecret).update(canonical).digest('hex');
}

export function verifyQrPayloadSignature(payload: unknown, signature: string): boolean {
  if (!signature || typeof signature !== 'string') return false;
  const expected = signQrPayload(payload);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateCode(prefix: string): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${suffix}`;
}
