import { ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { usernameSchema } from '@/components/settings/schemas';

/** GET /api/settings/username?u=name → { available, reason?, suggestion? } (live availability check). */
export const GET = withUser((user, req) => {
  const raw = new URL(req.url).searchParams.get('u') ?? '';
  const parsed = usernameSchema.safeParse(raw);
  if (!parsed.success) return ok({ available: false, reason: parsed.error.issues[0]?.message ?? 'usernameChars' });
  const u = parsed.data;
  const profiles = [...getDb().profiles.values()];
  const mine = profiles.find((p) => p.userId === user.id);
  if (mine?.username.toLowerCase() === u) return ok({ available: true, current: true });
  const taken = profiles.some((p) => p.userId !== user.id && p.username.toLowerCase() === u);
  if (!taken) return ok({ available: true });
  let suggestion = '';
  for (let i = 1; i < 99; i++) {
    const c = `${u.slice(0, 21)}${i}`;
    if (!profiles.some((p) => p.username.toLowerCase() === c)) { suggestion = c; break; }
  }
  return ok({ available: false, reason: 'usernameTaken', suggestion });
});
