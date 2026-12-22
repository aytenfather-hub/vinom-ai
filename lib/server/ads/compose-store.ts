import 'server-only';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServiceClient } from '@/lib/supabase/admin';
import { AD_ASPECTS, frameSize, type AdAspect } from '@/lib/server/compose/ad-args';
import { composeAd } from '@/lib/server/compose/compose';
import { sniff } from '@/lib/server/media/sniff';
import { labelAiOutput } from '@/lib/server/media/provenance';
import { GEN_BUCKET, UPLOAD_BUCKET } from '@/lib/server/gen/storage';
import { getObject, putObject, R2_PREFIX } from '@/lib/server/storage';
import { markBox, markPng } from '@/lib/server/gen/watermark';
import type { AdShot } from './types';

/** A compose that started this long ago and never finished (server restart) may be claimed again. */
const STALE_MS = 25 * 60_000;
/** Supabase Free: 50 MB per file. */
const MAX_BYTES = 48 * 1024 * 1024;

type Ad = {
  id: string; user_id: string; title: string; aspect: string; shots: unknown; music: unknown;
  endcard_asset_id: string | null; watermark: boolean; status: string; compose_started_at: string | null;
};

const aspectOrder = (primary: string): AdAspect[] => {
  const p = (AD_ASPECTS as readonly string[]).includes(primary) ? (primary as AdAspect) : '9:16';
  return [p, ...AD_ASPECTS.filter((a) => a !== p)];
};

async function genFile(userId: string, genId: string): Promise<{ path: string } | null> {
  const { data } = await createServiceClient().from('generations').select('outputs, status').eq('id', genId).eq('user_id', userId).maybeSingle();
  const out = Array.isArray(data?.outputs) ? (data.outputs as { path?: string }[])[0] : undefined;
  return data?.status === 'succeeded' && out?.path ? { path: out.path } : null;
}

/** Download to `base` + the real extension (read from the bytes, so ffmpeg picks the right reader). */
async function fetchTo(bucket: string, path: string, base: string): Promise<string> {
  const bytes = await getObject(bucket, path);
  if (!bytes) throw new Error(`download ${path.split('/').pop()}: missing`);
  const file = `${base}.${sniff(bytes)?.ext ?? path.split('.').pop() ?? 'bin'}`;
  await writeFile(file, bytes);
  return file;
}

/**
 * Claim the ad (once, unless a previous run went stale), join its finished shots, store one MP4 per aspect in the
 * owner's library and mark it done. Nothing here charges: the shots and music were paid as their own generations.
 */
export async function composeAndStore(adId: string): Promise<{ ok: true; outputs: Record<string, string> } | { ok: false; error: string }> {
  const sb = createServiceClient();
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  const { data: claimed } = await sb.from('product_ads')
    .update({ status: 'composing', compose_started_at: new Date().toISOString(), error: null, updated_at: new Date().toISOString() })
    .eq('id', adId).in('status', ['running', 'composing', 'failed'])
    .or(`compose_started_at.is.null,compose_started_at.lt.${staleBefore}`)
    .select('*').maybeSingle();
  const ad = claimed as Ad | null;
  if (!ad) return { ok: false, error: 'not_claimable' };

  const dir = await mkdtemp(join(tmpdir(), 'vinom-ad-'));
  try {
    const shots = (Array.isArray(ad.shots) ? (ad.shots as AdShot[]) : []).filter((s) => !s.removed);
    if (!shots.length) throw new Error('no shots');
    const files: { file: string; from: number; to: number }[] = [];
    for (const [i, s] of shots.entries()) {
      const f = s.videoGenId ? await genFile(ad.user_id, s.videoGenId) : null;
      if (!f) throw new Error(`shot ${i + 1} is not ready`);
      const file = await fetchTo(GEN_BUCKET, f.path, join(dir, `src-${i}`));
      files.push({ file, from: s.from ?? 0, to: s.to ?? 3 });
    }
    const musicGen = (ad.music as { genId?: string } | null)?.genId;
    let music: string | null = null;
    if (musicGen) {
      const f = await genFile(ad.user_id, musicGen);
      if (f) {
        music = await fetchTo(GEN_BUCKET, f.path, join(dir, 'music'));
      }
    }
    let endCard: string | null = null;
    if (ad.endcard_asset_id) {
      const { data: a } = await sb.from('assets').select('storage_path, source, kind, user_id, trashed_at').eq('id', ad.endcard_asset_id).maybeSingle();
      if (a && a.user_id === ad.user_id && a.kind === 'image' && !a.trashed_at) {
        endCard = await fetchTo(a.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET, a.storage_path, join(dir, 'endcard'));
      }
    }
    const watermark = ad.watermark
      ? async (aspect: AdAspect) => {
        const { w, h } = frameSize(aspect);
        const file = join(dir, `mark-${aspect.replace(':', 'x')}.png`);
        await writeFile(file, await markPng(markBox(w, h).w));
        return file;
      }
      : undefined;

    const made = await composeAd({ shots: files, endCard, music, aspects: aspectOrder(ad.aspect), watermark, dir });

    const outputs: Record<string, string> = {};
    for (const m of made) {
      // machine-readable AI label (XMP uuid box appended; no re-encode) — lib/server/media/provenance.ts
      const bytes = labelAiOutput(new Uint8Array(await readFile(m.file))).bytes;
      const s = sniff(bytes);
      if (!s || s.kind !== 'video') throw new Error('compose produced an unreadable file');
      if (bytes.byteLength > MAX_BYTES) throw new Error('the ad is too large to store');
      const plain = `${ad.user_id}/ads/${ad.id}/${m.aspect.replace(':', 'x')}.mp4`;
      const path = await putObject(GEN_BUCKET, plain, bytes, 'video/mp4', { upsert: true }); // Supabase, or R2 when on
      const name = m.aspect === ad.aspect ? ad.title : `${ad.title} · ${m.aspect}`;
      // the same ad composed again replaces its library row, wherever the earlier file was stored
      const { data: existing } = await sb.from('assets').select('id').eq('user_id', ad.user_id).in('storage_path', [plain, `${R2_PREFIX}${plain}`]).limit(1).maybeSingle();
      const row = { user_id: ad.user_id, kind: 'video' as const, source: 'generation', name: name.slice(0, 200), storage_path: path, mime_type: 'video/mp4', width: m.w, height: m.h, duration_sec: Number(m.sec.toFixed(2)), size_bytes: bytes.byteLength, trashed_at: null };
      const res = existing
        ? await sb.from('assets').update(row).eq('id', existing.id).select('id').single()
        : await sb.from('assets').insert(row).select('id').single();
      if (res.error || !res.data) throw new Error(`library: ${res.error?.message ?? 'insert failed'}`);
      outputs[m.aspect] = res.data.id;
    }
    await sb.from('product_ads').update({ status: 'done', outputs, error: null, updated_at: new Date().toISOString() }).eq('id', ad.id);
    return { ok: true, outputs };
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 480);
    console.error('[product-ad] compose failed', ad.id, msg);
    await sb.from('product_ads').update({ status: 'failed', error: `compose: ${msg}`, compose_started_at: null, updated_at: new Date().toISOString() }).eq('id', ad.id);
    return { ok: false, error: msg };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
