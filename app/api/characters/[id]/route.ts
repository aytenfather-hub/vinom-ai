import { fail, findClientPriceKey, latency, ok, owned, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { characterImages, checkHandle, deleteCharacter, patchCharacterBody, refreshCharacter, trainingInfo } from '@/lib/server/characters';
import { isRealData } from '@/lib/env';
import { deleteRealCharacter, getRealCharacter, patchRealCharacter } from '@/lib/server/gen/characters-real';
import { charactersOn } from '@/lib/server/gen/characters-gate';
import { rateLimit } from '@/lib/server/rate-limit';

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/characters/:id → { character, images: CharacterImage[], training: TrainingInfo | null } — 404 if not owner. */
export const GET = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    if (!(await charactersOn(user))) return fail(404, 'not_found');
    const r = await getRealCharacter(user.id, id);
    return r.ok ? ok(r.data) : fail(r.status, r.code, r.message);
  }
  const ch = getDb().characters.get(id);
  if (!owned(ch, user)) return fail(404, 'not_found');
  await refreshCharacter(ch);
  return ok({ character: ch, images: characterImages(ch), training: trainingInfo(ch) });
}, { real: true });

/** PATCH /api/characters/:id { name?, handle?, description? } → { character } */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  const { id } = await params;
  const raw = await readJson(req);
  if (findClientPriceKey(raw)) return fail(400, 'client_cost_forbidden');
  const parsed = patchCharacterBody.safeParse(raw);
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const b = parsed.data;
  if (isRealData()) {
    if (!(await charactersOn(user))) return fail(404, 'not_found');
    if (!(await rateLimit('characters:user', user.id))) return fail(429, 'rate_limited', 'Too many requests. Wait a moment.');
    const r = await patchRealCharacter(user.id, id, b);
    return r.ok ? ok(r.data) : fail(r.status, r.code, r.message);
  }
  await latency(100, 260);
  const ch = getDb().characters.get(id);
  if (!owned(ch, user)) return fail(404, 'not_found');
  if (b.handle !== undefined && b.handle.replace(/^@/, '') !== ch.handle) {
    const hc = checkHandle(user.id, b.handle, ch.id);
    if (!hc.available) return fail(hc.reason === 'taken' ? 409 : 400, `handle_${hc.reason}`, 'This handle is not available.');
    ch.handle = b.handle.replace(/^@/, '');
  }
  if (b.name !== undefined) ch.name = b.name;
  if (b.description !== undefined) ch.description = b.description;
  return ok({ character: ch });
}, { real: true });

/** DELETE /api/characters/:id → { ok: true } (real: the photos stay in the library; demo: a running training job is refunded). */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    if (!(await charactersOn(user))) return fail(404, 'not_found');
    const r = await deleteRealCharacter(user.id, id);
    return r.ok ? ok(r.data) : fail(r.status, r.code, r.message);
  }
  await latency(100, 260);
  const ch = getDb().characters.get(id);
  if (!owned(ch, user)) return fail(404, 'not_found');
  await deleteCharacter(ch);
  return ok({ ok: true });
}, { real: true });
