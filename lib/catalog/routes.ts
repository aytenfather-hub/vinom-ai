/**
 * Which provider runs each model (pure data; seeds the `model_routes` table). The router tries the
 * enabled routes of a model in `priority` order (lowest first) and falls back to the next one when a
 * provider is down, out of balance or refuses the key. Provider model ids are public (no secrets).
 */
export type ProviderId = 'replicate' | 'fal' | 'elevenlabs';

export interface RouteDef {
  model: string;
  provider: ProviderId;
  /** Replicate "owner/name", fal endpoint id, or ElevenLabs model id */
  providerModel: string;
  /** fal: endpoint to use when the request has an input image (image-to-video / edit) */
  providerModelWithImage?: string;
  priority: number;
  /** Replicate community model: resolve its latest version id at run time */
  versioned?: boolean;
}

export const routes: RouteDef[] = [
  // image
  { model: 'flux-schnell', provider: 'replicate', providerModel: 'black-forest-labs/flux-schnell', priority: 0 },
  { model: 'flux-schnell', provider: 'fal', providerModel: 'fal-ai/flux/schnell', priority: 1 },
  { model: 'flux-dev', provider: 'replicate', providerModel: 'black-forest-labs/flux-dev', priority: 0 },
  { model: 'flux-dev', provider: 'fal', providerModel: 'fal-ai/flux/dev', providerModelWithImage: 'fal-ai/flux/dev/image-to-image', priority: 1 },
  { model: 'seedream-4', provider: 'replicate', providerModel: 'bytedance/seedream-4', priority: 0 },
  { model: 'seedream-4', provider: 'fal', providerModel: 'fal-ai/bytedance/seedream/v4/text-to-image', providerModelWithImage: 'fal-ai/bytedance/seedream/v4/edit', priority: 1 },
  { model: 'nano-banana', provider: 'replicate', providerModel: 'google/nano-banana', priority: 0 },
  { model: 'nano-banana', provider: 'fal', providerModel: 'fal-ai/nano-banana', providerModelWithImage: 'fal-ai/nano-banana/edit', priority: 1 },
  { model: 'flux-kontext-pro', provider: 'replicate', providerModel: 'black-forest-labs/flux-kontext-pro', priority: 0 },
  { model: 'flux-kontext-pro', provider: 'fal', providerModel: 'fal-ai/flux-pro/kontext', priority: 1 },
  { model: 'flux-1-1-pro', provider: 'replicate', providerModel: 'black-forest-labs/flux-1.1-pro', priority: 0 },
  { model: 'flux-1-1-pro', provider: 'fal', providerModel: 'fal-ai/flux-pro/v1.1', priority: 1 },
  // video
  { model: 'seedance-1-lite', provider: 'replicate', providerModel: 'bytedance/seedance-1-lite', priority: 0 },
  { model: 'seedance-1-lite', provider: 'fal', providerModel: 'fal-ai/bytedance/seedance/v1/lite/text-to-video', providerModelWithImage: 'fal-ai/bytedance/seedance/v1/lite/image-to-video', priority: 1 },
  { model: 'hailuo-02', provider: 'replicate', providerModel: 'minimax/hailuo-02', priority: 0 },
  { model: 'hailuo-02', provider: 'fal', providerModel: 'fal-ai/minimax/hailuo-02/standard/text-to-video', providerModelWithImage: 'fal-ai/minimax/hailuo-02/standard/image-to-video', priority: 1 },
  { model: 'kling-2-5-turbo', provider: 'replicate', providerModel: 'kwaivgi/kling-v2.5-turbo-pro', priority: 0 },
  { model: 'kling-2-5-turbo', provider: 'fal', providerModel: 'fal-ai/kling-video/v2.5-turbo/pro/text-to-video', providerModelWithImage: 'fal-ai/kling-video/v2.5-turbo/pro/image-to-video', priority: 1 },
  { model: 'seedance-1-pro', provider: 'replicate', providerModel: 'bytedance/seedance-1-pro', priority: 0 },
  { model: 'seedance-1-pro', provider: 'fal', providerModel: 'fal-ai/bytedance/seedance/v1/pro/text-to-video', providerModelWithImage: 'fal-ai/bytedance/seedance/v1/pro/image-to-video', priority: 1 },
  { model: 'veo-3-fast', provider: 'replicate', providerModel: 'google/veo-3-fast', priority: 0 },
  { model: 'veo-3-fast', provider: 'fal', providerModel: 'fal-ai/veo3/fast', providerModelWithImage: 'fal-ai/veo3/fast/image-to-video', priority: 1 },
  { model: 'wan-animate', provider: 'replicate', providerModel: 'wan-video/wan-2.2-animate-animation', priority: 0 },
  // newest generation (Replicate official models, probed 2026-12-19). No fal route yet: fal balance is $0.
  { model: 'nano-banana-3', provider: 'replicate', providerModel: 'google/nano-banana-3', priority: 0 },
  { model: 'flux-3-1', provider: 'replicate', providerModel: 'black-forest-labs/flux-3.1-image', priority: 0 },
  { model: 'kling-image-4', provider: 'replicate', providerModel: 'kwaivgi/kling-v4-image', priority: 0 },
  { model: 'ideogram-4-6', provider: 'replicate', providerModel: 'ideogram-ai/ideogram-4-6', priority: 0 },
  { model: 'gpt-image-2-6', provider: 'replicate', providerModel: 'openai/gpt-image-2.6-flare', priority: 0 },
  { model: 'veo-3-1', provider: 'replicate', providerModel: 'google/veo-3.1', priority: 0 },
  { model: 'veo-3-1-fast', provider: 'replicate', providerModel: 'google/veo-3.1-fast', priority: 0 },
  { model: 'veo-3-1-lite', provider: 'replicate', providerModel: 'google/veo-3.1-lite', priority: 0 },
  { model: 'kling-4-5', provider: 'replicate', providerModel: 'kwaivgi/kling-v4.5-preview', priority: 0 },
  { model: 'omni-1-2', provider: 'replicate', providerModel: 'google/gemini-omni-1.2-flash', priority: 0 },
  { model: 'minimax-h3', provider: 'replicate', providerModel: 'minimax/h3', priority: 0 },
  { model: 'minimax-h3-lite', provider: 'replicate', providerModel: 'minimax/h3-lite', priority: 0 },
  { model: 'happywan', provider: 'replicate', providerModel: 'alibaba/happywan', priority: 0 },
  { model: 'wan-3', provider: 'replicate', providerModel: 'alibaba/wan-3', priority: 0 },
  // fal only — prepared and OFF (fal balance $0). Endpoint ids from fal's model pages; re-checked by the probe.
  { model: 'seedream-5-5', provider: 'fal', providerModel: 'bytedance/seedream/v5.5/text-to-image', providerModelWithImage: 'bytedance/seedream/v5.5/edit', priority: 0 },
  { model: 'muse-image-2', provider: 'fal', providerModel: 'meta/muse-image-2', providerModelWithImage: 'meta/muse-image-2/edit', priority: 0 },
  { model: 'seedance-2-6', provider: 'fal', providerModel: 'bytedance/seedance-2.6/text-to-video', providerModelWithImage: 'bytedance/seedance-2.6/image-to-video', priority: 0 },
  { model: 'grok-imagine-1-5', provider: 'fal', providerModel: 'xai/grok-imagine-video/v1.5/text-to-video', providerModelWithImage: 'xai/grok-imagine-video/v1.5/image-to-video', priority: 0 },
  { model: 'grok-imagine-1-5-lite', provider: 'fal', providerModel: 'xai/grok-imagine-video/v1.5/lite/text-to-video', providerModelWithImage: 'xai/grok-imagine-video/v1.5/lite/image-to-video', priority: 0 },
  { model: 'muse-video-2', provider: 'fal', providerModel: 'meta/muse-video-2/text-to-video', providerModelWithImage: 'meta/muse-video-2/image-to-video', priority: 0 },
  { model: 'magi-2', provider: 'fal', providerModel: 'sand-ai/magi-2/text-to-video', providerModelWithImage: 'sand-ai/magi-2/image-to-video', priority: 0 },
  // audio
  { model: 'eleven-flash-v2-5', provider: 'elevenlabs', providerModel: 'eleven_flash_v2_5', priority: 0 },
  { model: 'eleven-v3', provider: 'elevenlabs', providerModel: 'eleven_v3', priority: 0 },
  { model: 'eleven-sfx', provider: 'elevenlabs', providerModel: 'sound-generation', priority: 0 },
  { model: 'eleven-music', provider: 'elevenlabs', providerModel: 'music_v1', priority: 0 },
  { model: 'eleven-scribe', provider: 'elevenlabs', providerModel: 'scribe_v2', priority: 0 },
  { model: 'kling-lip-sync', provider: 'replicate', providerModel: 'kwaivgi/kling-lip-sync', priority: 0 },
  { model: 'minimax-music-2-6', provider: 'replicate', providerModel: 'minimax/music-2.6', priority: 0 },
  // utility (edit tools)
  { model: 'real-esrgan', provider: 'replicate', providerModel: 'nightmareai/real-esrgan', priority: 0, versioned: true },
  { model: 'bg-remover', provider: 'replicate', providerModel: '851-labs/background-remover', priority: 0, versioned: true },
  { model: 'flux-fill-pro', provider: 'replicate', providerModel: 'black-forest-labs/flux-fill-pro', priority: 0 },
  { model: 'bria-expand', provider: 'replicate', providerModel: 'bria/expand-image', priority: 0 },
  { model: 'iclight-v2', provider: 'fal', providerModel: 'fal-ai/iclight-v2', priority: 0 },
  { model: 'topaz-video-upscale', provider: 'fal', providerModel: 'fal-ai/topaz/upscale/video', priority: 0 },
];
