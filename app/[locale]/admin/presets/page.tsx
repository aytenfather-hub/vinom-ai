import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PresetsPage } from '@/components/admin/presets';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('presets') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PresetsPage />;
}
