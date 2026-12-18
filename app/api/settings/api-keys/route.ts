import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { extrasFor, invalid, newApiSecret, sha256 } from '@/lib/server/settings';
import { apiKeyCreateSchema } from '@/components/settings/schemas';
import type { ApiKey } from '@/lib/types';

const pub = ({ userId: _u, ...k }: ApiKey) => k;

/** GET — the user's API keys (prefix only; secrets are never stored or returned again). */
export const GET = withUser(async (user) => {
  await latency();
  const items = [...getDb().apiKeys.values()].filter((k) => k.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(pub);
  return ok({ items });
});

/** POST { name } — creates a key. The full secret is returned ONCE; only its SHA-256 hash + prefix are kept. */
export const POST = withUser(async (user, req) => {
  await latency(400, 800);
  const parsed = apiKeyCreateSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const db = getDb();
  const active = [...db.apiKeys.values()].filter((k) => k.userId === user.id && !k.revokedAt);
  if (active.length >= 10) return fail(400, 'invalid', 'tooManyKeys');
  const secret = newApiSecret();
  const key: ApiKey = { id: newId('key'), userId: user.id, name: parsed.data.name, prefix: secret.slice(0, 13), createdAt: nowIso(), monthlyLimit: 2000, usedThisMonth: 0 };
  db.apiKeys.set(key.id, key);
  extrasFor(user.id).apiKeyHashes[key.id] = sha256(secret);
  return ok({ key: pub(key), secret });
});
