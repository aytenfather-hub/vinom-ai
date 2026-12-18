import { latency, ok, readJson, withUser } from '@/lib/server/http';
import { extrasFor, invalid, summaryFor } from '@/lib/server/settings';
import { privacyPatchSchema } from '@/components/settings/schemas';

/** PATCH { optOutTraining?, hideFromCommunity? } */
export const PATCH = withUser(async (user, req) => {
  await latency();
  const parsed = privacyPatchSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const x = extrasFor(user.id);
  if (parsed.data.optOutTraining !== undefined) x.optOutTraining = parsed.data.optOutTraining;
  if (parsed.data.hideFromCommunity !== undefined) x.hideFromCommunity = parsed.data.hideFromCommunity;
  return ok({ settings: summaryFor(user) });
});
