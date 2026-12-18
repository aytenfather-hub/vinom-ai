import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Dashboard } from '@/components/admin/dashboard';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('dashboard') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Dashboard />;
}
