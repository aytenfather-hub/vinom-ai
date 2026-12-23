import { getTranslations, setRequestLocale } from 'next-intl/server';
import { WelcomeAnswersPage } from '@/components/admin/welcome';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('welcome') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <WelcomeAnswersPage />;
}
