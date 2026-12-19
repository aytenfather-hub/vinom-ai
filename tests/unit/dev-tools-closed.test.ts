import { afterEach, describe, expect, it, vi } from 'vitest';

const routes = {
  reset: () => import('@/app/api/dev/reset/route'),
  demo: () => import('@/app/api/auth/demo/route'),
};

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('dev endpoints are closed in production', () => {
  for (const demoMode of ['true', 'false', '']) {
    it(`NODE_ENV=production, NEXT_PUBLIC_DEMO_MODE=${demoMode || '(unset)'} → 404`, async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', demoMode);
      const { devToolsAllowed } = await import('@/lib/env');
      expect(devToolsAllowed()).toBe(false);
      const reset = await (await routes.reset()).POST();
      expect(reset.status).toBe(404);
      const demo = await (await routes.demo()).POST(new Request('http://x/api/auth/demo', { method: 'POST', body: JSON.stringify({ as: 'admin' }) }));
      expect(demo.status).toBe(404);
    });
  }
});
