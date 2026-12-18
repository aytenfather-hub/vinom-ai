import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { audit } from '@/lib/server/admin';
import { couponBody } from '../schema';

type Ctx = { params: Promise<{ id: string }> };
const patchBody = couponBody.partial();

/** PATCH /api/admin/coupons/:id */
export const PATCH = withAdmin<Ctx>(async (admin, req, { params }) => {
  await latency();
  const { id } = await params;
  const db = getDb();
  const c = db.coupons.get(id);
  if (!c) return fail(404, 'not_found');
  const raw = await readJson<Record<string, unknown>>(req);
  // partial(): defaults would fill missing keys, so only take keys the client actually sent
  const parsed = patchBody.safeParse(raw);
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const d = Object.fromEntries(Object.entries(parsed.data).filter(([k]) => k in raw)) as typeof parsed.data;
  if (d.code && d.code !== c.code && [...db.coupons.values()].some((o) => o.code === d.code)) return fail(409, 'code_taken', 'This code already exists');
  const changes: string[] = [];
  if (d.code !== undefined && d.code !== c.code) { changes.push(`code ${c.code} → ${d.code}`); c.code = d.code; }
  if (d.percentOff !== undefined && d.percentOff !== c.percentOff) { changes.push(`${c.percentOff}% → ${d.percentOff}%`); c.percentOff = d.percentOff; }
  if (d.appliesTo !== undefined) { c.appliesTo = d.appliesTo; changes.push(`appliesTo ${Array.isArray(d.appliesTo) ? d.appliesTo.join('/') : d.appliesTo}`); }
  if ('expiresAt' in d) { c.expiresAt = d.expiresAt ?? undefined; changes.push(`expires ${d.expiresAt ? d.expiresAt.slice(0, 10) : 'never'}`); }
  if ('maxRedemptions' in d) { c.maxRedemptions = d.maxRedemptions ?? undefined; changes.push(`max ${d.maxRedemptions ?? '∞'}`); }
  if (d.active !== undefined && d.active !== c.active) { c.active = d.active; changes.push(d.active ? 'activated' : 'deactivated'); if (!d.active) c.banner = false; }
  if (d.banner !== undefined && d.banner !== !!c.banner) {
    if (d.banner && !c.active) return fail(400, 'inactive_banner', 'Activate the coupon first');
    if (d.banner) for (const o of db.coupons.values()) o.banner = false;
    c.banner = d.banner;
    changes.push(d.banner ? 'banner on' : 'banner off');
  }
  if (changes.length) audit(admin, 'coupon.update', c.code, changes.join(' · '));
  return ok({ coupon: c });
});

/** DELETE /api/admin/coupons/:id */
export const DELETE = withAdmin<Ctx>(async (admin, _req, { params }) => {
  const { id } = await params;
  const db = getDb();
  const c = db.coupons.get(id);
  if (!c) return fail(404, 'not_found');
  db.coupons.delete(id);
  audit(admin, 'coupon.delete', c.code);
  return ok({ ok: true });
});
