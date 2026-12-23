import 'server-only';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';

export const WELCOME_FLAG = 'onboarding.welcome_v2';

/** The 8 welcome questions are on (real site: the flag; no database answer = off; demo: always on). */
export async function welcomeOn(): Promise<boolean> {
  if (!isRealData()) return true;
  return featureOn(WELCOME_FLAG).catch(() => false);
}
