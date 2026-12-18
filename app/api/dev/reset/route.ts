import { fail, ok } from '@/lib/server/http';
import { resetDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';

/** Reset demo data (dev / demo mode only). */
export async function POST() {
  if (isRealData() || process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_DEMO_MODE !== 'true') return fail(404, 'not_found');
  resetDb();
  return ok({ ok: true });
}
