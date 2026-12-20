import { z } from 'zod';
import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { setCancelAtPeriodEnd } from '@/lib/server/billing/service';

const body = z.object({ cancel: z.boolean() });

/** POST /api/billing/subscription { cancel } — cancel at the end of the paid period, or keep the plan. One click each way. */
export const POST = withUser(
  async (user, req) => {
    const parsed = body.safeParse(await readJson(req));
    if (!parsed.success) return fail(400, 'invalid_request');
    if (!(await rateLimit('checkout:user', user.id))) return fail(429, 'rate_limited', 'Too many attempts. Try again in a few minutes.');
    const r = await setCancelAtPeriodEnd(user.id, parsed.data.cancel);
    return r.ok ? ok(r) : fail(404, r.code, 'No paid plan to change');
  },
  { real: true },
);
