import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { fail } from '@/lib/server/http';
import { isRealData } from '@/lib/env';

const sameSecret = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Guard for /api/cron/*: `Authorization: Bearer <CRON_SECRET>`. Returns an error response, or null when allowed. */
export function cronGuard(req: Request) {
  if (!isRealData()) return fail(404, 'not_found');
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail(503, 'not_configured', 'CRON_SECRET is not set');
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.startsWith('Bearer ') || !sameSecret(auth.slice(7), secret)) return fail(401, 'unauthorized', 'Bad cron secret');
  return null;
}
