import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';

/** Switch `home.try_same_idea`: the home gallery shows each example's real prompt and "Try the same idea". On in the local demo. */
export async function tryIdeaOn(): Promise<boolean> {
  if (!isRealData()) return true;
  return featureOn('home.try_same_idea').catch(() => false);
}

/** Switch `home.global_message`: the home hero and description say "a global platform for the newest AI, fully in Arabic". */
export async function globalMessageOn(): Promise<boolean> {
  if (!isRealData()) return true;
  return featureOn('home.global_message').catch(() => false);
}
