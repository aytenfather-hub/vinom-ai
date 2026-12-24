import { scrapeRealProduct } from '@/lib/server/gen/mstudio-real';
import { createRealCharacter, listRealCharacters } from '@/lib/server/gen/characters-real';
import { fail, ok } from '@/lib/server/http';
import { cronGuard } from '@/lib/server/cron';
import { createServiceClient } from '@/lib/supabase/admin';
import { toUser } from '@/lib/server/auth/real';
import { startGeneration } from '@/lib/server/gen/engine';
import { GEN_BUCKET, UPLOAD_BUCKET } from '@/lib/server/gen/storage';
import { adminGetTicket, adminListTickets } from '@/lib/server/support-real';
import { auditReal } from '@/lib/server/gen/admin';
import { autoPick, type AutoNeed } from '@/lib/server/gen/auto-pick';
import { enhancePrompt, enhanceSoundEffect, featureOn, writeCaption, writeSong } from '@/lib/server/gen/agents';
import { sfxProviderPrompt } from '@/lib/server/gen/sfx-guard';
import { run as runEleven } from '@/lib/server/gen/elevenlabs';
import type { SongDialect, SongTemplate } from '@/lib/songs/catalog';
import { BrandKitInput, brandLine, getBrandKit, learnedPreferences, nextSteps, saveBrandKit } from '@/lib/server/brain';
import { createServiceClient as svc } from '@/lib/supabase/admin';
import { converseReal, deleteConversationReal, getConversationReal, listConversationsReal, patchConversationReal } from '@/lib/server/agent-real';
import type { Conversation } from '@/lib/server/agent';
import { after } from 'next/server';
import { readShowcaseTar } from '@/lib/server/showcase-unpack';
import { composeAndStore } from '@/lib/server/ads/compose-store';
import { ffmpegLookup, ffmpegPath, ffmpegVersion } from '@/lib/server/compose/ffmpeg';
import type { AdShot } from '@/lib/server/ads/types';
import { createProjectReal, deleteProjectReal, listProjectsReal, patchProjectReal, projectDetailReal, projectItemsReal, projectRoleReal } from '@/lib/server/gen/projects-real';

/**
 * POST with `Authorization: Bearer <CRON_SECRET>` (sent only by the database, from Vault: private.call_site_cron).
 * Runs ONE queued end-to-end self-test of a studio request, as the owner of an input file, through the normal
 * path (price on the server, atomic charge, refund on failure). Guard rails:
 *  - the request must be queued in app_settings `selftest.request` (service role only) less than 15 minutes ago,
 *    and it is consumed on read: one request, one run;
 *  - the file's owner must be an active admin (the owner pays with their own credits, like pressing Generate);
 *  - `inputMode: 'signed'` sends the file's signed Storage link (what older screens sent), `asset` sends `asset:<id>`.
 * Every run is written to the audit log.
 */
type Queued = {
  assetId: string; inputMode?: 'asset' | 'signed'; label?: string; tool: string; prompt?: string; params: Record<string, unknown>; requestedAt: string;
  /** test a model that is still off (the only way a new model gets its first real run) */
  modelOff?: boolean;
  /** reviewer agent test: the first check of each image job counts as failed, so the one re-run path really runs */
  reviewFail?: boolean;
  /** read the admin support inbox as the admin sees it (real tickets) */
  tickets?: boolean;
  /** optional second file of the same admin, sent as the end frame */
  endAssetId?: string;
  /** optional voice file of the same admin (lip-sync), sent as the audio input */
  audioAssetId?: string;
  /** optional video of the same admin (motion transfer), sent as the video input */
  videoAssetId?: string;
  /** send these inputs exactly as given (public API shapes: {ref, kind}, plain "asset:<id>"); ownership checked by the engine */
  rawInputs?: unknown[];
  /** instead of a generation: one real «تلقائي ✨» pick for this admin (works while studio.auto_pick is off) */
  autoPick?: AutoNeed;
  /** instead of a generation: one real «المخ» round trip (save kit → enhance with it → learned → next), then restore */
  brain?: { kit: unknown; prompt: string };
  /**
   * sound effects «تحسين» end to end, charging nobody: the real SFX enhancer (this admin's brand-kit name as names to
   * remove), then the real generation text, ElevenLabs and the Scribe check, called directly (no credits, no row).
   */
  sfxEnhance?: { ideas: string[]; seconds?: number; generate?: boolean };
  /** instead of a generation: one real lyrics draft (Claude Haiku) for the songs studio (works while studio.songs is off) */
  song?: { idea: string; template: SongTemplate; dialect: SongDialect };
  /** save (or reuse) one of the admin's own characters from library photos before `jobs` run (real characters, @handle) */
  character?: { name: string; handle: string; description?: string; assetIds: string[] };
  /** marketing studio: read one public product page as the admin (real scrape → Claude → photos into the library) */
  scrape?: { url: string; locale?: 'ar' | 'en' };
  /** several generations in one run (same admin, same normal path); `assetId` per job = its start frame, else text only */
  jobs?: { tool: string; prompt: string; params: Record<string, unknown>; assetId?: string; label?: 'start' | 'source'; kind?: 'image' | 'video' }[];
  /** copy finished generations of this admin into the public `site-media` bucket (marketing pages, flag ui.real_media) */
  publish?: { generationId: string; name: string }[];
  /** replace a site-media file with a smaller re-encode of it (≤ 1 MB, MP4 or WebP by magic bytes, nothing else) */
  siteUpload?: { name: string; ext: 'mp4' | 'webp'; base64: string }[];
  /** one-time, path-scoped signed upload URLs (≈2 h) for site-media files too big to pass inline; bucket limits still apply */
  siteSign?: { name: string; ext: 'mp4' | 'webp' | 'webm' | 'avif' | 'tar'; dir?: 'v1' | 'v2' | 'inbox' }[];
  /** showcase renditions: unpack site-media inbox/<name>.tar (uploaded with siteSign) into v2/, file by file, checked; in the background */
  siteUnpack?: string;
  /** read links (10 min) to the outputs of the admin's own generations, to review a test result */
  peek?: string[];
  /** projects round trip on the admin's own data: create → file generations → read → rename → (delete) */
  projects?: { generationIds: string[]; keep?: boolean };
  /** AI Director round trip on the admin's own data: idea → chips → plan (Claude prompts, real prices) → edit → run link → (delete) */
  /** writer agent: caption + hashtags for one of the admin's own generations, in each language asked */
  writer?: { generationId: string; langs: ('ar' | 'en')[] };
  /** ffmpeg on this server: which binary and its version */
  ffmpeg?: boolean;
  /** join finished shots of this admin into a product ad (server ffmpeg), in the background; read it back with adStatus */
  adCompose?: { title: string; aspect?: '9:16' | '1:1' | '16:9'; shots: { gen: string; from: number; to: number; title?: string }[]; musicGen?: string; endcardAsset?: string; watermark?: boolean };
  adStatus?: string;
  /** compose an existing (failed or stale) ad of this admin again, in the background */
  adRecompose?: string;
  /** talk to the AI Director as this admin (same function POST /api/agent calls); greeting: GET /api/agent/greeting */
  agentApi?: { op: 'send' | 'greeting'; conversationId?: string; text?: string; hour?: number; choice?: { group: 'format' | 'duration' | 'style'; value: string }; lang?: 'ar' | 'en' };
  /** drive the Product Ad API as this admin: same functions the /api/apps/product-ad routes call */
  adApi?: { op: 'plan' | 'patch' | 'start' | 'get' | 'retry' | 'remove' | 'list' | 'quote'; id?: string; n?: number; body?: unknown; tier?: 'standard' | 'pro'; aspect?: string };
  director?: { idea: string; choices: { group: 'format' | 'duration' | 'style'; value: string }[]; revise?: string; runGenerationId?: string; keep?: boolean };
};

const SITE_BUCKET = 'site-media';
const SITE_MIME: Record<string, string> = { tar: 'application/x-tar', webp: 'image/webp', avif: 'image/avif', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', mp3: 'audio/mpeg' };

export async function POST(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  const sb = createServiceClient();
  const { data: rows } = await sb.from('app_settings').delete().eq('key', 'selftest.request').select('value');
  const q = (rows?.[0]?.value ?? null) as unknown as Queued | null;
  if (!q) return ok({ ran: false, reason: 'nothing_queued' });
  if (!q.requestedAt || Date.now() - Date.parse(q.requestedAt) > 15 * 60_000) return fail(410, 'expired', 'Self-test request is too old');

  const { data: asset } = await sb.from('assets').select('id, user_id, kind, source, storage_path, trashed_at').eq('id', q.assetId).maybeSingle();
  if (!asset || asset.trashed_at) return fail(404, 'not_found', 'Input file not found');
  const { data: profile } = await sb.from('profiles').select('*').eq('user_id', asset.user_id).maybeSingle();
  if (!profile || profile.role !== 'admin' || profile.status !== 'active') return fail(403, 'forbidden', 'Self-tests run only on an admin’s own files');
  const { data: au } = await sb.auth.admin.getUserById(asset.user_id);
  if (!au?.user) return fail(404, 'not_found', 'Owner not found');
  const user = toUser(au.user, profile);

  if (q.brain) {
    const before = await svc().from('brand_kits').select('*').eq('user_id', user.id).maybeSingle();
    try {
      const kit = BrandKitInput.parse(q.brain.kit);
      const saved = await saveBrandKit(user.id, kit);
      const read = await getBrandKit(user.id);
      const line = brandLine(read);
      const enhanced = await enhancePrompt(user.id, q.brain.prompt, 'image', { brand: line }).catch((e) => `ERROR ${e instanceof Error ? e.message : e}`);
      const learned = await learnedPreferences(user.id);
      const next = await nextSteps(user.id);
      await auditReal(user, 'selftest.brain', 'user', user.id, { saved, line, learnedTotal: learned.total });
      return ok({ ran: true, saved, read, line, enhanced, learned, next: next.steps.map((s) => s.id) });
    } finally {
      if (before.data) await svc().from('brand_kits').upsert(before.data);
      else await svc().from('brand_kits').delete().eq('user_id', user.id);
    }
  }

  if (q.sfxEnhance) {
    const seconds = Math.min(10, Math.max(1, Number(q.sfxEnhance.seconds) || 3));
    const kit = await getBrandKit(user.id).catch(() => null);
    const names = kit?.name ? [kit.name] : [];
    const results = [];
    for (const idea of q.sfxEnhance.ideas.slice(0, 6)) {
      const row: Record<string, unknown> = { idea };
      try {
        const e = await enhanceSoundEffect(null, idea, seconds, names);
        Object.assign(row, { enhanced: e.prompt, enhancedLen: e.prompt.length, suggestMusic: e.music });
        if (q.sfxEnhance.generate !== false) {
          const sent = await sfxProviderPrompt(null, e.prompt, 'selftest-sfx', names);
          Object.assign(row, { sent: sent.text, sentLen: sent.text.length, source: sent.source });
          const route = { model: 'eleven-sfx', provider: 'elevenlabs' as const, providerModel: 'sound-generation', providerModelWithImage: null, priority: 0, versioned: false };
          const r = await runEleven(route, { generationId: 'selftest-sfx', tool: 'audio.sfx', model: 'eleven-sfx', kind: 'audio', prompt: sent.text, params: { duration: seconds, variations: 1, speechGuard: true, sfxSource: sent.source }, inputs: [] });
          Object.assign(row, { generated: r.mode === 'sync' ? r.files.length : 0, bytes: r.mode === 'sync' ? r.files[0]?.bytes.length : 0, speechRetries: r.meta.speechRetries, unchecked: r.meta.speechUnchecked ?? 0, credits: r.credits });
        }
      } catch (err) {
        row.error = err instanceof Error ? err.message.slice(0, 300) : String(err);
      }
      results.push(row);
    }
    await auditReal(user, 'selftest.sfx_enhance', 'user', user.id, { n: results.length, failed: results.filter((r) => r.error).length });
    return ok({ ran: true, seconds, names, results });
  }

  if (q.projects) {
    const steps: Record<string, unknown> = {};
    const c = await createProjectReal(user, { name: 'Self-test project', description: 'created by the self-test', kind: 'general' });
    steps.create = c.ok ? { id: c.project.id, role: c.project.role } : c;
    if (c.ok) {
      const id = c.project.id;
      steps.strangerSees = await projectRoleReal('00000000-0000-4000-8000-000000000000', id); // must be null
      steps.add = await projectItemsReal(user, id, { generationIds: q.projects.generationIds.slice(0, 10), action: 'add' });
      const d = await projectDetailReal(user, id);
      steps.detail = d ? { count: d.generations.length, thumbs: d.project.thumbs.length, withUrls: d.generations.filter((g) => g.outputs.every((o) => o.url)).length } : null;
      const p = await patchProjectReal(user, id, { name: 'Self-test project (renamed)' });
      steps.rename = p.ok ? p.project.name : p;
      steps.list = (await listProjectsReal(user, new URLSearchParams('q=Self-test'))).items.map((x) => ({ id: x.id, name: x.name, n: x.generationCount }));
      steps.removeOne = await projectItemsReal(user, id, { generationIds: q.projects.generationIds.slice(0, 1), action: 'remove' });
      if (!q.projects.keep) {
        steps.delete = await deleteProjectReal(user, id);
        steps.afterDelete = await projectDetailReal(user, id);
      }
    }
    await auditReal(user, 'selftest.projects', 'user', user.id, steps);
    return ok({ ran: true, steps });
  }

  if (q.writer) {
    const { data: g } = await sb.from('generations').select('prompt, tool').eq('id', q.writer.generationId).eq('user_id', user.id).maybeSingle();
    if (!g) return fail(404, 'not_found', 'Generation not found');
    const out: Record<string, unknown> = { prompt: String(g.prompt).slice(0, 200), flag: await featureOn('agent.writer') };
    for (const lang of q.writer.langs.slice(0, 2)) {
      out[lang] = await writeCaption(user.id, { prompt: String(g.prompt ?? ''), kind: String(g.tool).split('.')[0], lang }).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    }
    const { data: usage } = await sb.from('ai_usage').select('usd, ok, input_tokens, output_tokens').eq('user_id', user.id).eq('feature', 'caption').order('created_at', { ascending: false }).limit(2);
    out.usage = usage;
    await auditReal(user, 'selftest.writer', 'user', user.id, { generationId: q.writer.generationId });
    return ok({ ran: true, writer: out });
  }

  if (q.director) {
    const steps: Record<string, unknown> = {};
    const brief = (c: Conversation) => ({ stage: c.stage, brief: c.brief, total: c.totalCost, writer: (c as { writer?: string }).writer,
      shots: c.shots.map((s) => ({ id: s.id, model: s.model, d: s.duration, res: s.resolution, ar: s.aspectRatio, sound: s.sound, cost: s.cost, gen: s.generationId, prompt: s.prompt.slice(0, 240) })) });
    let r = await converseReal(user, { text: q.director.idea });
    if (!r.ok) return ok({ ran: true, steps: { start: r } });
    const id = r.conversation.id;
    steps.start = { id, stage: r.conversation.stage, brief: r.conversation.brief, asked: r.conversation.messages.at(-1)?.key };
    for (const ch of q.director.choices) {
      r = await converseReal(user, { conversationId: id, choice: ch });
      steps[`choice_${ch.group}`] = r.ok ? { stage: r.conversation.stage } : r;
    }
    const plan = await getConversationReal(user.id, id);
    steps.plan = plan ? brief(plan) : null;
    steps.strangerSees = await getConversationReal('00000000-0000-4000-8000-000000000000', id); // must be null
    steps.wrongChoice = await converseReal(user, { conversationId: id, choice: { group: 'format', value: 'wide' } }); // 409 once planned
    if (q.director.revise) {
      const rv = await converseReal(user, { conversationId: id, text: q.director.revise });
      steps.revise = rv.ok ? brief(rv.conversation) : rv;
    }
    const cur = await getConversationReal(user.id, id); // shot ids change when the plan is revised
    if (cur?.shots.length) {
      const first = cur.shots[0];
      const ed = await patchConversationReal(user, id, { language: 'none', shots: cur.shots.map((s, i) => ({ id: s.id, prompt: s.prompt, model: i === 0 ? 'seedance-1-lite' : s.model, duration: i === 0 ? 5 : s.duration })) });
      steps.edit = ed.ok ? brief(ed.conversation) : ed;
      steps.badModel = await patchConversationReal(user, id, { shots: [{ id: first.id, prompt: first.prompt, model: 'flux-1-dev', duration: 5 }] });
      steps.foreignRun = await patchConversationReal(user, id, { runs: { [first.id]: '00000000-0000-4000-8000-000000000000' } });
      if (q.director.runGenerationId) {
        const run = await patchConversationReal(user, id, { runs: { [first.id]: q.director.runGenerationId } });
        steps.run = run.ok ? { gen: run.conversation.shots[0]?.generationId, lastCard: run.conversation.messages.at(-1)?.card } : run;
      }
    }
    steps.list = (await listConversationsReal(user.id)).filter((x) => x.id === id);
    if (!q.director.keep) {
      steps.delete = await deleteConversationReal(user.id, id);
      steps.afterDelete = await getConversationReal(user.id, id);
    }
    const { data: usage } = await sb.from('ai_usage').select('feature, usd, ok, created_at').eq('user_id', user.id).eq('feature', 'director_shots').order('created_at', { ascending: false }).limit(3);
    steps.claudeUsage = usage;
    await auditReal(user, 'selftest.director', 'user', user.id, { id, total: (steps.plan as { total?: number } | null)?.total });
    return ok({ ran: true, steps });
  }

  if (q.song) {
    const draft = await writeSong(user.id, q.song).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    await auditReal(user, 'selftest.song_lyrics', 'user', user.id, { input: q.song, ok: !('error' in draft) });
    return ok({ ran: true, draft });
  }

  if (q.scrape) {
    const r = await scrapeRealProduct(user.id, q.scrape.url, q.scrape.locale === 'ar' ? 'ar' : 'en');
    return ok({ ran: true, scrape: r.ok ? { ...r.product, images: r.product.images.length } : r });
  }

  let character: unknown;
  if (q.character) {
    const have = (await listRealCharacters(user.id)).find((c) => c.handle === q.character!.handle);
    const r = have ? { ok: true as const, data: { character: have } } : await createRealCharacter(user.id, { ...q.character, consent: true });
    character = r.ok ? { id: r.data.character.id, handle: r.data.character.handle, photos: r.data.character.imageCount, reused: !!have } : { error: r.code, message: r.message };
    if (!q.jobs) return ok({ ran: true, character });
  }

  if (q.jobs) {
    const out: unknown[] = [];
    for (const j of q.jobs.slice(0, 40)) {
      const inputs = j.assetId ? [{ kind: j.kind === 'video' ? 'video' : 'image', url: `asset:${j.assetId}`, label: j.label === 'source' ? 'source' : 'start' }] : [];
      const r = await startGeneration(user, { tool: j.tool, prompt: j.prompt, params: j.params, inputs }, { testModelOff: q.modelOff === true, testReviewFail: q.reviewFail === true });
      out.push(r.ok ? { id: r.generation.id, cost: r.generation.cost } : { error: r.code, message: r.message });
    }
    await auditReal(user, 'selftest.jobs', 'user', user.id, { count: out.length, results: out });
    return ok({ ran: true, results: out, ...(character ? { character } : {}) });
  }

  if (q.publish) {
    const out: unknown[] = [];
    for (const it of q.publish.slice(0, 60)) {
      if (!/^[a-z0-9-]{1,40}$/.test(it.name)) { out.push({ name: it.name, error: 'bad_name' }); continue; }
      const { data: g } = await sb.from('generations').select('outputs, status').eq('id', it.generationId).eq('user_id', user.id).maybeSingle();
      const o = (g?.outputs as { path?: string }[] | null)?.[0];
      if (!g || g.status !== 'succeeded' || !o?.path) { out.push({ name: it.name, error: 'not_ready' }); continue; }
      const ext = o.path.split('.').pop()?.toLowerCase() ?? '';
      const mime = SITE_MIME[ext];
      if (!mime) { out.push({ name: it.name, error: 'type' }); continue; }
      const { data: blob, error: dlErr } = await sb.storage.from(GEN_BUCKET).download(o.path);
      if (dlErr || !blob) { out.push({ name: it.name, error: 'download' }); continue; }
      const key = `v1/${it.name}.${ext}`;
      const { error: upErr } = await sb.storage.from(SITE_BUCKET).upload(key, blob, { contentType: mime, upsert: true, cacheControl: '31536000' });
      out.push(upErr ? { name: it.name, error: upErr.message } : { name: it.name, key, bytes: blob.size });
    }
    await auditReal(user, 'selftest.publish_site_media', 'user', user.id, { count: out.length, results: out });
    return ok({ ran: true, results: out });
  }

  if (q.siteUpload) {
    const out: unknown[] = [];
    for (const f of q.siteUpload.slice(0, 4)) {
      if (!/^[a-z0-9-]{1,40}$/.test(f.name) || (f.ext !== 'mp4' && f.ext !== 'webp')) { out.push({ name: f.name, error: 'bad_name' }); continue; }
      const bytes = Buffer.from(f.base64 ?? '', 'base64');
      const ascii = (a: number, b: number) => bytes.subarray(a, b).toString('latin1');
      const okType = f.ext === 'mp4' ? ascii(4, 8) === 'ftyp' : ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
      if (!okType || bytes.length < 1000 || bytes.length > 1024 * 1024) { out.push({ name: f.name, error: 'rejected' }); continue; }
      const key = `v1/${f.name}.${f.ext}`;
      const { error } = await sb.storage.from(SITE_BUCKET).upload(key, bytes, { contentType: SITE_MIME[f.ext], upsert: true, cacheControl: '31536000' });
      out.push(error ? { name: f.name, error: error.message } : { name: f.name, key, bytes: bytes.length });
    }
    await auditReal(user, 'selftest.site_upload', 'user', user.id, { results: out });
    return ok({ ran: true, results: out });
  }

  if (q.tickets) {
    const inbox = await adminListTickets(new URLSearchParams());
    const first = inbox.items[0] ? await adminGetTicket(inbox.items[0].id) : null;
    return ok({ ran: true, counts: inbox.counts, staff: inbox.staff.length, items: inbox.items.slice(0, 3).map((t) => ({ id: t.id, subject: t.subject, status: t.status, priority: t.priority, email: t.email, customer: t.customer.displayName, messages: t.messages.length })), detail: first ? { id: first.ticket.id, firstMessage: first.ticket.messages[0]?.body.slice(0, 80), author: first.ticket.messages[0]?.author } : null });
  }

  if (q.ffmpeg) return ok({ ran: true, path: ffmpegPath(), version: await ffmpegVersion(), lookup: ffmpegLookup(), cwd: process.cwd(), platform: `${process.platform}-${process.arch}` });

  if (q.adCompose) {
    const c = q.adCompose;
    const shots: AdShot[] = c.shots.slice(0, 10).map((s, i) => ({
      n: i + 1, title: s.title ?? `Shot ${i + 1}`, framePrompt: '', motionPrompt: '', products: [],
      from: Number(s.from), to: Number(s.to), status: 'done', videoGenId: s.gen,
    }));
    const { data: ad, error } = await sb.from('product_ads').insert({
      user_id: user.id, title: c.title.slice(0, 120), aspect: c.aspect ?? '9:16', tier: 'pro', status: 'running',
      shots: shots as unknown as never, music: (c.musicGen ? { prompt: '', genId: c.musicGen, status: 'done' } : {}) as never,
      endcard_asset_id: c.endcardAsset ?? null, watermark: c.watermark ?? false, quote: 0,
    }).select('id').single();
    if (error || !ad) return fail(500, 'insert_failed', error?.message ?? 'insert failed');
    after(async () => { await composeAndStore(ad.id); });
    await auditReal(user, 'selftest.ad_compose', 'product_ad', ad.id, { shots: shots.length });
    return ok({ ran: true, adId: ad.id, ffmpeg: ffmpegPath() });
  }

  if (q.agentApi) {
    const a = q.agentApi;
    const ar = await import('@/lib/server/agent-real');
    if (a.op === 'greeting') return ok({ ran: true, greeting: await ar.directorGreeting(user, a.lang ?? 'ar') });
    const res = await ar.converseReal(user, { conversationId: a.conversationId, text: a.text, choice: a.choice, hour: a.hour });
    if (!res.ok) return ok({ ran: true, res });
    const c = res.conversation;
    return ok({ ran: true, id: c.id, stage: c.stage, brief: c.brief, totalCost: c.totalCost, shots: c.shots.map((s) => ({ n: s.n, model: s.model, duration: s.duration, cost: s.cost })), last: c.messages.slice(-2) });
  }

  if (q.adApi) {
    const a = q.adApi;
    const pa = await import('@/lib/server/ads/product-ad');
    const res =
      a.op === 'plan' ? await pa.createAdPlan(user, a.body)
      : a.op === 'patch' ? await pa.patchAd(user, a.id ?? '', a.body)
      : a.op === 'start' ? await pa.startAd(user, a.id ?? '', a.body)
      : a.op === 'retry' ? await pa.retryShot(user, a.id ?? '', Number(a.n))
      : a.op === 'remove' ? await pa.removeFailedShot(user, a.id ?? '', Number(a.n))
      : a.op === 'get' ? { ok: true, ad: await pa.getAd(user, a.id ?? '') }
      : a.op === 'quote' ? { ok: true, quote: await pa.adQuote(user.id, a.tier ?? 'standard', a.aspect ?? '9:16', pa.SHOTS) }
      : { ok: true, items: await pa.listAds(user) };
    return ok({ ran: true, op: a.op, res });
  }

  if (q.adRecompose) {
    const { data: own } = await sb.from('product_ads').select('id').eq('id', q.adRecompose).eq('user_id', user.id).maybeSingle();
    if (!own) return fail(404, 'not_found', 'Ad not found');
    after(async () => { await composeAndStore(own.id); });
    return ok({ ran: true, adId: own.id });
  }

  if (q.adStatus) {
    const { data } = await sb.from('product_ads').select('id, status, error, outputs, compose_started_at, updated_at').eq('id', q.adStatus).eq('user_id', user.id).maybeSingle();
    const ids = Object.values((data?.outputs ?? {}) as Record<string, string>);
    const { data: assets } = ids.length ? await sb.from('assets').select('id, name, storage_path, width, height, duration_sec, size_bytes').in('id', ids) : { data: [] };
    const signed = assets?.length ? await sb.storage.from(GEN_BUCKET).createSignedUrls(assets.map((a) => a.storage_path), 600) : { data: [] };
    return ok({ ran: true, ad: data, assets, urls: (signed.data ?? []).map((x) => x.signedUrl) });
  }

  if (q.peek) {
    const { data: rows } = await sb.from('generations').select('id, outputs').in('id', q.peek.slice(0, 40)).eq('user_id', user.id);
    const out: { id: string; urls: string[] }[] = [];
    for (const r of rows ?? []) {
      const paths = ((r.outputs as { path?: string }[] | null) ?? []).flatMap((o) => (o.path ? [o.path] : []));
      const urls: string[] = [];
      for (const p of paths) {
        const { data } = await sb.storage.from(GEN_BUCKET).createSignedUrl(p, 600);
        if (data?.signedUrl) urls.push(data.signedUrl);
      }
      out.push({ id: r.id, urls });
    }
    return ok({ ran: true, results: out });
  }

  if (q.siteSign) {
    const out: unknown[] = [];
    for (const f of q.siteSign.slice(0, 40)) {
      const tar = f.ext === 'tar';
      if (!/^[a-z0-9-]{1,48}$/.test(f.name) || !['mp4', 'webp', 'webm', 'avif', 'tar'].includes(f.ext) || tar !== (f.dir === 'inbox')) { out.push({ name: f.name, error: 'bad_name' }); continue; }
      const key = `${tar ? 'inbox' : f.dir === 'v2' ? 'v2' : 'v1'}/${f.name}.${f.ext}`;
      const { data, error } = await sb.storage.from(SITE_BUCKET).createSignedUploadUrl(key, { upsert: true });
      out.push(error || !data ? { name: f.name, error: error?.message ?? 'no_url' } : { name: f.name, key, path: data.path, token: data.token });
    }
    await auditReal(user, 'selftest.site_sign', 'user', user.id, { keys: out.map((o) => (o as { key?: string }).key ?? null) });
    return ok({ ran: true, results: out });
  }

  if (q.siteUnpack) {
    const name = q.siteUnpack;
    if (!/^[a-z0-9-]{1,48}$/.test(name)) return fail(400, 'bad_name', 'bad name');
    after(async () => {
      const key = `inbox/${name}.tar`;
      const { data: blob, error } = await sb.storage.from(SITE_BUCKET).download(key);
      if (error || !blob) { await auditReal(user, 'selftest.site_unpack', 'user', user.id, { name, error: error?.message ?? 'missing' }); return; }
      const { files, skipped } = readShowcaseTar(Buffer.from(await blob.arrayBuffer()));
      const done: string[] = [];
      const failed: { name: string; error: string }[] = [];
      for (const f of files) {
        const { error: upErr } = await sb.storage.from(SITE_BUCKET).upload(`v2/${f.name}`, f.bytes, { contentType: f.mime, upsert: true, cacheControl: '31536000' });
        if (upErr) failed.push({ name: f.name, error: upErr.message }); else done.push(f.name);
      }
      await sb.storage.from(SITE_BUCKET).remove([key]);
      await auditReal(user, 'selftest.site_unpack', 'user', user.id, { name, uploaded: done.length, failed, skipped });
    });
    return ok({ ran: true, unpacking: name });
  }

  if (q.autoPick) {
    const pick = await autoPick(user.id, q.autoPick);
    await auditReal(user, 'selftest.auto_pick', 'model', pick?.model ?? 'none', { need: q.autoPick, pick });
    return ok({ ran: true, pick });
  }

  let url = `asset:${asset.id}`;
  if (q.inputMode === 'signed') {
    const bucket = asset.source === 'upload' ? UPLOAD_BUCKET : GEN_BUCKET;
    const { data: s } = await sb.storage.from(bucket).createSignedUrl(asset.storage_path, 600);
    if (!s?.signedUrl) return fail(500, 'sign_failed', 'Could not sign the input');
    url = s.signedUrl;
  }
  const inputs: { kind: string; url: string; label?: string }[] = [{ kind: asset.kind, url, label: q.label ?? 'start' }];
  if (q.endAssetId) inputs.push({ kind: 'image', url: `asset:${q.endAssetId}`, label: 'end' }); // ownership checked by the engine
  if (q.audioAssetId) inputs.push({ kind: 'audio', url: `asset:${q.audioAssetId}` }); // ownership checked by the engine
  if (q.videoAssetId) inputs.push({ kind: 'video', url: `asset:${q.videoAssetId}` }); // ownership checked by the engine
  const body = { tool: q.tool, prompt: q.prompt ?? '', params: q.params, inputs: Array.isArray(q.rawInputs) ? q.rawInputs : inputs };
  const r = await startGeneration(user, body, { testModelOff: q.modelOff === true });
  await auditReal(user, 'selftest.generation', 'generation', r.ok ? r.generation.id : q.assetId, {
    assetId: asset.id, inputMode: q.inputMode ?? 'asset', tool: q.tool, model: q.params.model, modelOff: q.modelOff === true, ok: r.ok, ...(r.ok ? { cost: r.generation.cost } : { code: r.code, message: r.message }),
  });
  return r.ok
    ? ok({ ran: true, generationId: r.generation.id, status: r.generation.status, cost: r.generation.cost })
    : fail(r.status, r.code, r.message);
}
