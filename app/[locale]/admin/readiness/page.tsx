import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ReadinessPage } from '@/components/admin/readiness';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('readiness') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ReadinessPage />;
}
