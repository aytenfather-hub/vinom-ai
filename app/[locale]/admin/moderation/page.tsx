import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ModerationPage } from '@/components/admin/moderation';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('moderation') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ModerationPage />;
}
