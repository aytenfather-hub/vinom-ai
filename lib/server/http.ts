import 'server-only';
import { NextResponse } from 'next/server';
import { getSessionUser } from './session';
import { isRealData, NotConfiguredError } from '@/lib/env';
import type { User } from '@/lib/types';
import { FORBIDDEN_CLIENT_PRICE_KEYS } from '@/config/pricing';

export type ApiError = { error: { code: string; message: string } };

export const ok = <T,>(data: T, init?: ResponseInit) => NextResponse.json(data, init);
export const fail = (status: number, code: string, message = code) =>
  NextResponse.json({ error: { code, message } } satisfies ApiError, { status });

/** Fake network latency so loading states are visible in the demo (skipped in tests). */
export const latency = (min = 120, max = 380) =>
  process.env.VINOM_NO_LATENCY ? Promise.resolve() : new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));

type AuthedHandler<C> = (user: User & { impersonator?: string }, req: Request, ctx: C) => Promise<Response> | Response;

type RouteOpts = {
  /**
   * true once the route reads and writes Supabase. Until then, in real-data mode it answers
   * 503 `coming_soon` instead of touching the demo store with a real user's id.
   */
  real?: boolean;
};

export const comingSoon = () => fail(503, 'coming_soon', 'Coming soon');

/** Wrap a route handler: requires a signed-in user. */
export function withUser<C = unknown>(handler: AuthedHandler<C>, opts: RouteOpts = {}) {
  return async (req: Request, ctx: C) => {
    const user = await getSessionUser();
    if (!user) return fail(401, 'unauthorized', 'Sign in required');
    if (isRealData() && !opts.real) return comingSoon();
    try {
      return await handler(user, req, ctx);
    } catch (e) {
      if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'This feature is not set up yet');
      console.error('[api]', e);
      return fail(500, 'internal', 'Something went wrong');
    }
  };
}

/** Wrap a route handler: requires role=admin. Every admin mutation must also call audit(). */
export function withAdmin<C = unknown>(handler: AuthedHandler<C>, opts: RouteOpts = {}) {
  return withUser<C>((user, req, ctx) => {
    if (user.role !== 'admin') return fail(403, 'forbidden', 'Admins only');
    // Real accounts: the admin works only with two-factor on (a signed-in 2FA user is always aal2).
    if (isRealData() && !user.twoFactorEnabled) return fail(403, 'mfa_required', 'Turn on two-factor authentication to use the admin');
    if (isRealData() && !opts.real) return comingSoon();
    return handler(user, req, ctx);
  }, { ...opts, real: true }); // role + 2FA are checked first, then "coming soon" for routes not on the database yet
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

/** Returns the offending key if the client tried to send a price/cost/amount. */
export function findClientPriceKey(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const stack: unknown[] = [body];
  while (stack.length) {
    const cur = stack.pop();
    if (cur && typeof cur === 'object') {
      for (const [k, v] of Object.entries(cur)) {
        if (FORBIDDEN_CLIENT_PRICE_KEYS.includes(k.toLowerCase())) return k;
        if (v && typeof v === 'object') stack.push(v);
      }
    }
  }
  return null;
}

/** Ownership guard: 404 (not 403) so ids of other users are not disclosed. */
export function owned<T extends { userId: string }>(row: T | undefined, user: { id: string }): row is T {
  return !!row && row.userId === user.id;
}
