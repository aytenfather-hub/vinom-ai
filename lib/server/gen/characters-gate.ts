import 'server-only';
import { flagOn } from '@/lib/server/admin-users';
import type { User } from '@/lib/types';

/** Characters (real mode) are on for everyone once `characters.live` is on; admins can use them before, to test. */
export async function charactersOn(user: User) {
  return user.role === 'admin' || (await flagOn('characters.live', user));
}
