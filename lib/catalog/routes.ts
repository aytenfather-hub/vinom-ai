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
  // audio
  { model: 'eleven-flash-v2-5', provider: 'elevenlabs', providerModel: 'eleven_flash_v2_5', priority: 0 },
  { model: 'eleven-v3', provider: 'elevenlabs', providerModel: 'eleven_v3', priority: 0 },
  { model: 'eleven-sfx', provider: 'elevenlabs', providerModel: 'sound-generation', priority: 0 },
  { model: 'eleven-music', provider: 'elevenlabs', providerModel: 'music_v1', priority: 0 },
  // utility (edit tools)
  { model: 'real-esrgan', provider: 'replicate', providerModel: 'nightmareai/real-esrgan', priority: 0, versioned: true },
  { model: 'bg-remover', provider: 'replicate', providerModel: '851-labs/background-remover', priority: 0, versioned: true },
];
