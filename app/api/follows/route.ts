import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { profileByUsername, setFollow } from '@/lib/server/library';
import { isRealData } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';

const body = z.object({ username: z.string().min(1).max(60), follow: z.boolean() });

/**
 * POST /api/follows { username, follow } → { following, followers } (signed-in; cannot follow yourself).
 * Real accounts: only public profiles can be followed; written as the user (RLS: own rows only).
 */
export const POST = withUser(async (user, req) => {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  if (isRealData()) {
    const sb = await createUserClient();
    const { data: target, error: findErr } = await sb.from('profiles').select('user_id, is_public').eq('username', parsed.data.username.toLowerCase()).maybeSingle();
    if (findErr) throw findErr;
    if (!target || !target.is_public) return fail(404, 'not_found');
    if (target.user_id === user.id) return fail(400, 'self_follow', 'You cannot follow yourself');
    if (parsed.data.follow) {
      const { error } = await sb.from('follows').insert({ follower_id: user.id, followee_id: target.user_id });
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await sb.from('follows').delete().eq('follower_id', user.id).eq('followee_id', target.user_id);
      if (error) throw error;
    }
    const { count } = await sb.from('follows').select('follower_id', { count: 'exact', head: true }).eq('followee_id', target.user_id);
    return ok({ following: parsed.data.follow, followers: count ?? 0 });
  }
  await latency();
  const found = profileByUsername(parsed.data.username);
  if (!found) return fail(404, 'not_found');
  if (found.user.id === user.id) return fail(400, 'self_follow', 'You cannot follow yourself');
  return ok(setFollow(user, found.prof, parsed.data.follow));
}, { real: true });
