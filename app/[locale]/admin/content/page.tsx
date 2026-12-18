import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ContentPage } from '@/components/admin/content';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('content') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ContentPage />;
}
