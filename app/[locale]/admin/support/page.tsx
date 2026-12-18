import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SupportPage } from '@/components/admin/support';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('support') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SupportPage />;
}
