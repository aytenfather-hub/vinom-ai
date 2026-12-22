import { setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/mstudio/shell';
import { requireStaffOnReal } from '@/lib/server/staff-gate';

export default async function MarketingLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireStaffOnReal(); // not finished for customers yet: admins only on the real site
  return <MarketingShell>{children}</MarketingShell>;
}
