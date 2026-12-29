import crypto from 'node:crypto';
import type { UserRole } from '../src/shared/types.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  return fromEnv && fromEnv.length >= 16 ? fromEnv : EPHEMERAL_SECRET;
}

export function isValidSixDigitCode(code: string): boolean {
  return /^\d{6}$/.test(code);
}

export function generateRandomSixDigitCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

// Unambiguous uppercase alphanumeric alphabet (excludes 0/O and 1/I)
const CONNECTION_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeConnectionCode(raw: string): string {
  return raw.replace(/\s|-/g, '').trim().toUpperCase();
}

export function isValidConnectionCode(code: string): boolean {
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code);
}

export function generateRandomConnectionCode(): string {
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += CONNECTION_CODE_ALPHABET[crypto.randomInt(0, CONNECTION_CODE_ALPHABET.length)];
  }
  return out;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(keyHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export function hashAccessCode(code: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(code, salt, 64, (err, derived) => {
      if (err) return reject(err);
      resolve(`${salt}:${derived.toString('hex')}`);
    });
  });
}

export function verifyAccessCode(code: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!code || !storedHash || !storedHash.includes(':')) {
      resolve(false);
      return;
    }
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) {
      resolve(false);
      return;
    }
    crypto.scrypt(code, salt, 64, (err, derived) => {
      if (err) {
        resolve(false);
        return;
      }
      try {
        const stored = Buffer.from(keyHex, 'hex');
        if (derived.length !== stored.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(derived, stored));
      } catch {
        resolve(false);
      }
    });
  });
}

export function verifyEnvPasscode(input: string, envValue: string): boolean {
  if (!input || !envValue) return false;
  const a = Buffer.from(crypto.createHash('sha256').update(input).digest());
  const b = Buffer.from(crypto.createHash('sha256').update(envValue).digest());
  return crypto.timingSafeEqual(a, b);
}

// ==================== LOGIN RATE LIMITER & LOCKOUT ====================

interface RateEntry {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes
const loginAttempts = new Map<string, RateEntry>();

export function checkLoginRateLimit(clientKey: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry) return { allowed: true, retryAfterSeconds: 0 };

  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
    };
  }
  if (now - entry.windowStart > WINDOW_MS) {
    loginAttempts.delete(clientKey);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginFailure(clientKey: string): {
  locked: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  let entry = loginAttempts.get(clientKey);
  if (!entry || now - entry.windowStart > WINDOW_MS || (entry.lockedUntil > 0 && entry.lockedUntil <= now)) {
    entry = { failures: 0, windowStart: now, lockedUntil: 0 };
  }
  entry.failures += 1;
  if (entry.failures >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_MS;
    loginAttempts.set(clientKey, entry);
    return {
      locked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.ceil(LOCKOUT_MS / 1000),
    };
  }
  loginAttempts.set(clientKey, entry);
  return {
    locked: false,
    remainingAttempts: MAX_FAILED_ATTEMPTS - entry.failures,
    retryAfterSeconds: 0,
  };
}

export function recordLoginSuccess(clientKey: string): void {
  loginAttempts.delete(clientKey);
}

// ==================== TOKENS ====================

export interface TokenPayload {
  sub: string;
  role: UserRole;
  iat: number;
  exp: number;
  tv: string; // token version for revocation on code reset / suspension / role change
}

export function signToken(userId: string, role: UserRole, tokenVersionSeed: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    sub: userId,
    role,
    iat: now,
    exp: now + 60 * 60 * 12, // 12 hours
    tv: crypto.createHash('sha256').update(tokenVersionSeed).digest('hex').slice(0, 16),
  };
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');
  return `${headerB64}.${payloadB64}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.sub || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function verifyTokenVersion(payload: TokenPayload, currentSeed: string): boolean {
  const expected = crypto.createHash('sha256').update(currentSeed).digest('hex').slice(0, 16);
  const a = Buffer.from(payload.tv || '');
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}
