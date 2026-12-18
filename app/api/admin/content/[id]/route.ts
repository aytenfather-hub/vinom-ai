import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { audit, extra } from '@/lib/server/admin';

type Ctx = { params: Promise<{ id: string }> };

const href = z.string().trim().max(200).regex(/^\/[^\s]*$|^https:\/\/[^\s]+$/, 'Link must start with / or https://');
const postBody = z.object({ title: z.string().trim().min(2).max(140).optional(), summary: z.string().trim().max(300).optional(), published: z.boolean().optional(), locale: z.enum(['en', 'ar']).optional() });
const bannerBody = z.object({ title: z.string().trim().min(2).max(120).optional(), href: href.optional(), active: z.boolean().optional() });
const annBody = z.object({ text: z.string().trim().min(2).max(200).optional(), active: z.boolean().optional() });

const changed = (o: Record<string, unknown>) => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${k} → ${String(v)}`).join(' · ');

/** PATCH /api/admin/content/:id — post_* (blog/changelog override), bn_* (banner), an_* (announcement). */
export const PATCH = withAdmin<Ctx>(async (admin, req, { params }) => {
  await latency();
  const { id } = await params;
  const db = getDb();
  const raw = await readJson(req);
  if (id.startsWith('post_')) {
    const post = extra().posts.find((p) => p.id === id);
    if (!post) return fail(404, 'not_found');
    const p = postBody.safeParse(raw);
    if (!p.success) return fail(400, 'invalid_body', p.error.issues[0]?.message);
    const { locale, ...fields } = p.data;
    if (locale === 'ar') {
      if (fields.title !== undefined) post.titleAr = fields.title;
      if (fields.summary !== undefined) post.summaryAr = fields.summary;
      if (fields.published !== undefined) post.published = fields.published;
    } else Object.assign(post, Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)));
    audit(admin, `content.${post.kind}.update`, id, changed(p.data));
    return ok({ item: post });
  }
  if (id.startsWith('bn_')) {
    const b = db.content.banners.find((x) => x.id === id);
    if (!b) return fail(404, 'not_found');
    const p = bannerBody.safeParse(raw);
    if (!p.success) return fail(400, 'invalid_body', p.error.issues[0]?.message);
    Object.assign(b, Object.fromEntries(Object.entries(p.data).filter(([, v]) => v !== undefined)));
    audit(admin, 'content.banner.update', id, changed(p.data));
    return ok({ item: b });
  }
  const a = db.content.announcements.find((x) => x.id === id);
  if (!a) return fail(404, 'not_found');
  const p = annBody.safeParse(raw);
  if (!p.success) return fail(400, 'invalid_body', p.error.issues[0]?.message);
  Object.assign(a, Object.fromEntries(Object.entries(p.data).filter(([, v]) => v !== undefined)));
  audit(admin, 'content.announcement.update', id, changed(p.data));
  return ok({ item: a });
});

/** DELETE /api/admin/content/:id — banners and announcements only (posts are unpublished instead). */
export const DELETE = withAdmin<Ctx>(async (admin, _req, { params }) => {
  const { id } = await params;
  const db = getDb();
  if (id.startsWith('bn_')) {
    const i = db.content.banners.findIndex((x) => x.id === id);
    if (i < 0) return fail(404, 'not_found');
    const [b] = db.content.banners.splice(i, 1);
    audit(admin, 'content.banner.delete', id, b.title);
    return ok({ ok: true });
  }
  if (id.startsWith('an_')) {
    const i = db.content.announcements.findIndex((x) => x.id === id);
    if (i < 0) return fail(404, 'not_found');
    const [a] = db.content.announcements.splice(i, 1);
    audit(admin, 'content.announcement.delete', id, a.text);
    return ok({ ok: true });
  }
  return fail(400, 'not_deletable');
});
