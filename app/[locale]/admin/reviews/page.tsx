import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ReviewsAdminPage } from '@/components/admin/reviews';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('reviews') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ReviewsAdminPage />;
}
