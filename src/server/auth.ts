import crypto from 'node:crypto';
import { db } from './db';
import { User, UserRole } from '../types';
import type { Request, Response, NextFunction } from 'express';

// Secure password hashing with scrypt
export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  try {
    const key = crypto.scryptSync(password, salt, 64);
    const expectedKey = Buffer.from(hash, 'hex');
    return crypto.timingSafeEqual(key, expectedKey);
  } catch {
    return false;
  }
}

// Secret key for tamper-proof session persistence across restarts and multi-container scaling
const SESSION_SECRET = process.env.SESSION_SECRET || 'mej_materials_secure_jwt_session_secret_2026';

// In-memory quick lookup cache
const tokenSessions = new Map<string, { userId: number; expiresAt: number }>();
const revokedTokens = new Set<string>();

export function createSessionToken(userId: number): string {
  // 14 days expiration
  const expiresAt = Date.now() + 14 * 24 * 60 * 60 * 1000;
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = `${userId}.${expiresAt}.${nonce}`;
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
  const token = Buffer.from(`${payload}.${signature}`).toString('base64url');
  tokenSessions.set(token, { userId, expiresAt });
  return token;
}

export function invalidateToken(token: string) {
  tokenSessions.delete(token);
  revokedTokens.add(token);
}

export function invalidateUserTokens(userId: number) {
  for (const [token, session] of tokenSessions.entries()) {
    if (session.userId === userId) {
      tokenSessions.delete(token);
      revokedTokens.add(token);
    }
  }
}

export function getUserByToken(token: string): User | null {
  if (!token || revokedTokens.has(token)) return null;

  let resolvedUserId: number | null = null;
  const cached = tokenSessions.get(token);

  if (cached) {
    if (Date.now() > cached.expiresAt) {
      tokenSessions.delete(token);
      return null;
    }
    resolvedUserId = cached.userId;
  } else {
    // Decode and cryptographically verify signed token across container restarts
    try {
      const decoded = Buffer.from(token, 'base64url').toString('utf8');
      const parts = decoded.split('.');
      if (parts.length === 4) {
        const [uIdStr, expStr, nonce, sig] = parts;
        const payload = `${uIdStr}.${expStr}.${nonce}`;
        const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
        const bufA = Buffer.from(sig);
        const bufB = Buffer.from(expectedSig);
        if (bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB)) {
          const exp = Number(expStr);
          if (Date.now() <= exp) {
            resolvedUserId = Number(uIdStr);
            tokenSessions.set(token, { userId: resolvedUserId, expiresAt: exp });
          }
        }
      }
    } catch {
      return null;
    }
  }

  if (!resolvedUserId) return null;

  const row = db.prepare(`
    SELECT u.id, u.email, u.username, u.full_name, u.role, u.team_id, u.assigned_locations, u.is_active, u.created_at,
           t.name as team_name
    FROM users u
    LEFT JOIN teams t ON u.team_id = t.id
    WHERE u.id = ? AND u.is_active = 1
  `).get(resolvedUserId) as any;

  if (!row) return null;

  return {
    id: row.id,
    email: row.email,
    username: row.username,
    full_name: row.full_name,
    role: row.role as UserRole,
    team_id: row.team_id,
    team_name: row.team_name,
    assigned_locations: row.assigned_locations,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  };
}

export interface AuthenticatedRequest extends Request {
  user?: User;
}

export function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Authentication token required' });
  }

  const token = authHeader.substring(7).trim();
  const user = getUserByToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }

  req.user = user;
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: `Forbidden: Requires one of [${allowedRoles.join(', ')}]` });
    }

    next();
  };
}
