import type { MediaOutput } from '@/lib/types';

/** What every generation provider receives (provider-agnostic). */
export interface JobInput {
  tool: string;
  model: string;
  prompt: string;
  negativePrompt?: string;
  params: Record<string, unknown>;
  inputs?: { kind: 'image' | 'video' | 'audio'; url: string }[];
  /** priority lane: boosted jobs skip the queue */
  priority: 'normal' | 'boost';
  /** our generation id (used as idempotency key / webhook ref) */
  generationId: string;
}

export interface JobStatus {
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';
  progress: number; // 0..100
  etaSec?: number;
  outputs?: MediaOutput[];
  error?: string;
}

/**
 * Unified provider interface. Phase 1 ships MockProvider only; Phase 4 adds fal / kling / google-veo / replicate.
 * Switching provider = adding a class + a registry entry; studios and credits logic do not change.
 */
export interface GenerationProvider {
  id: string;
  submit(job: JobInput): Promise<{ externalId: string }>;
  status(externalId: string): Promise<JobStatus>;
  cancel?(externalId: string): Promise<void>;
}
