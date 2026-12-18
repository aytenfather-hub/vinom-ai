import { z } from 'zod';
import { fail, ok, readJson, withAdmin } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { clearProviderCooldown } from '@/lib/server/gen/admin';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ action: z.literal('clear_cooldown') });

/** POST /api/admin/providers/:id { action: 'clear_cooldown' } — resume a provider paused after errors (e.g. after a top-up). */
export const POST = withAdmin<Ctx>(async (admin, req, { params }) => {
  if (!isRealData()) return fail(409, 'demo_mode', 'Providers are not used in demo mode');
  const { id } = await params;
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  return (await clearProviderCooldown(admin, id.slice(0, 40))) ? ok({ ok: true }) : fail(404, 'not_found');
}, { real: true });
