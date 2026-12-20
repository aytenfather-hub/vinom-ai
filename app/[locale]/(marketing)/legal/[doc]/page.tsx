import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { alternatesFor } from '@/i18n/routing';
import { LEGAL_DOCS, LegalPage, isLegalDoc } from '@/components/legal/legal-page';

export function generateStaticParams() {
  return LEGAL_DOCS.map((doc) => ({ doc }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ locale: string; doc: string }> }): Promise<Metadata> {
  const { locale, doc } = await params;
  if (!isLegalDoc(doc)) return {};
  const t = await getTranslations({ locale, namespace: 'legal.page' });
  return { title: t(`docs.${doc}`), description: t(`descriptions.${doc}`), alternates: alternatesFor(locale, `/legal/${doc}`) };
}

export default async function Page({ params }: { params: Promise<{ locale: string; doc: string }> }) {
  const { locale, doc } = await params;
  if (!isLegalDoc(doc)) notFound();
  setRequestLocale(locale);
  return <LegalPage doc={doc} />;
}
