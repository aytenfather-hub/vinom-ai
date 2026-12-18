import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { grant } from '@/lib/server/credits';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { topUpPacks } from '@/config/plans';

/** Mock checkout: credits are added immediately and an invoice is recorded. Only packId is accepted. */
export const POST = withUser(async (user, req) => {
  await latency(500, 900);
  const { packId } = await readJson<{ packId?: string }>(req);
  const pack = topUpPacks.find((p) => p.id === packId);
  if (!pack) return fail(400, 'invalid_pack');
  const db = getDb();
  const inv = { id: newId('inv'), userId: user.id, number: `VN-${Date.now().toString().slice(-7)}`, amountUsd: pack.priceUsd, description: `Top-up · ${pack.credits + pack.bonus} credits`, status: 'paid' as const, createdAt: nowIso() };
  db.invoices.unshift(inv);
  const entry = grant(user.id, pack.credits + pack.bonus, 'purchase', `Top-up · ${pack.credits}${pack.bonus ? ` + ${pack.bonus} bonus` : ''} credits`, inv.id);
  return ok({ ok: true, balance: entry.balanceAfter, invoice: inv });
});
