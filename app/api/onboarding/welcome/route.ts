import { z } from 'zod';
import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { saveWelcome } from '@/lib/server/welcome';
import { welcomeOn } from '@/lib/server/welcome-flag';
import {
  EXPERIENCES, GOALS, HEARD, HEARD_AI, INTERESTS, PAINS, QUESTION_STEPS, USAGES,
} from '@/components/auth/welcome-options';

const body = z.object({
  usage: z.enum(USAGES).optional(),
  goal: z.enum(GOALS).optional(),
  experience: z.enum(EXPERIENCES).optional(),
  interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length).optional(),
  heardFrom: z.enum(HEARD).optional(),
  heardAi: z.enum(HEARD_AI).optional(),
  pain: z.enum(PAINS).optional(),
  usernameChanged: z.boolean().optional(),
  skipped: z.array(z.enum(QUESTION_STEPS as [string, ...string[]])).max(QUESTION_STEPS.length).default([]),
  skippedAll: z.boolean().default(false),
  locale: z.enum(['ar', 'en']).default('en'),
}).strict();

/**
 * POST /api/onboarding/welcome — save the welcome answers of the signed-in person (their own row only) and hand out the
 * existing one-time welcome gift. Every answer is optional (skip / skip all). Behind `onboarding.welcome_v2`.
 */
export const POST = withUser(async (user, req) => {
  if (!(await welcomeOn(user.id))) return fail(404, 'not_found');
  if (!(await rateLimit('welcome:user', user.id))) return fail(429, 'rate_limited', 'Too many tries. Wait a moment.');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_welcome', parsed.error.issues[0]?.message ?? 'Invalid');
  const { locale, ...a } = parsed.data;
  const answers = { ...a, skipped: a.skipped as (typeof QUESTION_STEPS)[number][] };
  return ok(await saveWelcome(user.id, answers, locale));
}, { real: true });
