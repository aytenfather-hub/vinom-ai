import { ok, withUser } from '@/lib/server/http';
import { checkHandle } from '@/lib/server/characters';
import { isRealData } from '@/lib/env';
import { checkRealHandle } from '@/lib/server/gen/characters-real';

/** GET /api/characters/check?handle=nora[&except=id] → { handle, available, reason? } (caller's own characters only) */
export const GET = withUser(async (user, req) => {
  const sp = new URL(req.url).searchParams;
  const handle = (sp.get('handle') ?? '').trim().toLowerCase().replace(/^@/, '');
  const except = sp.get('except') ?? undefined;
  return ok({ handle, ...(isRealData() ? await checkRealHandle(user.id, handle, except) : checkHandle(user.id, handle, except)) });
}, { real: true });
