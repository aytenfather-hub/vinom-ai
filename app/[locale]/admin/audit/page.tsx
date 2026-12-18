import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuditPage } from '@/components/admin/audit';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('audit') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AuditPage />;
}
