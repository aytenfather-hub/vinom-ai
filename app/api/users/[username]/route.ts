import { fail, ok } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { profileByUsername, publicProfile } from '@/lib/server/library';

/** GET /api/users/:username — PUBLIC profile fields only (never email, balance, plan or role). */
export async function GET(_req: Request, { params }: { params: Promise<{ username: string }> }) {
  const found = profileByUsername(decodeURIComponent((await params).username));
  if (!found) return fail(404, 'not_found');
  const viewer = await getSessionUser();
  return ok({ profile: publicProfile(found.prof, found.user, viewer?.id) });
}
