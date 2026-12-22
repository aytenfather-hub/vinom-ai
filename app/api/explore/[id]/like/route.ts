import { fail, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST toggles like for the signed-in user.
 * Real accounts: written as the user (RLS: own rows only, and only on a published, not deleted generation);
 * a trigger keeps generations.likes_count in step.
 */
export const POST = withUser<{ params: Promise<{ id: string }> }>(async (user, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    if (!UUID.test(id)) return fail(404, 'not_found');
    const sb = await createUserClient();
    const { data: had, error: readErr } = await sb.from('likes').select('generation_id').eq('user_id', user.id).eq('generation_id', id).maybeSingle();
    if (readErr) throw readErr;
    if (had) {
      const { error } = await sb.from('likes').delete().eq('user_id', user.id).eq('generation_id', id);
      if (error) throw error;
      return ok({ liked: false });
    }
    const { error } = await sb.from('likes').insert({ user_id: user.id, generation_id: id });
    if (error) {
      if (error.code === '23505') return ok({ liked: true }); // a double tap: already liked
      if (error.code === '42501' || error.code === '23503') return fail(404, 'not_found'); // not published / gone
      throw error;
    }
    return ok({ liked: true });
  }
  const db = getDb();
  const g = db.generations.get(id);
  if (!g || !g.published) return fail(404, 'not_found');
  const key = `${user.id}:${id}`;
  const liked = !db.likes.has(key);
  if (liked) db.likes.add(key); else db.likes.delete(key);
  return ok({ liked });
}, { real: true });
