import { z } from 'zod';
import { ok, readJson } from '@/lib/server/http';
import { clearSession } from '@/lib/server/session';
import { isRealData } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';

const body = z.object({ scope: z.enum(['local', 'global']).optional() });

/** Sign out. `scope: "global"` = sign out of every device (revokes all refresh tokens of the account). */
export async function POST(req: Request) {
  const { scope = 'local' } = body.safeParse(await readJson(req)).data ?? {};
  if (isRealData()) {
    try {
      const sb = await createUserClient();
      await sb.auth.signOut({ scope });
    } catch (e) {
      console.error('[auth/logout]', e instanceof Error ? e.message : e);
    }
  }
  await clearSession();
  return ok({ ok: true });
}
