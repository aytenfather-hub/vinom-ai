import { isRealData } from '@/lib/env';
import { z } from 'zod';
import { fail, latency, ok, readJson, comingSoon } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import type { SupportTicket } from '@/lib/types';

const Body = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  handle: z.string().trim().min(2).max(60),
  platform: z.enum(['instagram', 'tiktok', 'youtube', 'x', 'snapchat', 'other']),
  audience: z.enum(['lt1k', '1k-10k', '10k-100k', '100k+']),
  pitch: z.string().trim().min(20).max(1000),
});

/** POST /api/creators/apply — creator program application → support ticket in the 'creators' queue. Public (signed-out allowed). */
export async function POST(req: Request) {
  if (isRealData()) return comingSoon(); // support tickets move to the database in step 2.8 — never accept and drop a message
  await latency();
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message ?? 'Invalid application');
  const b = parsed.data;
  const user = await getSessionUser();
  const db = getDb();
  const dupe = [...db.tickets.values()].find((x) => x.category === 'creators' && x.status !== 'closed' && (user ? x.userId === user.id : x.email === b.email.toLowerCase()));
  if (dupe) return fail(409, 'already_applied', 'You already have an application in review');
  const now = new Date().toISOString();
  const id = `tkt_cr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ticket: SupportTicket = {
    id,
    userId: user?.id ?? 'guest',
    subject: `Creator program application · @${b.handle.replace(/^@/, '')}`,
    status: 'open',
    priority: b.audience === '100k+' || b.audience === '10k-100k' ? 'high' : 'normal',
    category: 'creators',
    email: b.email.toLowerCase(),
    createdAt: now,
    messages: [{
      from: 'user',
      author: b.name,
      body: [`Handle: @${b.handle.replace(/^@/, '')}`, `Platform: ${b.platform}`, `Audience: ${b.audience}`, `Email: ${b.email}`, '', b.pitch].join('\n'),
      at: now,
    }],
  };
  db.tickets.set(id, ticket);
  return ok({ id }, { status: 201 });
}
