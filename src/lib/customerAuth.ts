import crypto from 'node:crypto';
import { SESSION_SIGNING_SECRET } from './sessionSecret.ts';

const CUSTOMER_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const revokedTokenIds = new Set<string>();

export interface VerifiedCustomerToken {
  uid: string;
  tokenId: string;
  expiresAt: number;
}

export function hashCustomerPassword(password: string): { saltHex: string; hashHex: string } {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
  return { saltHex, hashHex: derivedKey.toString('hex') };
}

export function verifyCustomerPassword(
  candidate: string,
  saltHex: string,
  expectedHashHex: string
): boolean {
  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(expectedHashHex, 'hex');
    const derived = crypto.scryptSync(candidate, salt, 64);
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function issueCustomerToken(uid: string): { token: string; expiresAt: number } {
  const tokenId = crypto.randomBytes(16).toString('hex');
  const expiresAt = Date.now() + CUSTOMER_SESSION_TTL_MS;
  const payload = `cust.${uid}.${expiresAt}.${tokenId}`;
  const sigHex = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('hex');
  return { token: `${payload}.${sigHex}`, expiresAt };
}

export function verifyCustomerToken(token: string): VerifiedCustomerToken | null {
  const parts = token.split('.');
  if (parts.length !== 5 || parts[0] !== 'cust') return null;

  const [, uid, expStr, tokenId, sigHex] = parts;
  if (!uid || !expStr || !tokenId || !sigHex) return null;

  const expiresAt = Number(expStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
    return null;
  }

  if (revokedTokenIds.has(tokenId)) {
    return null;
  }

  const payload = `cust.${uid}.${expStr}.${tokenId}`;
  const expectedSigHex = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('hex');

  try {
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expectedSigHex, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
  } catch {
    return null;
  }

  return { uid, tokenId, expiresAt };
}

export function revokeCustomerToken(token: string): void {
  const verified = verifyCustomerToken(token);
  if (verified) {
    revokedTokenIds.add(verified.tokenId);
  }
}
