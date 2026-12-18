import { fail, findClientPriceKey, latency, ok, owned, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { characterImages, checkHandle, deleteCharacter, patchCharacterBody, refreshCharacter, trainingInfo } from '@/lib/server/characters';

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/characters/:id → { character, images: CharacterImage[], training: TrainingInfo | null } — 404 if not owner. */
export const GET = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  const ch = getDb().characters.get(id);
  if (!owned(ch, user)) return fail(404, 'not_found');
  await refreshCharacter(ch);
  return ok({ character: ch, images: characterImages(ch), training: trainingInfo(ch) });
});

/** PATCH /api/characters/:id { name?, handle?, description? } → { character } */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  await latency(100, 260);
  const { id } = await params;
  const ch = getDb().characters.get(id);
  if (!owned(ch, user)) return fail(404, 'not_found');
  const raw = await readJson(req);
  if (findClientPriceKey(raw)) return fail(400, 'client_cost_forbidden');
  const parsed = patchCharacterBody.safeParse(raw);
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const b = parsed.data;
  if (b.handle !== undefined && b.handle.replace(/^@/, '') !== ch.handle) {
    const hc = checkHandle(user.id, b.handle, ch.id);
    if (!hc.available) return fail(hc.reason === 'taken' ? 409 : 400, `handle_${hc.reason}`, 'This handle is not available.');
    ch.handle = b.handle.replace(/^@/, '');
  }
  if (b.name !== undefined) ch.name = b.name;
  if (b.description !== undefined) ch.description = b.description;
  return ok({ character: ch });
});

/** DELETE /api/characters/:id → { ok: true } (a running training job is canceled and refunded). */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  await latency(100, 260);
  const { id } = await params;
  const ch = getDb().characters.get(id);
  if (!owned(ch, user)) return fail(404, 'not_found');
  await deleteCharacter(ch);
  return ok({ ok: true });
});
