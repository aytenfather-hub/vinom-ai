import 'server-only';
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { SESSION_COOKIE } from './session-constants';
import { getDb } from './db';
import type { User } from '@/lib/types';
import { isRealData } from '@/lib/env';
import { getRealSessionUser } from './auth/real';

/**
 * Sessions.
 * - Real data (staging/production): Supabase Auth cookies, validated with Supabase on every request.
 * - Demo data (preview/dev): an HMAC-signed cookie holding the user id (+ optional impersonator).
 * Both sit behind the same getSessionUser() contract.
 */
// Production without SESSION_SECRET: use a random per-process secret (sessions reset on restart) — never a known default.
// Shared via globalThis so API routes and page renders (separate bundles, same process) use the same secret.
const g = globalThis as unknown as { __vinomSessionSecret?: string };
const fallbackSecret = process.env.NODE_ENV === 'production'
  ? (g.__vinomSessionSecret ??= randomBytes(32).toString('hex'))
  : 'vinom-dev-secret-change-me';
const secret = () => process.env.SESSION_SECRET || fallbackSecret;
const sign = (v: string) => createHmac('sha256', secret()).update(v).digest('base64url');

export function encodeSession(userId: string, impersonator?: string) {
  const payload = Buffer.from(JSON.stringify({ u: userId, i: impersonator })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(raw?: string | null): { userId: string; impersonator?: string } | null {
  if (!raw) return null;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const { u, i } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof u === 'string' ? { userId: u, impersonator: typeof i === 'string' ? i : undefined } : null;
  } catch {
    return null;
  }
}

export async function getSession() {
  const jar = await cookies();
  return decodeSession(jar.get(SESSION_COOKIE)?.value);
}

/** Current user or null. Suspended/banned users are treated as signed out. */
export async function getSessionUser(): Promise<(User & { impersonator?: string }) | null> {
  if (isRealData()) return getRealSessionUser();
  const s = await getSession();
  if (!s) return null;
  const user = getDb().users.get(s.userId);
  if (!user || user.status !== 'active') return null;
  return { ...user, impersonator: s.impersonator };
}

export async function setSession(userId: string, impersonator?: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, encodeSession(userId, impersonator), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}
