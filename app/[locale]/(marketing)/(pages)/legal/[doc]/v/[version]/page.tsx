import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { alternatesFor } from '@/i18n/routing';
import { LEGAL_ARCHIVE } from '@/lib/content/legal-archive.generated';
import { legalVersionPath } from '@/config/company';
import { LEGAL_DOCS, LegalPage, formatLegalDate, isLegalDoc, versionsOf } from '@/components/legal/legal-page';

/** Every stored version of every legal document: /legal/terms/v/2026-12-20 (the permanent link an order email uses). */
export function generateStaticParams() {
  return LEGAL_DOCS.flatMap((doc) => versionsOf(doc).map((version) => ({ doc, version })));
}

export const dynamicParams = false;

function textOf(doc: string, version: string, locale: string): string | undefined {
  return LEGAL_ARCHIVE[version]?.[locale === 'ar' ? 'ar' : 'en']?.[doc];
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; doc: string; version: string }> }): Promise<Metadata> {
  const { locale, doc, version } = await params;
  if (!isLegalDoc(doc) || !textOf(doc, version, locale)) return {};
  const t = await getTranslations({ locale, namespace: 'legal.page' });
  return {
    title: t('archive.metaTitle', { doc: t(`docs.${doc}`), date: formatLegalDate(version, locale) }),
    description: t(`descriptions.${doc}`),
    alternates: alternatesFor(locale, legalVersionPath(doc, version)),
    // a record, not a page to find in search: the current text lives at /legal/<doc>
    robots: { index: false, follow: true },
  };
}

export default async function Page({ params }: { params: Promise<{ locale: string; doc: string; version: string }> }) {
  const { locale, doc, version } = await params;
  if (!isLegalDoc(doc)) notFound();
  const md = textOf(doc, version, locale);
  if (!md) notFound();
  setRequestLocale(locale);
  return <LegalPage doc={doc} source={{ version, md }} />;
}
