import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FlagsPage } from '@/components/admin/flags';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('flags') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <FlagsPage />;
}
