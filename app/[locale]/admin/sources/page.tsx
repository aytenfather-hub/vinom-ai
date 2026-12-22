import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SourcesPage } from '@/components/admin/sources';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('sources') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SourcesPage />;
}
