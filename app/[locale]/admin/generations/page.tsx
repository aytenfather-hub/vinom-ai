import { getTranslations, setRequestLocale } from 'next-intl/server';
import { GenerationsPage } from '@/components/admin/generations';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('generations') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <GenerationsPage />;
}
