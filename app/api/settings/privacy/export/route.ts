import { NextResponse } from 'next/server';
import { fail, latency, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { extrasFor, nowIso, summaryFor } from '@/lib/server/settings';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { exportUserDataReal } from '@/lib/server/privacy-export';

const download = (data: unknown, userId: string) => new NextResponse(JSON.stringify(data, null, 2), {
  headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="vinom-data-${userId}.json"`, 'cache-control': 'no-store' },
});

/** GET — download a JSON copy of the signed-in user's own data (no secrets, no other users' data). */
export const GET = withUser(async (user) => {
  if (isRealData()) {
    // the owner only: an admin viewing as this user cannot download their data
    if (user.impersonator) return fail(403, 'impersonating', 'Not available while viewing as another user');
    if (!(await rateLimit('export:user', user.id))) return fail(429, 'rate_limited', 'Too many downloads. Try again in an hour.');
    return download(await exportUserDataReal(user), user.id);
  }
  await latency(300, 700);
  const db = getDb();
  const mine = <T extends { userId: string }>(rows: Iterable<T>) => [...rows].filter((r) => r.userId === user.id);
  const strip = <T extends { userId: string }>({ userId: _u, ...r }: T) => r;
  const { impersonator: _i, ...account } = user;
  const projects = mine(db.projects.values());
  const characters = mine(db.characters.values());
  const data = {
    exportedAt: nowIso(),
    format: 'vinom-export/1',
    account,
    profile: db.profiles.get(user.id),
    preferences: db.preferences.get(user.id),
    settings: summaryFor(user),
    wallet: db.wallets.get(user.id),
    subscription: db.subscriptions.get(user.id),
    ledger: mine(db.ledger).map(strip),
    generations: mine(db.generations.values()).filter((g) => !g.deletedAt).map(strip),
    assets: mine(db.assets.values()).map((a) => ({ ...strip(a), url: a.url.startsWith('data:') ? '(uploaded file)' : a.url })),
    folders: mine(db.folders.values()).map(strip),
    projects: projects.map(strip),
    characters: characters.map(strip),
    invoices: mine(db.invoices).map(strip),
    paymentMethods: mine(db.paymentMethods).map(strip),
    apiKeys: mine(db.apiKeys.values()).map(strip),
    referrals: db.referrals.filter((r) => r.referrerId === user.id),
    sessions: mine(db.sessions).map(strip),
    notifications: mine(db.notifications).map(strip),
  };
  return download(data, user.id);
}, { real: true });

/** POST — request a full archive by email (mock). */
export const POST = withUser(async (user) => {
  await latency(400, 800);
  extrasFor(user.id).exportRequestedAt = nowIso();
  return ok({ settings: summaryFor(user) });
});
