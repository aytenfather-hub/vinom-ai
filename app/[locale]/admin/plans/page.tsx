import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PlansPage } from '@/components/admin/plans';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('plans') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PlansPage />;
}
