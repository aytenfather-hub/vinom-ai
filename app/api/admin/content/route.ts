import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb, newId } from '@/lib/server/db';
import { audit, extra } from '@/lib/server/admin';

/** GET /api/admin/content — blog + changelog entries (with admin overrides), Explore banners, in-app announcements. */
export const GET = withAdmin(async () => {
  await latency();
  const db = getDb();
  return ok({ posts: extra().posts, banners: db.content.banners, announcements: db.content.announcements });
});

const href = z.string().trim().max(200).regex(/^\/[^\s]*$|^https:\/\/[^\s]+$/, 'Link must start with / or https://');
const body = z.discriminatedUnion('type', [
  z.object({ type: z.literal('banner'), title: z.string().trim().min(2).max(120), href, active: z.boolean().default(true) }),
  z.object({ type: z.literal('announcement'), text: z.string().trim().min(2).max(200), active: z.boolean().default(true) }),
]);

/** POST /api/admin/content { type: 'banner' | 'announcement', ... } */
export const POST = withAdmin(async (admin, req) => {
  await latency();
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const db = getDb();
  const d = parsed.data;
  if (d.type === 'banner') {
    const id = newId('bn');
    const item = { id, title: d.title, href: d.href, seed: id, active: d.active };
    db.content.banners.push(item);
    audit(admin, 'content.banner.create', id, d.title);
    return ok({ item });
  }
  const item = { id: newId('an'), text: d.text, active: d.active };
  db.content.announcements.push(item);
  audit(admin, 'content.announcement.create', item.id, d.text);
  return ok({ item });
});
