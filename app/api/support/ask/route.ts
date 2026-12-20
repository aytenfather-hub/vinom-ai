import { z } from 'zod';
import { isRealData } from '@/lib/env';
import { fail, ok, readJson } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { askSupport, EnhanceError, featureOn } from '@/lib/server/gen/agents';
import { cleanSlugs, helpCorpus } from '@/lib/support/corpus';
import { helpArticles } from '@/lib/content/help';

const body = z.object({ question: z.string().trim().min(3).max(600), locale: z.enum(['ar', 'en']).default('ar') });

/**
 * POST { question, locale } → { answer, articles: [{ slug, title }], needsHuman }.
 * The support assistant answers from the help center only (Claude Haiku, behind the `agent.support` flag).
 * Free for the user; guests are limited per IP, signed-in users per account; every call counts against the daily spend cap.
 */
export async function POST(req: Request) {
  if (!isRealData()) return fail(503, 'coming_soon', 'Coming soon');
  if (!(await featureOn('agent.support'))) return fail(503, 'coming_soon', 'Coming soon');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_question', 'Write a question (3–600 characters).');
  const user = await getSessionUser();
  const allowed = user ? await rateLimit('support:user', user.id) : await rateLimit('support:ip', await clientIp());
  if (!allowed) return fail(429, 'rate_limited', 'Too many questions. Try again in a while, or contact the team.');
  const { question, locale } = parsed.data;
  try {
    const r = await askSupport(user?.id ?? null, question, locale, helpCorpus(locale));
    const articles = cleanSlugs(r.articles).map((slug) => {
      const a = helpArticles.find((x) => x.slug === slug)!;
      return { slug, title: a.title[locale] };
    });
    return ok({ answer: r.answer, articles, needsHuman: r.needsHuman });
  } catch (e) {
    const code = e instanceof EnhanceError ? e.code : 'unavailable';
    return fail(code === 'spend_cap' ? 503 : 502, code, 'The assistant is unavailable right now. Contact the team instead.');
  }
}
