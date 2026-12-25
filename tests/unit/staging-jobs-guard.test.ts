import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { backgroundJobsAllowed } from '@/lib/env';

describe('background jobs never start on staging (it shares the live database)', () => {
  it('off only when APP_ENV=staging', () => {
    expect(backgroundJobsAllowed('staging')).toBe(false);
    expect(backgroundJobsAllowed(' staging ')).toBe(false);
    expect(backgroundJobsAllowed('production')).toBe(true); // the live site
    expect(backgroundJobsAllowed(undefined)).toBe(true);
    expect(backgroundJobsAllowed('preview')).toBe(true);
  });
  it('instrumentation checks the guard before starting the jobs', () => {
    const src = readFileSync('instrumentation.ts', 'utf8');
    const guard = src.indexOf('backgroundJobsAllowed()');
    const start = src.indexOf("import('./lib/server/ops/daily-jobs')");
    expect(guard).toBeGreaterThan(0);
    expect(start).toBeGreaterThan(guard);
  });
});
