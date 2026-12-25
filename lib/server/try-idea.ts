import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';

/** Switch `home.try_same_idea`: the home gallery shows each example's real prompt and "Try the same idea". On in the local demo. */
export async function tryIdeaOn(): Promise<boolean> {
  if (!isRealData()) return true;
  return featureOn('home.try_same_idea').catch(() => false);
}
