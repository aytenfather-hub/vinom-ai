import { ok, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { directorGreeting } from '@/lib/server/agent-real';

/**
 * GET /api/agent/greeting?lang=ar|en → { greeting: { name?, brand?, last?: { id, title }, ideas: string[] } | null }
 * The director's opening line for this creator (time of day is the browser's). null: the smart director is off.
 */
export const GET = withUser(async (user, req) => {
  if (!isRealData()) return ok({ greeting: null });
  const lang = new URL(req.url).searchParams.get('lang') === 'en' ? 'en' : 'ar';
  return ok({ greeting: await directorGreeting(user, lang) });
}, { real: true });
