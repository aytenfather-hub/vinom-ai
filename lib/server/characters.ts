import 'server-only';
import { z } from 'zod';
import { getDb, newId, nowIso } from './db';
import { cancelGeneration, createGeneration, publicGeneration, refreshGeneration } from './jobs';
import type { Character, CharacterImage, Generation, User } from '@/lib/types';
import { characterLimit, nextCharacterPlan } from '@/config/plans';

/**
 * Characters (consistent likeness) — server logic.
 * Training is a normal generation with tool 'characters.train' so credits are reserved → captured on success
 * → refunded on failure by the jobs/credits engine. The character mirrors that generation's status.
 */

export const HANDLE_RE = /^[a-z0-9_]{2,24}$/;
const RESERVED = new Set(['me', 'all', 'admin', 'vinom', 'everyone', 'here']);

const imageUrl = z
  .string()
  .max(2_800_000)
  .refine((u) => /^data:image\/(png|jpe?g|webp);base64,/.test(u) || /^\/[\w\-./]+\.(png|jpe?g|webp)$/i.test(u) || /^https:\/\//.test(u), 'Unsupported image');

export const createCharacterBody = z.object({
  name: z.string().trim().min(2).max(40),
  handle: z.string().trim().toLowerCase(),
  description: z.string().trim().max(400).default(''),
  images: z.array(imageUrl).min(5).max(20),
  consent: z.literal(true),
});

export const patchCharacterBody = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  handle: z.string().trim().toLowerCase().optional(),
  description: z.string().trim().max(400).optional(),
});

export type HandleCheck = { available: boolean; reason?: 'invalid' | 'taken' | 'reserved' };

export function checkHandle(userId: string, raw: string, exceptId?: string): HandleCheck {
  const handle = raw.trim().toLowerCase().replace(/^@/, '');
  if (!HANDLE_RE.test(handle)) return { available: false, reason: 'invalid' };
  if (RESERVED.has(handle)) return { available: false, reason: 'reserved' };
  const taken = [...getDb().characters.values()].some((c) => c.userId === userId && c.id !== exceptId && c.handle.toLowerCase() === handle);
  return taken ? { available: false, reason: 'taken' } : { available: true };
}

/** Latest training generation for a character (stored with params.characterId). */
export function trainingGenerationOf(ch: Character): Generation | undefined {
  let latest: Generation | undefined;
  for (const g of getDb().generations.values()) {
    if (g.userId === ch.userId && g.tool === 'characters.train' && g.params.characterId === ch.id && (!latest || g.createdAt >= latest.createdAt)) latest = g;
  }
  return latest;
}

/** Pull the training job and mirror its state onto the character. Idempotent. */
export async function refreshCharacter(ch: Character): Promise<Character> {
  if (ch.status !== 'training') return ch;
  const gen = trainingGenerationOf(ch);
  if (!gen) {
    ch.status = 'failed';
    return ch;
  }
  await refreshGeneration(gen);
  if (gen.status === 'succeeded') {
    ch.status = 'ready';
    ch.trainingProgress = 100;
  } else if (gen.status === 'failed' || gen.status === 'canceled') {
    ch.status = 'failed';
    ch.trainingProgress = gen.progress;
  } else {
    ch.trainingProgress = gen.progress;
  }
  return ch;
}

/** Demo: saved characters against the plan's limit (the mock store's subscription). */
export function demoCharacterLimit(user: User) {
  const db = getDb();
  const planId = db.subscriptions.get(user.id)?.planId ?? 'free';
  const used = [...db.characters.values()].filter((c) => c.userId === user.id).length;
  return { used, limit: characterLimit(planId), planId };
}

export async function listCharacters(user: User) {
  const rows = [...getDb().characters.values()].filter((c) => c.userId === user.id);
  await Promise.all(rows.map(refreshCharacter));
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function characterImages(ch: Character): CharacterImage[] {
  return getDb().characterImages.filter((i) => i.characterId === ch.id);
}

export function trainingInfo(ch: Character) {
  const g = trainingGenerationOf(ch);
  if (!g) return null;
  const p = publicGeneration(g);
  return { id: p.id, status: p.status, progress: p.progress, cost: p.cost, refunded: Boolean(p.refunded), etaSec: p.etaSec ?? null, error: p.error ?? null, createdAt: p.createdAt, finishedAt: p.finishedAt ?? null };
}

type Fail = { ok: false; status: number; code: string; message: string; needed?: number; balance?: number; extra?: Record<string, unknown> };

/** Start (or restart) training for a character → creates a server-priced generation. */
export async function startTraining(user: User, ch: Character): Promise<{ ok: true; generation: Generation } | Fail> {
  const count = characterImages(ch).length;
  const res = await createGeneration(user, {
    tool: 'characters.train',
    prompt: `Train character @${ch.handle} — ${ch.name}`,
    params: { images: count, characterId: ch.id },
    inputs: characterImages(ch).slice(0, 20).map((i) => ({ kind: 'image' as const, url: i.url.startsWith('data:') ? `upload://${i.id}` : i.url, label: 'reference' })),
  });
  if (!res.ok) return res;
  ch.status = res.generation.status === 'failed' ? 'failed' : 'training';
  ch.trainingProgress = 0;
  return { ok: true, generation: res.generation };
}

export async function createCharacter(user: User, raw: unknown): Promise<{ ok: true; character: Character; generation: Generation } | Fail> {
  const consent = (raw as { consent?: unknown } | null)?.consent;
  if (consent !== true) return { ok: false, status: 400, code: 'consent_required', message: 'You must confirm you have the rights to this likeness.' };
  const parsed = createCharacterBody.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const code = issue?.path[0] === 'images' ? 'invalid_images' : 'invalid_body';
    return { ok: false, status: 400, code, message: issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid body' };
  }
  const body = parsed.data;
  const lim = demoCharacterLimit(user);
  if (lim.used >= lim.limit) {
    const next = nextCharacterPlan(lim.planId);
    return { ok: false, status: 403, code: 'character_limit', message: `You reached your plan's limit of saved characters.`, extra: { limit: lim.limit, used: lim.used, plan: lim.planId, nextPlan: next?.plan ?? null, nextLimit: next?.limit ?? null } };
  }
  const hc = checkHandle(user.id, body.handle);
  if (!hc.available) return { ok: false, status: hc.reason === 'taken' ? 409 : 400, code: `handle_${hc.reason}`, message: 'This handle is not available.' };

  const db = getDb();
  const id = newId('chr');
  const imgs: CharacterImage[] = body.images.map((url, i) => ({ id: `${id}_img${i}`, characterId: id, url }));
  const ch: Character = {
    id, userId: user.id, name: body.name, handle: body.handle.replace(/^@/, ''), description: body.description,
    status: 'draft', trainingProgress: 0, coverUrl: imgs[0].url, imageCount: imgs.length, consentAt: nowIso(), createdAt: nowIso(),
  };
  db.characters.set(id, ch);
  db.characterImages.push(...imgs);

  const started = await startTraining(user, ch);
  if (!started.ok) {
    // nothing was charged: roll the draft back so the user can retry cleanly
    db.characters.delete(id);
    db.characterImages = db.characterImages.filter((i) => i.characterId !== id);
    return started;
  }
  return { ok: true, character: ch, generation: started.generation };
}

export async function deleteCharacter(ch: Character) {
  const db = getDb();
  const gen = trainingGenerationOf(ch);
  if (gen && (gen.status === 'queued' || gen.status === 'running')) await cancelGeneration(gen); // refunds the hold
  db.characters.delete(ch.id);
  db.characterImages = db.characterImages.filter((i) => i.characterId !== ch.id);
}
