import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env', () => ({ serverSecret: () => 'test-key' }));

import { ARCHIVE_PUBLIC_TEST_FILES } from '@/lib/server/ops/dub-lab';

describe('moving the public dubbing test files to private storage', () => {
  it('touches exactly the two named test files, nothing else in the public bucket', () => {
    expect([...ARCHIVE_PUBLIC_TEST_FILES]).toEqual(['v1/test-dub-src.mp4', 'v1/test-dub-out.mp4']);
  });
});
