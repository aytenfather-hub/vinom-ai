import 'server-only';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { WELCOME_FLAG, welcomeTesterFlag } from '@/components/auth/welcome-options';

export { WELCOME_FLAG };

/**
 * Are the 8 welcome questions on for this person? Real site: the flag for everyone, or the test row for this one
 * account (`onboarding.welcome_v2.tester:<id>`); no database answer = off. Demo: always on.
 */
export async function welcomeOn(userId?: string): Promise<boolean> {
  if (!isRealData()) return true;
  try {
    if (await featureOn(WELCOME_FLAG)) return true;
    return userId ? await featureOn(welcomeTesterFlag(userId)) : false;
  } catch {
    return false;
  }
}
