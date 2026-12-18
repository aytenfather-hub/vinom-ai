import { ok, withUser } from '@/lib/server/http';
import { checkHandle } from '@/lib/server/characters';

/** GET /api/characters/check?handle=nora[&except=chr_id] → { handle, available, reason? } */
export const GET = withUser(async (user, req) => {
  const sp = new URL(req.url).searchParams;
  const handle = (sp.get('handle') ?? '').trim().toLowerCase().replace(/^@/, '');
  return ok({ handle, ...checkHandle(user.id, handle, sp.get('except') ?? undefined) });
});
