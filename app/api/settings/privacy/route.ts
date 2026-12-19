import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { extrasFor, invalid, summaryFor } from '@/lib/server/settings';
import { privacyPatchSchema } from '@/components/settings/schemas';
import { isRealData } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { realSettingsSummary } from '@/lib/server/auth/settings-real';
import { updateRealSettings } from '@/lib/server/auth/settings-write';

/** PATCH { optOutTraining?, hideFromCommunity? } */
export const PATCH = withUser(async (user, req) => {
  await latency();
  const parsed = privacyPatchSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  if (isRealData()) {
    const r = await updateRealSettings(user.id, parsed.data);
    if (!r.ok) return fail(r.status, r.code, r.message);
    return ok({ settings: await realSummary(r.row) });
  }
  const x = extrasFor(user.id);
  if (parsed.data.optOutTraining !== undefined) x.optOutTraining = parsed.data.optOutTraining;
  if (parsed.data.hideFromCommunity !== undefined) x.hideFromCommunity = parsed.data.hideFromCommunity;
  return ok({ settings: summaryFor(user) });
}, { real: true });
/** The settings summary for a real account after a write (Supabase Auth user + the updated profile row). */
async function realSummary(row: Parameters<typeof realSettingsSummary>[1]) {
  const a = await getRealAuth();
  return a ? realSettingsSummary(a.user, row) : null;
}
