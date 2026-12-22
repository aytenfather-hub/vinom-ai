import { requireStaffOnReal } from '@/lib/server/staff-gate';

/** Film Studio is not finished for customers yet: admins only on the real site (a 404 for everyone else). */
export default async function FilmLayout({ children }: { children: React.ReactNode }) {
  await requireStaffOnReal();
  return <>{children}</>;
}
