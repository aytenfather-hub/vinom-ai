import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { audit } from '@/lib/server/admin';
import { isRealData } from '@/lib/env';
import { createFlag, listFlags } from '@/lib/server/admin-users';

/** GET /api/admin/flags */
export const GET = withAdmin(async () => {
  if (isRealData()) return ok({ items: await listFlags() });
  await latency();
  return ok({ items: [...getDb().flags.values()].sort((a, b) => a.key.localeCompare(b.key)) });
}, { real: true });

const body = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9_.]{2,40}$/, 'Key: 2–40 lowercase letters, digits, _ or .'),
  description: z.string().trim().max(200).default(''),
  enabled: z.boolean().default(false),
  rolloutPercent: z.number().int().min(0).max(100).default(0),
});

/** POST /api/admin/flags — create a flag. */
export const POST = withAdmin(async (admin, req) => {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  if (isRealData()) {
    const item = await createFlag(admin, parsed.data);
    return item ? ok({ item }) : fail(409, 'key_taken', 'This key already exists');
  }
  await latency();
  const db = getDb();
  if (db.flags.has(parsed.data.key)) return fail(409, 'key_taken', 'This key already exists');
  const flag = { ...parsed.data, updatedAt: nowIso() };
  db.flags.set(flag.key, flag);
  audit(admin, 'flag.create', flag.key, `${flag.enabled ? 'on' : 'off'} · ${flag.rolloutPercent}%`);
  return ok({ item: flag });
}, { real: true });
