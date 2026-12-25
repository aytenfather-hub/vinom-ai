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
export const MAX_IMAGES: Record<string, number> = { 'flux-schnell': 4, 'flux-dev': 4, 'kling-image-4': 4 };
export const maxImagesFor = (model: string) => MAX_IMAGES[model] ?? 1;

/** Models that need a reference image (image-to-image only). */
export const NEEDS_IMAGE = new Set(['flux-kontext-pro', 'real-esrgan', 'bg-remover']);

const FLUX_RATIOS = new Set(['1:1', '16:9', '21:9', '3:2', '2:3', '4:5', '5:4', '3:4', '4:3', '9:16', '9:21']);
const VIDEO_RATIOS = new Set(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']);
// provider enums (Replicate schema, Dec 2026) where they differ from FLUX_RATIOS: a ratio a model does not take
// would be rejected by the provider and the generation would fail, so it is never sent
const FLUX11_RATIOS = new Set(['1:1', '16:9', '3:2', '2:3', '4:5', '5:4', '9:16', '3:4', '4:3']);
const SEEDREAM4_RATIOS = new Set(['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9']);
const KONTEXT_RATIOS = new Set(['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '4:5', '5:4', '21:9', '9:21']);

export function aspect(req: GenRequest, allowed: Set<string>, fallback: string) {
  const r = str(req.params.aspectRatio, fallback);
  return allowed.has(r) ? r : fallback;
}

/** With a reference image and no size asked for, the output follows the reference; a size the user picked always wins. */
const followRef = (req: GenRequest, img: string | undefined) => !!img && !str(req.params.aspectRatio, '');
const firstImage = (req: GenRequest) => req.inputs.find((i) => i.kind === 'image')?.url;
const images = (req: GenRequest) => req.inputs.filter((i) => i.kind === 'image').map((i) => i.url);

const isElement = (l?: string) => !!l && /^element\d$/.test(l);
/** Video start frame: the input labelled `start`, else the first image that is not an end frame or an @element. */
export const startFrame = (req: GenRequest) =>
  (req.inputs.find((i) => i.kind === 'image' && i.label === 'start') ?? req.inputs.find((i) => i.kind === 'image' && i.label !== 'end' && !isElement(i.label)))?.url;
export const endFrame = (req: GenRequest) => req.inputs.find((i) => i.kind === 'image' && i.label === 'end')?.url;
/** @element reference images (characters, products, style) */
export const elementImages = (req: GenRequest) => req.inputs.filter((i) => i.kind === 'image' && isElement(i.label)).map((i) => i.url);
const opt = (k: string, v: unknown) => (v === undefined || v === null || (Array.isArray(v) && !v.length) ? {} : { [k]: v });
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

const VEO_RATIOS = new Set(['16:9', '9:16']);
const NB3_RATIOS = new Set(['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9']);
const FLUX3_RATIOS = new Set(['21:9', '16:9', '3:2', '4:3', '5:4', '1:1', '4:5', '3:4', '2:3', '9:16']);
const KLING_IMG_RATIOS = new Set(['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9']);
const GPT_RATIOS = new Set(['1:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16']);
/** Ideogram 4.6 takes exact sizes; these are its published sizes for each ratio at 2K and 4K. */
const IDEO_SIZE: Record<string, Record<string, string>> = {
  '2K': { '1:1': '2048x2048', '16:9': '2560x1440', '9:16': '1440x2560', '4:3': '2304x1728', '3:4': '1728x2304', '3:2': '2496x1664', '2:3': '1664x2496', '5:4': '2240x1792', '4:5': '1792x2240' },
  '4K': { '1:1': '4096x4096', '16:9': '5120x2880', '9:16': '2880x5120', '4:3': '4608x3456', '3:4': '3456x4608', '3:2': '4992x3328', '2:3': '3328x4992', '5:4': '4480x3584', '4:5': '3584x4480' },
};
const H3_RES: Record<string, string> = { '480p': '480P', '768p': '768P', '2K': '2K' };

/** Replicate: the `input` object for /predictions. */
export function replicateInput(route: Route, req: GenRequest): Record<string, unknown> {
  const p = req.params;
  const img = firstImage(req);
  switch (req.model) {
    case 'kling-lip-sync':
      // official schema: video_url (.mp4/.mov, 2–10 s, 720p–1080p, < 100 MB) + audio_file (.mp3/.wav/.m4a/.aac, < 5 MB)
      return { video_url: req.inputs.find((i) => i.kind === 'video')?.url, audio_file: req.inputs.find((i) => i.kind === 'audio')?.url };
    case 'minimax-music-2-6': {
      const instrumental = p.instrumental === true;
      return {
        prompt: req.prompt.slice(0, 2000),
        ...(instrumental ? { is_instrumental: true } : { lyrics: String(p.lyrics ?? '').slice(0, 3500) }),
        output_format: 'mp3',
        sample_rate: 44100,
        bitrate: 256000,
      };
    }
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
      return { prompt: req.prompt, aspect_ratio: aspect(req, FLUX11_RATIOS, '1:1'), output_format: 'webp', output_quality: 90, ...(img ? { image_prompt: img } : {}) };
    case 'flux-kontext-pro':
      // the size the user picked; none picked → the same shape as the input photo
      return { prompt: req.prompt, input_image: img, aspect_ratio: str(req.params.aspectRatio, '') ? aspect(req, KONTEXT_RATIOS, 'match_input_image') : 'match_input_image', output_format: 'png' };
    case 'seedream-4':
      return {
        prompt: req.prompt,
        size: str(p.resolution, '1K'),
        aspect_ratio: followRef(req, img) ? 'match_input_image' : aspect(req, SEEDREAM4_RATIOS, '1:1'),
        max_images: 1,
        sequential_image_generation: 'disabled',
        ...(images(req).length ? { image_input: images(req).slice(0, 10) } : {}),
      };
    case 'nano-banana':
      return {
        prompt: req.prompt,
        aspect_ratio: followRef(req, img) ? 'match_input_image' : aspect(req, FLUX_RATIOS, '1:1'),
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
    // ---------------------------------------------------------------- newest generation (schemas probed 2026-12-19)
    case 'nano-banana-3':
      return {
        prompt: req.prompt,
        resolution: str(p.resolution, '1K'),
        aspect_ratio: followRef(req, img) ? 'match_input_image' : aspect(req, NB3_RATIOS, '1:1'), // the picked size wins over the reference's shape
        output_format: 'png',
        ...opt('image_input', images(req).slice(0, 10)),
      };
    case 'flux-3-1':
      return {
        prompt: req.prompt,
        mode: 'quality',
        resolution: str(p.resolution, '1K').toLowerCase(),
        aspect_ratio: followRef(req, img) ? 'match_first_image' : aspect(req, FLUX3_RATIOS, '1:1'),
        output_format: 'webp',
        output_quality: 95,
        ...opt('images', images(req).slice(0, 10)),
      };
    case 'kling-image-4':
      return {
        prompt: req.prompt,
        resolution: str(p.resolution, '2K').toLowerCase(),
        aspect_ratio: aspect(req, KLING_IMG_RATIOS, img ? 'auto' : '1:1'),
        result_type: 'single',
        num_images: Math.min(4, Math.max(1, num(p.numImages, 1))),
        ...opt('reference_images', images(req).slice(0, 10)),
      };
    case 'ideogram-4-6': {
      const res = str(p.resolution, '2K') === '4K' ? '4K' : '2K';
      // with source images: keep the 2K / 4K that was paid for ('source' would return the input's own, smaller size)
      const size = img ? (res === '4K' ? 'auto_4k' : 'auto_2k') : IDEO_SIZE[res][str(p.aspectRatio, '1:1')] ?? IDEO_SIZE[res]['1:1'];
      return { prompt: req.prompt, quality: 'medium', size, num_images: 1, ...opt('images', images(req).slice(0, 5)) };
    }
    case 'gpt-image-2-6':
      // never send an API key: Replicate runs it on its own OpenAI access (probe: openai_api_key is optional)
      return {
        prompt: req.prompt,
        quality: 'medium',
        aspect_ratio: aspect(req, GPT_RATIOS, '1:1'),
        number_of_images: 1,
        output_format: 'webp',
        moderation: 'auto',
        ...opt('input_images', images(req).slice(0, 10)),
      };
    case 'veo-3-1':
    case 'veo-3-1-fast':
    case 'veo-3-1-lite': {
      const start = startFrame(req);
      const end = start ? endFrame(req) : undefined;
      const duration = [4, 6, 8].includes(num(p.duration, 8)) ? num(p.duration, 8) : 8;
      const refs = req.model === 'veo-3-1' && duration === 8 && !end ? elementImages(req).slice(0, 3) : [];
      return {
        prompt: req.prompt,
        aspect_ratio: aspect(req, VEO_RATIOS, '16:9'),
        resolution: str(p.resolution, '720p') === '1080p' ? '1080p' : '720p',
        duration,
        ...(req.model === 'veo-3-1-lite' ? {} : { generate_audio: bool(p.sound, false) }),
        ...opt('negative_prompt', req.negativePrompt),
        ...opt('image', start),
        ...opt('last_frame', end),
        ...opt('reference_images', refs),
      };
    }
    case 'kling-4-5': {
      const start = startFrame(req);
      return {
        prompt: req.prompt,
        duration: num(p.duration, 5),
        resolution: str(p.resolution, '480p') === '1080p' ? '1080p' : '480p',
        aspect_ratio: aspect(req, new Set(['16:9', '9:16', '1:1', '21:9']), '16:9'),
        ...opt('start_image', start),
        ...opt('end_image', start ? endFrame(req) : undefined),
      };
    }
    case 'omni-1-2': {
      const start = startFrame(req);
      const r = str(p.resolution, '720p');
      return {
        prompt: req.prompt,
        duration: num(p.duration, 5),
        resolution: r === '4K' ? '4k' : r === '1080p' ? '1080p' : '720p',
        aspect_ratio: aspect(req, VEO_RATIOS, '16:9'),
        ...opt('image', start),
        ...opt('last_frame', start && num(p.duration, 5) <= 10 ? endFrame(req) : undefined),
        ...opt('reference_images', elementImages(req).slice(0, 6)),
      };
    }
    case 'minimax-h3':
    case 'minimax-h3-lite': {
      const start = startFrame(req);
      const fallback = req.model === 'minimax-h3' ? '768P' : '480P';
      return {
        prompt: req.prompt,
        duration: num(p.duration, 5),
        resolution: H3_RES[str(p.resolution, '')] ?? fallback,
        ratio: start && req.model === 'minimax-h3' ? 'adaptive' : aspect(req, new Set(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']), '16:9'),
        ...opt('first_frame_image', start),
        ...opt('last_frame_image', start ? endFrame(req) : undefined),
        ...opt('reference_image_urls', elementImages(req).slice(0, 9)),
      };
    }
    case 'happywan': {
      const start = startFrame(req);
      const end = start ? endFrame(req) : undefined;
      return {
        prompt: req.prompt,
        duration: num(p.duration, 5),
        resolution: str(p.resolution, '720p'),
        aspect_ratio: start ? 'adaptive' : aspect(req, new Set(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']), '16:9'),
        generate_audio: bool(p.sound, false),
        // frames and reference images cannot be combined (provider rule): frames win
        ...(start ? { first_frame_image: start, ...opt('last_frame_image', end) } : opt('reference_images', elementImages(req).slice(0, 10))),
      };
    }
    case 'wan-3':
      return {
        prompt: req.prompt,
        duration: num(p.duration, 5),
        resolution: str(p.resolution, '720p'),
        aspect_ratio: aspect(req, new Set(['16:9', '9:16', '1:1', '4:3', '3:4']), '16:9'),
        ...opt('negative_prompt', req.negativePrompt),
        ...opt('image', startFrame(req)),
      };
    case 'wan-animate':
      // motion transfer: the character image re-performs the motion clip (schema probed 2026-12-20)
      return {
        video: req.inputs.find((i) => i.kind === 'video')?.url,
        character_image: img,
        resolution: '720',
        go_fast: true,
        merge_audio: true,
        frames_per_second: 24,
      };
    case 'flux-fill-pro': {
      // inpaint: white in the mask is repainted from the prompt (mask rendered by the server at the image's size)
      const mask = req.inputs.find((i) => i.label === 'mask')?.url;
      return {
        image: req.inputs.find((i) => i.kind === 'image' && i.label !== 'mask')?.url,
        mask,
        prompt: req.prompt || 'clean, natural fill that matches the surroundings',
        output_format: 'png',
        safety_tolerance: 2,
      };
    }
    case 'bria-expand':
      // outpaint, canvas mode: canvas / image size / location computed by the server from the source size
      return {
        image: img,
        aspect_ratio: 'none',
        canvas_size: p.canvas,
        original_image_size: p.imageSize,
        original_image_location: p.imageLocation,
        ...opt('prompt', req.prompt || undefined),
      };
    case 'real-esrgan':
      return { image: img, scale: num(p.scale, 2) >= 4 ? 4 : 2, face_enhance: bool(p.faceEnhance, false) };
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
  if (req.model === 'topaz-video-upscale') {
    const video = req.inputs.find((x) => x.kind === 'video')?.url;
    if (!video) throw new Error('topaz-video-upscale needs a video');
    // H.264 so every browser plays the result; Proteus is Topaz's general model
    return { endpoint, input: { video_url: video, upscale_factor: Math.min(4, Math.max(1, num(p.upscaleFactor, 2))), model: 'Proteus', H264_output: true, ...(bool(p.denoise, false) ? { noise: 0.4 } : {}) } };
  }
  switch (req.kind) {
    case 'image':
      return {
        endpoint,
        input: {
          prompt: req.prompt,
          // an edit with no size picked keeps the photo's own shape (the endpoint follows the input)
          ...(req.model.startsWith('flux') ? { image_size: FAL_SIZE[ratio] ?? 'square_hd' } : img && p.aspectRatio === undefined ? {} : { aspect_ratio: ratio }),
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

/** The light side from the pad position: the edge it is nearest to, or none when it sits near the middle. */
export function lightSide(x: number, y: number): 'None' | 'Left' | 'Right' | 'Top' | 'Bottom' {
  const dx = x - 0.5;
  const dy = y - 0.5;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.15) return 'None';
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'Left' : 'Right';
  return dy < 0 ? 'Top' : 'Bottom';
}
/** Relight as an identity-keeping edit: where the light comes from, its colour and strength, then what must not change. */
export function relightEditPrompt(userText: string, p: Record<string, unknown>): string {
  const k = num(p.temperature, 5600);
  const tone = k <= 3600 ? 'warm golden tungsten' : k <= 4800 ? 'warm soft sunlight' : k <= 6400 ? 'neutral natural daylight' : k <= 7600 ? 'cool soft daylight' : 'cool blue';
  const power = num(p.intensity, 60);
  const strength = power >= 75 ? 'strong, dramatic' : power >= 40 ? 'clear' : 'gentle, subtle';
  const side = lightSide(num(p.lightX, 0.5), num(p.lightY, 0.5));
  const from = side === 'None' ? 'from the front' : side === 'Top' ? 'from above' : side === 'Bottom' ? 'from below' : `from the ${side.toLowerCase()} side`;
  return [
    `Relight this photo with ${strength} ${tone} light coming ${from}, with natural matching shadows and highlights.`,
    userText.trim() ? `Lighting mood: ${userText.trim().replace(/["«»]/g, '')}.` : '',
    'Keep every person, face, pose, clothing, object, background and the composition exactly the same; change only the lighting.',
  ].filter(Boolean).join(' ');
}
