import crypto from 'crypto';
import type express from 'express';
import { userStore, maskPhoneNumber } from '../services/userStore';

export const ADMIN_SECRET = (process.env.ADMIN_SECRET || '').trim();
export const SESSION_JWT_SECRET =
  (process.env.SESSION_JWT_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
export const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days max session lifetime
const JWT_ISSUER = 'ostad-dana-api';
const JWT_AUDIENCE = 'ostad-dana-client';

// In-memory revocation stores (also clears old entries lazily)
const revokedTokenJtis = new Map<string, number>(); // jti -> expSec
const userRevokedBeforeMs = new Map<string, number>(); // phone -> unixMs

function pruneExpiredRevocations() {
  if (revokedTokenJtis.size < 200) return;
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedTokenJtis.entries()) {
    if (exp < nowSec) revokedTokenJtis.delete(jti);
  }
}

export const getTodayKey = () => new Date().toISOString().split('T')[0];

export function isValidAdminSecretHeader(rawHeader: string | string[] | undefined): boolean {
  if (!ADMIN_SECRET) return false;
  const raw = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader || '';
  const candidate = raw.startsWith('Bearer ') ? raw.slice(7).trim() : raw.trim();
  const a = Buffer.from(candidate);
  const b = Buffer.from(ADMIN_SECRET);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function signSessionToken(phone: string, ttlSeconds = SESSION_TTL_SECONDS): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      sub: phone,
      iss: JWT_ISSUER,
      aud: JWT_AUDIENCE,
      iat: nowSec,
      iatMs: nowMs,
      exp: nowSec + ttlSeconds,
      jti: crypto.randomUUID(),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${sig}`;
}

export function verifySessionToken(
  token: string
): { sub: string; iat: number; iatMs?: number; exp: number; jti?: string } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      !claims?.sub ||
      typeof claims.exp !== 'number' ||
      typeof claims.iat !== 'number' ||
      nowSec > claims.exp
    ) {
      return null;
    }
    if (claims.iss && claims.iss !== JWT_ISSUER) return null;
    if (claims.aud && claims.aud !== JWT_AUDIENCE) return null;
    if (claims.jti && revokedTokenJtis.has(claims.jti)) return null;
    const userCutoffMs = userRevokedBeforeMs.get(claims.sub);
    const issuedAtMs = typeof claims.iatMs === 'number' ? claims.iatMs : claims.iat * 1000;
    if (typeof userCutoffMs === 'number' && issuedAtMs <= userCutoffMs) return null;
    return claims;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): boolean {
  const claims = verifySessionToken(token);
  if (!claims?.jti) return false;
  pruneExpiredRevocations();
  revokedTokenJtis.set(claims.jti, claims.exp);
  return true;
}

export function revokeAllSessionsForUser(phone: string): void {
  if (!phone) return;
  userRevokedBeforeMs.set(phone.trim(), Date.now());
}

export function extractVerifiedUserFromRequest(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const claims = verifySessionToken(token);
  return claims?.sub || null;
}

export function requireStudentAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'لطفاً ابتدا با شماره موبایل وارد حساب کاربری شوید.' });
  }
  const claims = verifySessionToken(token);
  if (!claims) {
    return res.status(401).json({ error: 'نشست کاربری نامعتبر یا منقضی شده است. لطفاً مجدداً وارد شوید.' });
  }
  (req as any).authenticatedPhone = claims.sub;
  (req as any).sessionToken = token;
  next();
}

export function isAllowedCorsOrigin(origin: string): boolean {
  if (!origin) return false;
  if (origin === 'https://localhost' || origin === 'capacitor://localhost') return true;
  if (process.env.APP_URL && origin === process.env.APP_URL.replace(/\/+$/, '')) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
    if (parsed.hostname.endsWith('.run.app') || parsed.hostname.endsWith('.vercel.app')) return true;
  } catch {
    return false;
  }
  return false;
}

export async function getOrCreateStoredProfile(userId: string) {
  let stored = await userStore.getProfile(userId);
  if (!stored) {
    const nowIso = new Date().toISOString();
    stored = {
      userId,
      hashedPhone: maskPhoneNumber(userId),
      name: 'دانش‌آموز',
      avatar: 'fox',
      stars: 0,
      xp: 0,
      level: 1,
      streakDays: 1,
      solvedCount: 0,
      scannedImagesCount: 0,
      unlockedBadges: [],
      chapterMastery: {} as any,
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      serverVersion: 1,
    };
    await userStore.saveProfile(stored);
  }
  return stored;
}
