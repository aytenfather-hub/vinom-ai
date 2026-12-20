import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { OrderEvidencePage } from '@/components/admin/orders';

export async function generateMetadata() {
  const t = await getTranslations('admin.orders');
  return { title: t('detailTitle') };
}

/** One order's dispute evidence. Loaded by the client from /api/admin/orders/:id (admin + 2FA, audited). */
export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <OrderEvidencePage id={id} />;
}
