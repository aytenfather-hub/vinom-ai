import 'server-only';
import type { GenerationProvider, JobInput, JobStatus } from './types';
import type { MediaOutput } from '@/lib/types';
import { getModel } from '@/lib/catalog/models';
import { pickAudio, pickImage, pickVideo } from '@/lib/samples';

interface MockJob {
  input: JobInput;
  submittedAt: number;
  queueMs: number;
  runMs: number;
  willFail: boolean;
  canceled: boolean;
}

const g = globalThis as unknown as { __vinomMockJobs?: Map<string, MockJob> };
const jobs = (g.__vinomMockJobs ??= new Map());

/** Failure rate for the demo (5%). Tests can force it with VINOM_MOCK_FAIL=always|never or a prompt containing "[fail]". */
const FAIL_RATE = 0.05;

function outputsFor(input: JobInput): MediaOutput[] {
  const id = input.generationId;
  const ratio = String(input.params.aspectRatio ?? '16:9');
  const kind = input.tool.split('.')[0];
  const model = getModel(input.model);
  const isAudio = kind === 'audio' || model?.kind === 'audio';
  const isVideo = !isAudio && (['video', 'mstudio', 'film'].includes(kind) || model?.kind === 'video' || input.tool === 'edit.video' || input.tool === 'apps.run' && input.params.kind === 'video');
  if (isAudio) {
    const n = Number(input.params.variations ?? 1);
    const k = input.tool === 'audio.music' ? 'music' : input.tool === 'audio.sfx' ? 'sfx' : 'voice';
    return Array.from({ length: n }, (_, i) => {
      const a = pickAudio(k, `${id}_${i}`);
      return { id: `${id}_o${i}`, kind: 'audio', url: a.file, durationSec: Number(input.params.duration ?? a.duration) };
    });
  }
  if (isVideo) {
    const v = pickVideo(ratio, id);
    return [{ id: `${id}_o0`, kind: 'video', url: v.file, thumbUrl: v.poster, width: v.width, height: v.height, durationSec: Number(input.params.duration ?? v.duration), hasAudio: Boolean(input.params.sound) }];
  }
  const n = Number(input.params.numImages ?? input.params.outputs ?? 1);
  return Array.from({ length: n }, (_, i) => {
    const im = pickImage(ratio, `${id}_${i}`);
    return { id: `${id}_o${i}`, kind: 'image', url: im.file, thumbUrl: im.file, width: im.width, height: im.height };
  });
}

export class MockProvider implements GenerationProvider {
  id = 'mock';

  async submit(input: JobInput) {
    const model = getModel(input.model);
    const base = (model?.speedSec ?? 6) * 1000;
    const dur = Number(input.params.duration ?? 0);
    const runMs = Math.min(25_000, base + dur * 250 + Math.random() * 2000);
    const forced = process.env.VINOM_MOCK_FAIL;
    const willFail = forced === 'always' || input.prompt.includes('[fail]') ? true : forced === 'never' ? false : Math.random() < FAIL_RATE;
    const externalId = `mock_${input.generationId}`;
    jobs.set(externalId, {
      input,
      submittedAt: Date.now(),
      queueMs: input.priority === 'boost' ? 300 : 1200 + Math.random() * 1500,
      runMs,
      willFail,
      canceled: false,
    });
    return { externalId };
  }

  async status(externalId: string): Promise<JobStatus> {
    const job = jobs.get(externalId);
    if (!job) return { status: 'failed', progress: 0, error: 'Job not found (server restarted)' };
    if (job.canceled) return { status: 'canceled', progress: 0 };
    const elapsed = Date.now() - job.submittedAt;
    if (elapsed < job.queueMs) return { status: 'queued', progress: 0, etaSec: Math.ceil((job.queueMs + job.runMs - elapsed) / 1000) };
    const runElapsed = elapsed - job.queueMs;
    const p = Math.min(1, runElapsed / job.runMs);
    if (job.willFail && p >= 0.6) return { status: 'failed', progress: 60, error: 'The model could not complete this request (demo failure).' };
    if (p < 1) {
      // ease-out progress so it feels natural
      const eased = Math.round((1 - Math.pow(1 - p, 1.6)) * 99);
      return { status: 'running', progress: eased, etaSec: Math.ceil((job.runMs - runElapsed) / 1000) };
    }
    return { status: 'succeeded', progress: 100, etaSec: 0, outputs: outputsFor(job.input) };
  }

  async cancel(externalId: string) {
    const job = jobs.get(externalId);
    if (job) job.canceled = true;
  }
}
