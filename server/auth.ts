import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const RATE_WINDOW_MS = 1000 * 60 * 15; // 15 minutes
const RATE_MAX_ATTEMPTS = 12;

interface RateEntry {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateEntry>();

export interface AuthenticatedSession {
  subjectType: 'admin' | 'user';
  subjectId: string;
  subjectName: string;
  tokenHash: string;
}

export interface AuthedRequest extends Request {
  session?: AuthenticatedSession;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length);
    return expectedBuf.length === derivedBuf.length && crypto.timingSafeEqual(expectedBuf, derivedBuf);
  } catch {
    return false;
  }
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  const maxLen = Math.max(bufA.length, bufB.length);
  const paddedA = Buffer.alloc(maxLen);
  const paddedB = Buffer.alloc(maxLen);
  bufA.copy(paddedA);
  bufB.copy(paddedB);
  return bufA.length === bufB.length && crypto.timingSafeEqual(paddedA, paddedB);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
}

export function getEnvAdminUsername(): string {
  const raw = process.env.ADMIN_USERNAME?.trim();
  return raw && raw.length > 0 ? raw : 'admin';
}

export function hasClaimedAdminAccount(): boolean {
  const row = db.prepare('SELECT COUNT(*) as count FROM admin_accounts').get() as { count: number };
  return row.count > 0;
}

export function isAdminSetupRequired(): boolean {
  return !isEnvAdminConfigured() && !hasClaimedAdminAccount();
}

export function verifyAdminCredentials(
  username: string,
  password: string
): { ok: true; adminId: string; username: string } | { ok: false } {
  const normalizedUser = username.trim();

  // Configured env credentials always take precedence over any claimed fallback hash
  if (isEnvAdminConfigured()) {
    const expectedUser = getEnvAdminUsername();
    const expectedPass = process.env.ADMIN_PASSWORD!.trim();
    if (safeEqualStrings(normalizedUser.toLowerCase(), expectedUser.toLowerCase()) && safeEqualStrings(password, expectedPass)) {
      return { ok: true, adminId: 'env-admin', username: expectedUser };
    }
    return { ok: false };
  }

  const row = db
    .prepare('SELECT id, username, password_hash FROM admin_accounts WHERE LOWER(username) = LOWER(?) LIMIT 1')
    .get(normalizedUser) as { id: string; username: string; password_hash: string } | undefined;

  if (!row) return { ok: false };
  if (!verifyPassword(password, row.password_hash)) return { ok: false };
  return { ok: true, adminId: row.id, username: row.username };
}

export function createSession(subjectType: 'admin' | 'user', subjectId: string, subjectName: string): string {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());
  db.prepare(
    'INSERT INTO sessions (token_hash, subject_type, subject_id, subject_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(tokenHash, subjectType, subjectId, subjectName, expiresAt, now.toISOString());

  return rawToken;
}

export function revokeSession(rawToken: string | null): void {
  if (!rawToken) return;
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function getValidSession(rawToken: string | null, expectedType?: 'admin' | 'user'): AuthenticatedSession | null {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare('SELECT token_hash, subject_type, subject_id, subject_name, expires_at FROM sessions WHERE token_hash = ? LIMIT 1')
    .get(tokenHash) as
    | { token_hash: string; subject_type: 'admin' | 'user'; subject_id: string; subject_name: string; expires_at: string }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  if (expectedType && row.subject_type !== expectedType) return null;

  return {
    tokenHash: row.token_hash,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    subjectName: row.subject_name,
  };
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = getValidSession(token, 'admin');
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  req.session = session;
  next();
}

export function getOptionalAdminSession(req: Request): AuthenticatedSession | null {
  return getValidSession(extractBearerToken(req), 'admin');
}

export function getOptionalUserSession(req: Request): AuthenticatedSession | null {
  return getValidSession(extractBearerToken(req), 'user');
}

export function checkAuthRateLimit(req: Request, scope: string): { allowed: boolean; retryAfterSec?: number } {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const entry = rateBuckets.get(key);

  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { allowed: true };
  }

  if (entry.count >= RATE_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }

  entry.count += 1;
  return { allowed: true };
}
