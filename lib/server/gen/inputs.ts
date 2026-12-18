/**
 * VINOM AI — per-model input mapping (pure: no network, no secrets; unit-tested).
 *
 * Our studios send one shape (prompt, aspectRatio, resolution, duration, numImages, reference images).
 * Each provider names these differently per model; this file is the only place that knows those names.
 * Provider parameter names follow each model's published API schema; when a provider renames one,
 * the request fails as `invalid_input` and the admin sees it in Generations.
 */
import type { GenRequest, Route } from './types';

const str = (v: unknown, d: string) => (typeof v === 'string' && v ? v : d);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** How many images one request may ask for, per model (the quote multiplies by this). */
export const MAX_IMAGES: Record<string, number> = { 'flux-schnell': 4, 'flux-dev': 4 };
export const maxImagesFor = (model: string) => MAX_IMAGES[model] ?? 1;

/** Models that need a reference image (image-to-image only). */
export const NEEDS_IMAGE = new Set(['flux-kontext-pro', 'real-esrgan', 'bg-remover']);

const FLUX_RATIOS = new Set(['1:1', '16:9', '21:9', '3:2', '2:3', '4:5', '5:4', '3:4', '4:3', '9:16', '9:21']);
const VIDEO_RATIOS = new Set(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']);

export function aspect(req: GenRequest, allowed: Set<string>, fallback: string) {
  const r = str(req.params.aspectRatio, fallback);
  return allowed.has(r) ? r : fallback;
}

const firstImage = (req: GenRequest) => req.inputs.find((i) => i.kind === 'image')?.url;
const images = (req: GenRequest) => req.inputs.filter((i) => i.kind === 'image').map((i) => i.url);

/** Replicate: the `input` object for /predictions. */
export function replicateInput(route: Route, req: GenRequest): Record<string, unknown> {
  const p = req.params;
  const img = firstImage(req);
  switch (req.model) {
    case 'flux-schnell':
      return {
        prompt: req.prompt,
        aspect_ratio: aspect(req, FLUX_RATIOS, '1:1'),
        num_outputs: Math.min(4, Math.max(1, num(p.numImages, 1))),
        output_format: 'webp',
        output_quality: 90,
        go_fast: true,
      };
    case 'flux-dev':
      return {
        prompt: req.prompt,
        aspect_ratio: aspect(req, FLUX_RATIOS, '1:1'),
        num_outputs: Math.min(4, Math.max(1, num(p.numImages, 1))),
        output_format: 'webp',
        output_quality: 90,
        ...(img ? { image: img, prompt_strength: 0.8 } : {}),
      };
    case 'flux-1-1-pro':
      return { prompt: req.prompt, aspect_ratio: aspect(req, FLUX_RATIOS, '1:1'), output_format: 'webp', output_quality: 90, ...(img ? { image_prompt: img } : {}) };
    case 'flux-kontext-pro':
      return { prompt: req.prompt, input_image: img, aspect_ratio: 'match_input_image', output_format: 'png' };
    case 'seedream-4':
      return {
        prompt: req.prompt,
        size: str(p.resolution, '1K'),
        aspect_ratio: img ? 'match_input_image' : aspect(req, FLUX_RATIOS, '1:1'),
        max_images: 1,
        sequential_image_generation: 'disabled',
        ...(images(req).length ? { image_input: images(req).slice(0, 10) } : {}),
      };
    case 'nano-banana':
      return {
        prompt: req.prompt,
        aspect_ratio: img ? 'match_input_image' : aspect(req, FLUX_RATIOS, '1:1'),
        output_format: 'png',
        ...(images(req).length ? { image_input: images(req).slice(0, 3) } : {}),
      };
    case 'seedance-1-lite':
    case 'seedance-1-pro':
      return {
        prompt: req.prompt,
        duration: num(p.duration, 5),
        resolution: str(p.resolution, '480p'),
        aspect_ratio: aspect(req, VIDEO_RATIOS, '16:9'),
        fps: 24,
        camera_fixed: false,
        ...(img ? { image: img } : {}),
      };
    case 'hailuo-02':
      return {
        prompt: req.prompt,
        duration: num(p.duration, 6) >= 10 ? 10 : 6,
        resolution: str(p.resolution, '720p') === '1080p' ? '1080p' : '768p',
        prompt_optimizer: false,
        ...(img ? { first_frame_image: img } : {}),
      };
    case 'kling-2-5-turbo':
      return {
        prompt: req.prompt,
        duration: num(p.duration, 5) >= 10 ? 10 : 5,
        aspect_ratio: aspect(req, new Set(['16:9', '9:16', '1:1']), '16:9'),
        ...(req.negativePrompt ? { negative_prompt: req.negativePrompt } : {}),
        ...(img ? { start_image: img } : {}),
      };
    case 'veo-3-fast':
      return {
        prompt: req.prompt,
        aspect_ratio: aspect(req, new Set(['16:9', '9:16']), '16:9'),
        resolution: str(p.resolution, '720p') === '1080p' ? '1080p' : '720p',
        generate_audio: true,
        ...(req.negativePrompt ? { negative_prompt: req.negativePrompt } : {}),
        ...(img ? { image: img } : {}),
      };
    case 'real-esrgan':
      return { image: img, scale: num(p.scale, 2) >= 4 ? 4 : 2, face_enhance: false };
    case 'bg-remover':
      return { image: img, format: 'png' };
    default:
      throw new Error(`no replicate mapping for ${route.model}`);
  }
}

const FAL_SIZE: Record<string, string> = {
  '1:1': 'square_hd',
  '4:3': 'landscape_4_3',
  '16:9': 'landscape_16_9',
  '3:4': 'portrait_4_3',
  '9:16': 'portrait_16_9',
};

/** fal: endpoint (text or image variant) + the request body. */
export function falInput(route: Route, req: GenRequest): { endpoint: string; input: Record<string, unknown> } {
  const p = req.params;
  const img = firstImage(req);
  const endpoint = img && route.providerModelWithImage ? route.providerModelWithImage : route.providerModel;
  const ratio = str(p.aspectRatio, '1:1');
  switch (req.kind) {
    case 'image':
      return {
        endpoint,
        input: {
          prompt: req.prompt,
          ...(req.model.startsWith('flux') ? { image_size: FAL_SIZE[ratio] ?? 'square_hd' } : { aspect_ratio: ratio }),
          num_images: Math.min(maxImagesFor(req.model), Math.max(1, num(p.numImages, 1))),
          enable_safety_checker: true,
          output_format: 'png',
          ...(img ? (route.providerModelWithImage?.includes('edit') ? { image_urls: images(req).slice(0, 3) } : { image_url: img }) : {}),
        },
      };
    case 'video':
      return {
        endpoint,
        input: {
          prompt: req.prompt,
          duration: String(num(p.duration, 5)),
          resolution: str(p.resolution, '720p'),
          aspect_ratio: aspect(req, VIDEO_RATIOS, '16:9'),
          ...(req.negativePrompt ? { negative_prompt: req.negativePrompt } : {}),
          ...(img ? { image_url: img } : {}),
        },
      };
    default:
      throw new Error(`no fal mapping for ${req.kind}`);
  }
}

/** Every media URL in a provider result, in order (Replicate output, fal images/video/audio). */
export function extractUrls(out: unknown): string[] {
  if (!out) return [];
  if (typeof out === 'string') return /^https?:\/\//.test(out) ? [out] : [];
  if (Array.isArray(out)) return out.flatMap(extractUrls);
  if (typeof out === 'object') {
    const o = out as Record<string, unknown>;
    if (typeof o.url === 'string') return extractUrls(o.url);
    for (const k of ['images', 'image', 'video', 'videos', 'audio', 'audio_file', 'output']) if (k in o) return extractUrls(o[k]);
  }
  return [];
}
