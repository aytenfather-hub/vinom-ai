import 'server-only';
import { flagOn } from '@/lib/server/admin-users';
import type { User } from '@/lib/types';

/** A new real feature is on for everyone once its flag is on; admins can use it before, to test it. */
export async function liveOrAdmin(flag: string, user: Pick<User, 'id'> & { role?: string }) {
  return user.role === 'admin' || (await flagOn(flag, user));
}

export const charactersOn = (user: User) => liveOrAdmin('characters.live', user);
