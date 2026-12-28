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

const ADMIN_TOKEN_PREFIX = 'adm1.';
const revokedSignedHashes = new Set<string>();

function getAdminTokenSigningKey(): Buffer | null {
  const raw = process.env.SESSION_SECRET?.trim() || process.env.ADMIN_PASSWORD?.trim();
  if (!raw) return null;
  return crypto.createHash('sha256').update(`og-studio-admin-session:${raw}`).digest();
}

function signAdminPayload(payloadB64: string, key: Buffer): string {
  return crypto.createHmac('sha256', key).update(payloadB64).digest('base64url');
}

function createSignedAdminToken(subjectId: string, subjectName: string, expiresAtMs: number): string | null {
  const key = getAdminTokenSigningKey();
  if (!key) return null;
  const payload = {
    t: 'admin' as const,
    id: subjectId,
    u: subjectName,
    exp: expiresAtMs,
    jti: crypto.randomBytes(8).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signAdminPayload(payloadB64, key);
  return `${ADMIN_TOKEN_PREFIX}${payloadB64}.${sig}`;
}

function verifySignedAdminToken(rawToken: string): AuthenticatedSession | null {
  if (!rawToken.startsWith(ADMIN_TOKEN_PREFIX)) return null;
  const key = getAdminTokenSigningKey();
  if (!key) return null;

  const body = rawToken.slice(ADMIN_TOKEN_PREFIX.length);
  const dot = body.indexOf('.');
  if (dot <= 0) return null;

  const payloadB64 = body.slice(0, dot);
  const providedSig = body.slice(dot + 1);
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = signAdminPayload(payloadB64, key);
  if (!safeEqualStrings(providedSig, expectedSig)) return null;

  const tokenHash = hashToken(rawToken);
  if (revokedSignedHashes.has(tokenHash)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      t?: unknown;
      id?: unknown;
      u?: unknown;
      exp?: unknown;
    };
    if (
      parsed.t !== 'admin' ||
      typeof parsed.id !== 'string' ||
      typeof parsed.u !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return {
      tokenHash,
      subjectType: 'admin',
      subjectId: parsed.id,
      subjectName: parsed.u,
    };
  } catch {
    return null;
  }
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

export function hasOwnerUserAccount(): boolean {
  const row = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get() as { count: number };
  return row.count > 0;
}

export function isAdminSetupRequired(): boolean {
  return !isEnvAdminConfigured() && !hasClaimedAdminAccount() && !hasOwnerUserAccount();
}

export function verifyAdminCredentials(
  username: string,
  password: string
): { ok: true; adminId: string; username: string } | { ok: false } {
  const normalizedUser = username.trim();
  const normalizedPass = password.trim();

  // Check configured env credentials first
  if (isEnvAdminConfigured()) {
    const expectedUser = getEnvAdminUsername();
    const expectedPass = process.env.ADMIN_PASSWORD!.trim();
    if (
      safeEqualStrings(normalizedUser.toLowerCase(), expectedUser.toLowerCase()) &&
      (safeEqualStrings(password, expectedPass) || safeEqualStrings(normalizedPass, expectedPass))
    ) {
      return { ok: true, adminId: 'env-admin', username: expectedUser };
    }
  }

  const row = db
    .prepare('SELECT id, username, password_hash FROM admin_accounts WHERE LOWER(username) = LOWER(?) LIMIT 1')
    .get(normalizedUser) as { id: string; username: string; password_hash: string } | undefined;

  if (row && verifyPassword(password, row.password_hash)) {
    return { ok: true, adminId: row.id, username: row.username };
  }

  // Also allow registered owner account (users.role = 'admin') to sign in directly at /admin
  const ownerRow = db
    .prepare(
      "SELECT id, username, password_hash FROM users WHERE role = 'admin' AND (LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)) LIMIT 1"
    )
    .get(normalizedUser, normalizedUser) as { id: string; username: string; password_hash: string } | undefined;

  if (ownerRow && verifyPassword(password, ownerRow.password_hash)) {
    return { ok: true, adminId: ownerRow.id, username: ownerRow.username };
  }

  return { ok: false };
}

export function createSession(subjectType: 'admin' | 'user', subjectId: string, subjectName: string): string {
  const now = new Date();
  const expiresAtMs = now.getTime() + SESSION_TTL_MS;

  if (subjectType === 'admin') {
    const signedToken = createSignedAdminToken(subjectId, subjectName, expiresAtMs);
    if (signedToken) {
      return signedToken;
    }
  }

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(expiresAtMs).toISOString();

  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());
  db.prepare(
    'INSERT INTO sessions (token_hash, subject_type, subject_id, subject_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(tokenHash, subjectType, subjectId, subjectName, expiresAt, now.toISOString());

  return rawToken;
}

export function revokeSession(rawToken: string | null): void {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  if (rawToken.startsWith(ADMIN_TOKEN_PREFIX)) {
    revokedSignedHashes.add(tokenHash);
    if (revokedSignedHashes.size > 500) {
      revokedSignedHashes.clear();
    }
  }
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function getValidSession(rawToken: string | null, expectedType?: 'admin' | 'user'): AuthenticatedSession | null {
  if (!rawToken) return null;

  if (rawToken.startsWith(ADMIN_TOKEN_PREFIX)) {
    if (expectedType && expectedType !== 'admin') return null;
    return verifySignedAdminToken(rawToken);
  }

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
  return getValidSession(extractBearerToken(req));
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
