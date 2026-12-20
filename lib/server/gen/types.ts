/**
 * VINOM AI — provider layer types (server only, no secrets here).
 *
 * One request shape for every provider. Each adapter (Replicate, fal, ElevenLabs) turns it into its own API call.
 * Errors are classified so the router knows whether to try the next provider (provider-level trouble)
 * or to stop and refund (the request itself is invalid / refused by the model's safety filter).
 */

export type ProviderId = 'replicate' | 'fal' | 'elevenlabs';
export type MediaKind = 'image' | 'video' | 'audio';

/** What the user asked for, already validated and priced. */
export interface GenRequest {
  generationId: string;
  tool: string; // image.create | video.create | audio.tts | audio.sfx | audio.music | edit.image
  model: string; // VINOM slug, e.g. flux-schnell
  kind: MediaKind;
  prompt: string;
  negativePrompt?: string;
  params: Record<string, unknown>;
  /** reference media, already turned into short-lived signed URLs the provider can fetch */
  /** `label`: start / end frame, element1-9 (@mentions) — what the studio set; adapters map them to provider fields */
  inputs: { kind: MediaKind; url: string; label?: string }[];
}

/** A route row from `model_routes` (+ provider health). */
export interface Route {
  model: string;
  provider: ProviderId;
  providerModel: string;
  providerModelWithImage: string | null;
  priority: number;
  versioned: boolean;
}

/** Async job accepted by the provider. */
export interface Submitted {
  mode: 'async';
  externalId: string;
  providerModel: string;
  /** what we need later to poll / cancel (fal status_url etc.) — never a secret */
  meta: Record<string, unknown>;
}
/** Synchronous result (ElevenLabs): the bytes are already here. */
export interface Completed {
  mode: 'sync';
  externalId: string;
  providerModel: string;
  meta: Record<string, unknown>;
  files: { bytes: Uint8Array; mime: string }[];
  /** speech-to-text: timed subtitle lines instead of files */
  cues?: import('@/lib/subtitles/cues').Cue[];
  /** provider credits the call actually used, when the provider reports them (ElevenLabs `character-cost`) */
  credits?: number;
}
export type SubmitResult = Submitted | Completed;

export interface PollResult {
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';
  progress?: number;
  /** output URLs on the provider's CDN (we copy them to our private bucket) */
  outputs?: string[];
  error?: string;
  /** what the provider says it billed, when it says so */
  actualUsd?: number;
}

export type ProviderErrorKind =
  | 'not_configured' // key missing on this server
  | 'unauthorized' // key refused / no permission
  | 'no_balance' // out of credit / quota
  | 'rate_limited'
  | 'unavailable' // 5xx, timeout, network
  | 'invalid_input' // the request is wrong for this model (no point trying another provider)
  | 'content_refused'; // the model's safety filter refused the prompt or image

export class ProviderError extends Error {
  constructor(
    public kind: ProviderErrorKind,
    public provider: ProviderId,
    message: string,
    public status?: number,
    /** a throttle that names its own wait (Replicate: "resets in ~9s"): retry after this, no long cooldown */
    public retryAfterSec?: number,
  ) {
    super(message);
  }
  /** provider-level trouble → put the provider on cooldown and try the next route */
  get fallback() {
    return this.kind === 'not_configured' || this.kind === 'unauthorized' || this.kind === 'no_balance' || this.kind === 'rate_limited' || this.kind === 'unavailable';
  }
  /** seconds the router skips this provider after the error */
  get cooldownSec() {
    switch (this.kind) {
      case 'no_balance':
      case 'unauthorized':
        return 30 * 60;
      case 'rate_limited':
        return this.retryAfterSec ? Math.min(60, Math.max(5, this.retryAfterSec)) : 60;
      case 'unavailable':
        return 3 * 60;
      default:
        return 0;
    }
  }
}

/** Map an HTTP status + body text to an error kind (shared by the adapters). */
export function classifyHttp(provider: ProviderId, status: number, body: string): ProviderError {
  const text = body.slice(0, 400);
  const low = text.toLowerCase();
  if (status === 401 || status === 403) {
    if (/balance|credit|quota|billing|payment|exhausted/.test(low)) return new ProviderError('no_balance', provider, text, status);
    // the key works but lacks one feature (e.g. ElevenLabs speech_to_text): fail this job only — no provider-wide cooldown
    if (/missing_permissions|missing the permission/.test(low)) return new ProviderError('invalid_input', provider, `permission: ${text}`, status);
    return new ProviderError('unauthorized', provider, text, status);
  }
  if (status === 402) return new ProviderError('no_balance', provider, text, status);
  if (status === 429) {
    // a throttle is not an empty account: Replicate slows (burst 1) under $5 of credit but still runs jobs
    const wait = /retry_after"?\s*:\s*(\d+)|resets in ~?(\d+)\s*s/.exec(low);
    if (/throttled|rate limit/.test(low)) return new ProviderError('rate_limited', provider, text, status, wait ? Number(wait[1] ?? wait[2]) : undefined);
    if (/quota|credit|balance/.test(low)) return new ProviderError('no_balance', provider, text, status);
    return new ProviderError('rate_limited', provider, text, status);
  }
  if (status >= 500) return new ProviderError('unavailable', provider, text, status);
  if (/nsfw|safety|sensitive|flagged|moderation|content policy/.test(low)) return new ProviderError('content_refused', provider, text, status);
  return new ProviderError('invalid_input', provider, text, status);
}

/** Generation timeouts (deadline_at). */
export const TIMEOUT_SEC: Record<MediaKind, number> = { image: 180, video: 900, audio: 120 };
