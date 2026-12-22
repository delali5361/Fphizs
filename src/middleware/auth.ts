import type { NextFunction, Request, Response } from 'express';
import { getCustomerUserByUid } from '../db/repository.ts';
import { verifyCustomerToken } from '../lib/customerAuth.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthenticatedCustomer {
  uid: string;
  email?: string;
  name?: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedCustomer;
}

async function resolveAuthenticatedCustomer(token: string): Promise<AuthenticatedCustomer | null> {
  const custom = verifyCustomerToken(token);
  if (custom) {
    const dbUser = await getCustomerUserByUid(custom.uid);
    if (!dbUser) return null;
    return {
      uid: dbUser.uid,
      email: dbUser.email,
      name: dbUser.name,
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token' });
    return;
  }

  const resolved = await resolveAuthenticatedCustomer(token);
  if (!resolved) {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
    return;
  }

  req.user = resolved;
  next();
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      const resolved = await resolveAuthenticatedCustomer(token);
      if (resolved) {
        req.user = resolved;
      }
    }
  }
  next();
};
