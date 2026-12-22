import 'server-only';
import { notFound } from 'next/navigation';
import { isRealData } from '@/lib/env';
import { getSessionUser } from '@/lib/server/session';

/** Staff-only studio pages (config/availability STAFF_ONLY_SECTIONS): on a real site anyone but an admin gets a 404. */
export async function requireStaffOnReal() {
  if (!isRealData()) return;
  const user = await getSessionUser();
  if (user?.role !== 'admin') notFound();
}
