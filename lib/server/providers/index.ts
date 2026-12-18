import 'server-only';
import type { GenerationProvider } from './types';
import { MockProvider } from './mock';

/**
 * Provider registry. Phase 4: add FalProvider, KlingProvider, VeoProvider… and route per model
 * (models table → provider column). Keys come from env vars only (see .env.example).
 */
const registry: Record<string, GenerationProvider> = {
  mock: new MockProvider(),
};

export function providerFor(_modelSlug: string): GenerationProvider {
  const id = process.env.GENERATION_PROVIDER || 'mock';
  return registry[id] ?? registry.mock;
}
export type { GenerationProvider, JobInput, JobStatus } from './types';
