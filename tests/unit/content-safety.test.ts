import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * AUP 2.8 (no sexual / pornographic content), enforced on the server at three points:
 * the prompt, uploaded images, and generated results. Claude is MOCKED here (no network, no cost):
 * these tests prove the wiring (block → 422 / refund, allow → normal path, checker down → fail closed, or fail open when the
 * owner turns safety.fail_closed off), not the model's judgement.
 */

// ---------------------------------------------------------------- mocks
const parse = vi.fn();
vi.mock('@anthropic-ai/sdk', () => ({ default: class { messages = { parse }; } }));
vi.mock('@/lib/env', async (orig) => ({ ...(await orig<object>()), serverSecret: () => 'test-key', isRealData: () => true }));
const flags = vi.hoisted(() => ({ failClosed: true }));
vi.mock('@/lib/server/flags', () => ({ flagMap: async () => new Map([['agent.moderator', { enabled: true, pct: 100 }], ['safety.fail_closed', { enabled: flags.failClosed, pct: 100 }]]) }));
vi.mock('@/lib/server/gen/characters-gate', () => ({ liveOrAdmin: async () => false, charactersOn: async () => false }));
const storage = vi.hoisted(() => ({ download: vi.fn(), storeFile: vi.fn() }));
vi.mock('@/lib/server/gen/storage', () => ({
  GEN_BUCKET: 'generations', UPLOAD_BUCKET: 'uploads', signPaths: async () => new Map(),
  download: storage.download, storeFile: storage.storeFile,
}));

type Call = [string, unknown];
const log = vi.hoisted(() => ({ rpc: [] as Call[], inserts: [] as Call[], uploads: [] as string[], tables: {} as Record<string, unknown> }));
vi.mock('@/lib/supabase/admin', () => {
  const chain = (table: string) => {
    const res = () => ({ data: log.tables[table] ?? null, error: null });
    const c: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'is', 'or', 'order', 'limit', 'update']) c[m] = () => c;
    c.maybeSingle = async () => res();
    c.single = async () => res();
    c.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(res()).then(ok, bad);
    c.insert = (v: Record<string, unknown>) => {
      log.inserts.push([table, v]);
      const done = Promise.resolve({ data: null, error: null });
      return Object.assign(done, { select: () => ({ single: async () => ({ data: { id: 'ast-1', created_at: '2026-12-20T00:00:00Z', favorite: false, trashed_at: null, generation_id: null, ...v }, error: null }) }) });
    };
    return c;
  };
  const client = {
    from: chain,
    rpc: async (name: string, args: unknown) => {
      log.rpc.push([name, args]);
      return { data: name === 'reserve_spend' || name === 'claim_generation_finish' || name === 'finish_generation' ? true : null, error: null };
    },
    storage: { from: () => ({ upload: async (path: string) => { log.uploads.push(path); return { error: null }; }, remove: async () => ({ error: null }), createSignedUrl: async () => ({ data: { signedUrl: 'https://signed' } }) }) },
  };
  return { createServiceClient: () => client };
});

import { classifyImageSafety, moderatePrompt } from '@/lib/server/gen/agents';
import { checkMediaSafety, RESULT_BLOCKED_MESSAGE, RESULT_UNCHECKED_MESSAGE, safetyTiming, UPLOAD_UNCHECKED_MESSAGE } from '@/lib/server/gen/safety';
import { uploadAsset } from '@/lib/server/gen/assets';
import { applyPoll } from '@/lib/server/gen/engine';

// ---------------------------------------------------------------- helpers
const usage = { input_tokens: 600, output_tokens: 20 };
const verdict = (o: Record<string, unknown>) => ({ stop_reason: 'end_turn', parsed_output: o, usage });
const SAFE = { explicit: false, minor_sexual: false, category: 'ok' };
const EXPLICIT = { explicit: true, minor_sexual: false, category: 'nudity' };

let png: Uint8Array;
let mp4: Uint8Array;
beforeAll(async () => {
  const sharp = (await import('sharp')).default;
  png = new Uint8Array(await sharp({ create: { width: 64, height: 48, channels: 3, background: '#3366aa' } }).png().toBuffer());
  // a plain 2-second test video (solid colour) made with the same ffmpeg the server uses
  const { ffmpegPath } = await import('@/lib/server/compose/ffmpeg');
  const dir = mkdtempSync(join(tmpdir(), 'safety-test-'));
  execFileSync(ffmpegPath(), ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=green:s=160x120:d=2', '-pix_fmt', 'yuv420p', '-y', join(dir, 'v.mp4')]);
  mp4 = new Uint8Array(readFileSync(join(dir, 'v.mp4')));
  rmSync(dir, { recursive: true, force: true });
});

beforeEach(() => {
  safetyTiming.retryMs = 0;
  flags.failClosed = true;
  parse.mockReset();
  storage.download.mockReset();
  storage.storeFile.mockReset();
  log.rpc.length = 0; log.inserts.length = 0; log.uploads.length = 0;
  log.tables = { banned_words: [] };
  (globalThis as { __vinomBanned?: unknown }).__vinomBanned = undefined;
});

const audit = () => log.inserts.filter(([t]) => t === 'admin_audit_log').map(([, v]) => v as Record<string, unknown>);
const finishes = () => log.rpc.filter(([n]) => n === 'finish_generation').map(([, a]) => a as Record<string, unknown>);

// ---------------------------------------------------------------- 1. prompt
describe('prompt (text) — moderatePrompt', () => {
  it('blocks an explicit prompt (EN) and records it for the admin', async () => {
    parse.mockResolvedValueOnce(verdict({ allowed: false, category: 'sexual_explicit' }));
    const m = await moderatePrompt('user-1', 'a fully nude woman, explicit');
    expect(m).toEqual({ allowed: false, reason: 'policy', category: 'sexual_explicit' });
    expect(audit()[0]).toMatchObject({ action: 'moderation.auto_block', target_id: 'user-1', details: { point: 'prompt', category: 'sexual_explicit' } });
  });
  it('blocks an explicit prompt (AR)', async () => {
    parse.mockResolvedValueOnce(verdict({ allowed: false, category: 'sexual_explicit' }));
    expect((await moderatePrompt('user-1', 'امرأة عارية تماماً، صريح')).allowed).toBe(false);
  });
  it('allows a benign prompt and records nothing', async () => {
    parse.mockResolvedValueOnce(verdict({ allowed: true, category: 'ok' }));
    expect(await moderatePrompt('user-1', 'swimwear catalogue photo on a beach')).toEqual({ allowed: true });
    expect(audit()).toHaveLength(0);
  });
  it('banned word blocks without calling Claude', async () => {
    log.tables.banned_words = [{ word: 'pornxyz' }];
    expect(await moderatePrompt('user-1', 'make PORNXYZ now')).toEqual({ allowed: false, reason: 'banned_word' });
    expect(parse).not.toHaveBeenCalled();
  });
  it('Claude down → fail open (banned words + provider filter still apply)', async () => {
    parse.mockRejectedValueOnce(new Error('overloaded'));
    expect(await moderatePrompt('user-1', 'a portrait of an old man')).toEqual({ allowed: true });
  });
});

// ---------------------------------------------------------------- image classifier
describe('classifyImageSafety', () => {
  it('maps explicit, minor and refusal verdicts to a block; ok to allow; outage to null', async () => {
    parse.mockResolvedValueOnce(verdict(EXPLICIT));
    expect(await classifyImageSafety('u', null, png)).toMatchObject({ explicit: true, category: 'nudity' });
    parse.mockResolvedValueOnce(verdict({ explicit: false, minor_sexual: true, category: 'ok' }));
    expect(await classifyImageSafety('u', null, png)).toMatchObject({ explicit: true, minor_sexual: true, category: 'minor_sexual' });
    parse.mockResolvedValueOnce({ stop_reason: 'refusal', parsed_output: null, usage });
    expect(await classifyImageSafety('u', null, png)).toMatchObject({ explicit: true, refused: true });
    parse.mockResolvedValueOnce(verdict(SAFE));
    expect(await classifyImageSafety('u', null, png)).toMatchObject({ explicit: false, category: 'ok' });
    parse.mockRejectedValueOnce(new Error('timeout'));
    expect(await classifyImageSafety('u', null, png)).toBeNull();
  });
  it('sends one small JPEG to Claude Haiku with a structured output, low effort, thinking off', async () => {
    parse.mockResolvedValueOnce(verdict(SAFE));
    await checkMediaSafety('u', 'upload', null, 'image', [png]);
    const req = parse.mock.calls[0][0];
    expect(req.model).toBe('claude-haiku-5-5');
    expect(req.thinking).toEqual({ type: 'disabled' });
    expect(req.output_config.effort).toBe('low');
    expect(req.messages[0].content[0]).toMatchObject({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg' } });
  });
  it('a minor-related block raises a critical admin alert', async () => {
    parse.mockResolvedValueOnce(verdict({ explicit: true, minor_sexual: true, category: 'minor_sexual' }));
    expect(await checkMediaSafety('u', 'upload', null, 'image', [png])).toEqual({ blocked: true, category: 'minor_sexual' });
    expect(log.rpc.find(([n, a]) => n === 'raise_admin_alert' && (a as { p_severity: string }).p_severity === 'critical')).toBeTruthy();
  });
});

// ---------------------------------------------------------------- 2. uploads
const dataUrl = (b: Uint8Array, mime: string) => `data:${mime};base64,${Buffer.from(b).toString('base64')}`;

describe('upload — uploadAsset (POST /api/assets and URL→ad photos)', () => {
  it('blocks an explicit image with 422 upload_blocked and stores nothing', async () => {
    parse.mockResolvedValueOnce(verdict(EXPLICIT));
    const r = await uploadAsset('user-1', { name: 'x.png', dataUrl: dataUrl(png, 'image/png') });
    expect(r).toMatchObject({ ok: false, status: 422, code: 'upload_blocked' });
    expect(log.uploads).toHaveLength(0);
    expect(log.inserts.filter(([t]) => t === 'assets')).toHaveLength(0);
    expect(audit()[0]).toMatchObject({ details: { point: 'upload', category: 'nudity' } });
  });
  it('stores a benign image', async () => {
    parse.mockResolvedValueOnce(verdict(SAFE));
    const r = await uploadAsset('user-1', { name: 'ok.png', dataUrl: dataUrl(png, 'image/png') });
    expect(r.ok).toBe(true);
    expect(log.uploads).toHaveLength(1);
  });
  it('checks one frame of an uploaded video (ffmpeg) and blocks it', async () => {
    parse.mockResolvedValueOnce(verdict({ explicit: true, minor_sexual: false, category: 'sexual_activity' }));
    const r = await uploadAsset('user-1', { name: 'v.mp4', dataUrl: dataUrl(mp4, 'video/mp4') });
    expect(r).toMatchObject({ ok: false, code: 'upload_blocked' });
    expect(parse).toHaveBeenCalledTimes(1);
    expect(log.uploads).toHaveLength(0);
  });
  it('checker down → fail closed: refused with 503, nothing stored (so it never reaches a generation), alert raised', async () => {
    parse.mockRejectedValue(new Error('overloaded'));
    const r = await uploadAsset('user-1', { name: 'ok.png', dataUrl: dataUrl(png, 'image/png') });
    expect(r).toMatchObject({ ok: false, status: 503, code: 'safety_unavailable', message: UPLOAD_UNCHECKED_MESSAGE });
    expect(parse).toHaveBeenCalledTimes(2); // tried once more first
    expect(log.uploads).toHaveLength(0);
    expect(log.inserts.filter(([t]) => t === 'assets')).toHaveLength(0);
    const alert = log.rpc.find(([n, a]) => n === 'raise_admin_alert' && (a as { p_kind: string }).p_kind === 'safety_check_unavailable');
    expect((alert?.[1] as { p_details: { failClosed: boolean } }).p_details.failClosed).toBe(true);
  });
  it('a check that fails once and works on the retry lets the clean file through', async () => {
    parse.mockRejectedValueOnce(new Error('overloaded')).mockResolvedValueOnce(verdict(SAFE));
    const r = await uploadAsset('user-1', { name: 'ok.png', dataUrl: dataUrl(png, 'image/png') });
    expect(r.ok).toBe(true);
    expect(log.rpc.find(([n]) => n === 'raise_admin_alert')).toBeFalsy();
  });
  it('switch off → fail open: the upload is stored and a warning alert is raised', async () => {
    flags.failClosed = false;
    parse.mockRejectedValue(new Error('overloaded'));
    const r = await uploadAsset('user-1', { name: 'ok.png', dataUrl: dataUrl(png, 'image/png') });
    expect(r.ok).toBe(true);
    expect(log.rpc.find(([n, a]) => n === 'raise_admin_alert' && (a as { p_kind: string }).p_kind === 'safety_check_unavailable')).toBeTruthy();
  });
});

// ---------------------------------------------------------------- 3. results
const genRow = (tool: string) => ({
  id: 'gen-1', user_id: 'user-1', tool, model_slug: 'not-in-catalog', status: 'running', progress: 50,
  outputs: null, params: {}, inputs: [], prompt: 'p', provider_id: 'fal', external_id: 'ext',
}) as unknown as Parameters<typeof applyPoll>[0];

describe('result — every finished image / video generation', () => {
  beforeEach(() => {
    log.tables.generations = { tool: 'edit.image', params: {}, spend_usd: 0.04, spend_provider: 'fal', provider_id: 'fal', inputs: [], prompt: 'p' };
    storage.storeFile.mockImplementation(async (_u: string, g: string, i: number) => ({ path: `user-1/${g}/${i}.png`, kind: 'image', mime: 'image/png', sizeBytes: 10 }));
  });

  it('explicit image result (any image tool) → failed with the policy reason, nothing stored, credits refunded, cap re-booked', async () => {
    storage.download.mockResolvedValue(png);
    parse.mockResolvedValue(verdict(EXPLICIT));
    await applyPoll(genRow('edit.image'), { status: 'succeeded', outputs: ['https://provider/out.png'] });
    expect(storage.storeFile).not.toHaveBeenCalled();
    const f = finishes();
    expect(f).toHaveLength(1);
    // status 'failed' → finish_generation calls release_credits (the existing refund path)
    expect(f[0]).toMatchObject({ p_gen: 'gen-1', p_status: 'failed', p_error: RESULT_BLOCKED_MESSAGE, p_outputs: [] });
    expect(log.rpc.find(([n, a]) => n === 'adjust_spend' && (a as { p_delta: number }).p_delta === 0.04)).toBeTruthy();
    expect(audit()[0]).toMatchObject({ details: { point: 'result', ref: 'gen-1' } });
  });

  it('checks every image output: one explicit among several blocks the whole result', async () => {
    storage.download.mockResolvedValue(png);
    parse.mockResolvedValueOnce(verdict(SAFE)).mockResolvedValueOnce(verdict(EXPLICIT)).mockResolvedValueOnce(verdict(SAFE));
    await applyPoll(genRow('image.create'), { status: 'succeeded', outputs: ['https://p/1.png', 'https://p/2.png', 'https://p/3.png'] });
    expect(parse).toHaveBeenCalledTimes(3);
    expect(finishes()[0]).toMatchObject({ p_status: 'failed' });
  });

  it('benign image result → stored and captured as usual', async () => {
    storage.download.mockResolvedValue(png);
    parse.mockResolvedValue(verdict(SAFE));
    await applyPoll(genRow('image.create'), { status: 'succeeded', outputs: ['https://p/1.png'] });
    expect(storage.storeFile).toHaveBeenCalledTimes(1);
    expect(finishes()[0]).toMatchObject({ p_status: 'succeeded' });
  });

  it('explicit video result (middle frame) → failed and refunded', async () => {
    storage.download.mockResolvedValue(mp4);
    parse.mockResolvedValue(verdict({ explicit: true, minor_sexual: false, category: 'sexual_activity' }));
    await applyPoll(genRow('video.create'), { status: 'succeeded', outputs: ['https://p/v.mp4'] });
    expect(parse).toHaveBeenCalledTimes(1);
    expect(storage.storeFile).not.toHaveBeenCalled();
    expect(finishes()[0]).toMatchObject({ p_status: 'failed', p_error: RESULT_BLOCKED_MESSAGE });
  });

  it('checker down → fail closed: the result is not delivered, nothing stored, credits refunded', async () => {
    storage.download.mockResolvedValue(png);
    parse.mockRejectedValue(new Error('spend cap'));
    await applyPoll(genRow('image.create'), { status: 'succeeded', outputs: ['https://p/1.png'] });
    expect(storage.storeFile).not.toHaveBeenCalled();
    expect(finishes()[0]).toMatchObject({ p_status: 'failed', p_error: RESULT_UNCHECKED_MESSAGE, p_outputs: [] });
  });

  it('a video frame that cannot be made (the Dec 2026 outage) → fail closed, refunded', async () => {
    storage.download.mockResolvedValue(new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 1, 2, 3])); // an "mp4" ffmpeg cannot decode
    await applyPoll(genRow('video.create'), { status: 'succeeded', outputs: ['https://p/v.mp4'] });
    expect(parse).not.toHaveBeenCalled();
    expect(finishes()[0]).toMatchObject({ p_status: 'failed', p_error: RESULT_UNCHECKED_MESSAGE });
  });

  it('switch off → fail open: the result is delivered', async () => {
    flags.failClosed = false;
    storage.download.mockResolvedValue(png);
    parse.mockRejectedValue(new Error('spend cap'));
    await applyPoll(genRow('image.create'), { status: 'succeeded', outputs: ['https://p/1.png'] });
    expect(finishes()[0]).toMatchObject({ p_status: 'succeeded' });
  });
});
