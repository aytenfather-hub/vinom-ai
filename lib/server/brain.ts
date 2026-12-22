import 'server-only';
import { z } from 'zod';
import { createServiceClient } from '@/lib/supabase/admin';
import { fontIds, getFont } from '@/lib/fonts/catalog';
import { getModel } from '@/lib/catalog/models';
import type { Json } from '@/lib/supabase/types';
import { GEN_BUCKET, UPLOAD_BUCKET } from '@/lib/server/gen/storage';
import { signObject } from '@/lib/server/storage';

/**
 * «المخ الواحد» — what VINOM remembers for one user (flags brain.*, all off by default):
 *  - brand kit (name, logo, colours, fonts, tone) that the prompt enhancer can use;
 *  - learned preferences, read from the user's own generations (nothing stored), and a "clear" that forgets them;
 *  - the next step after a result (rules, no AI cost).
 * Every read and write is scoped to the signed-in user on the server (service client + explicit user_id filter).
 */

export const BrandKitInput = z.object({
  name: z.string().trim().max(60).default(''),
  logoAssetId: z.string().uuid().nullable().default(null),
  colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(6).default([]),
  headingFont: z.string().refine((v) => fontIds.includes(v)).nullable().default(null),
  bodyFont: z.string().refine((v) => fontIds.includes(v)).nullable().default(null),
  tone: z.string().trim().max(300).default(''),
  useInPrompts: z.boolean().default(true),
});
export type BrandKit = z.infer<typeof BrandKitInput>;

const EMPTY: BrandKit = { name: '', logoAssetId: null, colors: [], headingFont: null, bodyFont: null, tone: '', useInPrompts: true };

export async function getBrandKit(userId: string): Promise<BrandKit> {
  const { data } = await createServiceClient().from('brand_kits').select('*').eq('user_id', userId).maybeSingle();
  if (!data) return EMPTY;
  return { name: data.name, logoAssetId: data.logo_asset_id, colors: data.colors, headingFont: data.heading_font, bodyFont: data.body_font, tone: data.tone, useInPrompts: data.use_in_prompts };
}

/** Saves the kit. A logo must be the user's own, not-trashed image. Returns 'bad_logo' otherwise. */
export async function saveBrandKit(userId: string, kit: BrandKit): Promise<'ok' | 'bad_logo'> {
  const sb = createServiceClient();
  if (kit.logoAssetId) {
    const { data: a } = await sb.from('assets').select('id, user_id, kind, trashed_at').eq('id', kit.logoAssetId).maybeSingle();
    if (!a || a.user_id !== userId || a.kind !== 'image' || a.trashed_at) return 'bad_logo';
  }
  const { error } = await sb.from('brand_kits').upsert({
    user_id: userId, name: kit.name, logo_asset_id: kit.logoAssetId, colors: kit.colors.map((c) => c.toLowerCase()),
    heading_font: kit.headingFont, body_font: kit.bodyFont, tone: kit.tone, use_in_prompts: kit.useInPrompts, updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  return 'ok';
}

/** One line the prompt enhancer adds (data, not instructions), or '' when there is nothing to use. */
export function brandLine(kit: BrandKit): string {
  if (!kit.useInPrompts) return '';
  const parts = [
    kit.name && `brand name: ${kit.name}`,
    kit.colors.length ? `brand colours: ${kit.colors.join(', ')}` : '',
    kit.tone && `tone: ${kit.tone}`,
    kit.headingFont && `type style like ${getFont(kit.headingFont)?.family}`,
  ].filter(Boolean);
  return parts.length ? parts.join('; ').slice(0, 500) : '';
}

// ---------------------------------------------------------------- learned preferences
type Prefs = { resetAt?: string };
const prefsOf = (p: Json | null | undefined) => ((p && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, unknown>).learned : null) ?? {}) as Prefs;

export interface Learned { since: string | null; total: number; models: { slug: string; name: string; n: number }[]; aspects: { value: string; n: number }[]; resolutions: { value: string; n: number }[]; kinds: { value: string; n: number }[] }

const top = (xs: (string | undefined)[], k = 3) => {
  const m = new Map<string, number>();
  for (const x of xs) if (x) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([value, n]) => ({ value, n }));
};

export async function learnedPreferences(userId: string): Promise<Learned> {
  const sb = createServiceClient();
  const { data: prof } = await sb.from('profiles').select('preferences').eq('user_id', userId).maybeSingle();
  const since = prefsOf(prof?.preferences).resetAt ?? null;
  let q = sb.from('generations').select('model_slug, tool, params').eq('user_id', userId).eq('status', 'succeeded').order('created_at', { ascending: false }).limit(200);
  if (since) q = q.gt('created_at', since);
  const { data } = await q;
  const rows = data ?? [];
  const p = (r: (typeof rows)[number], k: string) => {
    const v = (r.params as Record<string, unknown> | null)?.[k];
    return typeof v === 'string' ? v : undefined;
  };
  return {
    since,
    total: rows.length,
    models: top(rows.map((r) => r.model_slug ?? undefined)).map((x) => ({ slug: x.value, name: getModel(x.value)?.name ?? x.value, n: x.n })),
    aspects: top(rows.map((r) => p(r, 'aspectRatio'))),
    resolutions: top(rows.map((r) => p(r, 'resolution'))),
    kinds: top(rows.map((r) => r.tool?.split('.')[0])),
  };
}

/** Forget: everything before now stops counting. The generations themselves are untouched. */
export async function clearPreferences(userId: string) {
  const sb = createServiceClient();
  const { data: prof } = await sb.from('profiles').select('preferences').eq('user_id', userId).maybeSingle();
  const cur = (prof?.preferences && typeof prof.preferences === 'object' && !Array.isArray(prof.preferences) ? prof.preferences : {}) as Record<string, unknown>;
  const next = { ...cur, learned: { resetAt: new Date().toISOString() } };
  const { error } = await sb.from('profiles').update({ preferences: next as unknown as NonNullable<Json> }).eq('user_id', userId);
  if (error) throw error;
}

// ---------------------------------------------------------------- next step
export interface NextStep { id: string; href: string }

/** After the latest result: what usually comes next (rules only). */
export async function nextSteps(userId: string): Promise<{ generationId: string | null; steps: NextStep[] }> {
  const sb = createServiceClient();
  const [{ data: g }, { data: kit }] = await Promise.all([
    sb.from('generations').select('id, tool, model_slug').eq('user_id', userId).eq('status', 'succeeded').is('deleted_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    sb.from('brand_kits').select('user_id').eq('user_id', userId).maybeSingle(),
  ]);
  const steps: NextStep[] = [];
  if (g) {
    const { data: a } = await sb.from('assets').select('id, source, storage_path').eq('generation_id', g.id).eq('user_id', userId).is('trashed_at', null).limit(1).maybeSingle();
    // the same signed link a result card hands to the studios (the server accepts only the owner's own files)
    const signed = a ? await signObject(a.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET, a.storage_path, 3600) : null;
    const ref = signed ?? null;
    if (g.tool === 'image.create' && ref) {
      steps.push({ id: 'animate', href: `/app/video?start=${encodeURIComponent(ref)}` });
      steps.push({ id: 'upscale', href: `/app/edit/upscale-image?src=${encodeURIComponent(ref)}` });
      steps.push({ id: 'removeBg', href: `/app/edit/remove-bg?src=${encodeURIComponent(ref)}` });
    } else if (g.tool === 'video.create') {
      steps.push({ id: 'voiceover', href: '/app/audio' });
      steps.push({ id: 'another', href: `/app/video?model=${encodeURIComponent(g.model_slug ?? '')}` });
    }
  } else {
    steps.push({ id: 'firstImage', href: '/app/image' });
  }
  if (!kit) steps.push({ id: 'brandKit', href: '/app/settings/brain' });
  return { generationId: g?.id ?? null, steps: steps.slice(0, 4) };
}
