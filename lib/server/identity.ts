import 'server-only';
import { isRealData } from '@/lib/env';
import { getDb } from './db';
import { getRealViewer } from './auth/real';

export type Viewer = { displayName: string; username: string; avatarSeed: string; timeZone: string };

/** Name/avatar/time zone of a signed-in user for server-rendered pages, in either data mode. */
export async function getViewerProfile(userId: string): Promise<Viewer | null> {
  if (isRealData()) return getRealViewer();
  const db = getDb();
  const p = db.profiles.get(userId);
  if (!p) return null;
  return { displayName: p.displayName, username: p.username, avatarSeed: p.avatarSeed, timeZone: db.preferences.get(userId)?.timeZone ?? 'Asia/Riyadh' };
}
