import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb, newId } from '@/lib/server/db';
import { audit } from '@/lib/server/admin';
import type { Coupon } from '@/lib/types';
import { couponBody } from './schema';

/** POST /api/admin/coupons — create a coupon. `banner: true` makes it the header "% OFF" offer (only one at a time). */
export const POST = withAdmin(async (admin, req) => {
  await latency();
  const parsed = couponBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const db = getDb();
  const d = parsed.data;
  if ([...db.coupons.values()].some((c) => c.code === d.code)) return fail(409, 'code_taken', 'This code already exists');
  const c: Coupon = {
    id: newId('cpn'), code: d.code, percentOff: d.percentOff, appliesTo: d.appliesTo, expiresAt: d.expiresAt ?? undefined,
    maxRedemptions: d.maxRedemptions ?? undefined, redemptions: 0, active: d.active, banner: d.banner && d.active,
  };
  if (c.banner) for (const o of db.coupons.values()) o.banner = false;
  db.coupons.set(c.id, c);
  audit(admin, 'coupon.create', c.code, `${c.percentOff}%${c.banner ? ' · banner' : ''}`);
  return ok({ coupon: c });
});
