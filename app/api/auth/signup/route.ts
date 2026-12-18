import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { setSession } from '@/lib/server/session';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { grant } from '@/lib/server/credits';
import { getPlan } from '@/config/plans';

const body = z.object({ name: z.string().min(1).max(80), email: z.string().email().max(200), password: z.string().min(8).max(200) });

export async function POST(req: Request) {
  await latency(400, 800);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_signup', parsed.error.issues[0]?.message ?? 'Invalid');
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  if ([...db.users.values()].some((u) => u.email === email)) return fail(409, 'email_taken', 'This email already has an account');
  const id = newId('u');
  const base = email.split('@')[0].replace(/[^a-z0-9.]/g, '').slice(0, 20) || 'creator';
  let username = base;
  let n = 1;
  while ([...db.profiles.values()].some((p) => p.username === username)) username = `${base}${n++}`;
  db.users.set(id, { id, email, role: 'user', status: 'active', createdAt: nowIso(), lastSeenAt: nowIso(), emailVerified: false, identities: [], twoFactorEnabled: false });
  db.profiles.set(id, { userId: id, username, displayName: parsed.data.name, avatarSeed: username, bio: '', links: [], interests: [], followers: 0, following: 0, likes: 0, onboarded: false });
  const proPrefs = db.preferences.get('u_pro')!;
  db.preferences.set(id, { ...structuredClone(proPrefs), userId: id });
  db.wallets.set(id, { userId: id, balance: 0, held: 0, lifetimeSpent: 0 });
  db.subscriptions.set(id, { id: newId('sub'), userId: id, planId: 'free', interval: 'monthly', status: 'active', currentPeriodEnd: new Date(Date.now() + 30 * 864e5).toISOString(), cancelAtPeriodEnd: false, createdAt: nowIso() });
  getPlan('free');
  await setSession(id);
  return ok({ ok: true, userId: id });
}
