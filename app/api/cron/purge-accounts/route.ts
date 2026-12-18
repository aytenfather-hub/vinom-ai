import { timingSafeEqual } from 'node:crypto';
import { fail, ok } from '@/lib/server/http';
import { isRealData, NotConfiguredError } from '@/lib/env';
import { purgeDueAccounts } from '@/lib/server/auth/purge';

const sameSecret = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * POST with `Authorization: Bearer <CRON_SECRET>` — erases accounts whose 30-day deletion grace
 * period is over. Meant for a daily scheduled job; safe to call more often (idempotent).
 */
export async function POST(req: Request) {
  if (!isRealData()) return fail(404, 'not_found');
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail(503, 'not_configured', 'CRON_SECRET is not set');
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.startsWith('Bearer ') || !sameSecret(auth.slice(7), secret)) return fail(401, 'unauthorized', 'Bad cron secret');
  try {
    return ok(await purgeDueAccounts());
  } catch (e) {
    if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'Supabase is not set up');
    console.error('[cron/purge-accounts]', e instanceof Error ? e.message : e);
    return fail(500, 'internal', 'Purge failed');
  }
}
