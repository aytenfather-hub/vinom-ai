import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SystemPage } from '@/components/admin/system';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('system') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SystemPage />;
}
