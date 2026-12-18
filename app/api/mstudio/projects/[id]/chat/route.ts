import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { newId, nowIso } from '@/lib/server/db';
import { directorReply, ensureMarketing, locOf, toMProject, loadMarketing } from '@/lib/server/mstudio';

type Ctx = { params: Promise<{ id: string }> };

/** POST { message, locale } — the scripted director edits the scene list and replies. */
export const POST = withUser<Ctx>(async (user, req, { params }) => {
  const p = await loadMarketing(user, params);
  if (!p) return fail(404, 'not_found');
  const body = await readJson<{ message?: unknown; locale?: unknown }>(req);
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
  if (!message) return fail(400, 'invalid_body', 'Message required');
  await latency(500, 1100);
  const locale = locOf(body.locale);
  const d = ensureMarketing(p, locale);
  d.chat.push({ id: newId('msg'), role: 'user', text: message, at: nowIso() });
  const reply = directorReply(d, message, locale);
  d.chat.push(reply);
  d.chat = d.chat.slice(-60);
  p.updatedAt = nowIso();
  return ok({ project: toMProject(p, locale), reply });
});
