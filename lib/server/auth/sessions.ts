import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import type { PublicSession } from '@/components/settings/types';
import { getRealAuth } from './real';
import { describeDevice } from './devices';

/** The id of the session this request is signed in with (the `session_id` claim of the access token). */
export async function currentSessionId(): Promise<string | null> {
  const a = await getRealAuth();
  if (!a) return null;
  const { data } = await a.sb.auth.getClaims();
  return (data?.claims?.session_id as string | undefined) ?? null;
}

/** The user's signed-in devices from Supabase Auth, current first. */
export async function listRealSessions(userId: string): Promise<PublicSession[]> {
  const [{ data, error }, current] = await Promise.all([createServiceClient().rpc('auth_sessions_for', { p_user: userId }), currentSessionId()]);
  if (error) throw error;
  return (data ?? [])
    .map((s) => ({ id: s.id, device: describeDevice(s.user_agent), location: '', ip: s.ip ?? '', current: s.id === current, lastActiveAt: s.last_active_at }))
    .sort((a, b) => Number(b.current) - Number(a.current) || b.lastActiveAt.localeCompare(a.lastActiveAt));
}

/** Signs out one device. The database function only deletes a session that belongs to `userId`. */
export async function revokeRealSession(userId: string, sessionId: string): Promise<boolean> {
  const { data, error } = await createServiceClient().rpc('auth_revoke_session', { p_user: userId, p_session: sessionId });
  if (error) throw error;
  return data === true;
}
