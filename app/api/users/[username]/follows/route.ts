import { fail, ok } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { followList, profileByUsername } from '@/lib/server/library';

/** GET /api/users/:username/follows?type=followers|following — public lists (usernames + display names only). */
export async function GET(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const found = profileByUsername(decodeURIComponent((await params).username));
  if (!found) return fail(404, 'not_found');
  const type = new URL(req.url).searchParams.get('type') === 'following' ? 'following' : 'followers';
  const viewer = await getSessionUser();
  return ok({ items: followList(found.prof, type, viewer?.id).slice(0, 200) });
}
