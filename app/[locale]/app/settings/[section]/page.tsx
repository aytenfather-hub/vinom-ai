import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { demoOnlySettings, settingsNav, type SettingsSection } from '@/config/nav';
import { isRealData } from '@/lib/env';
import { SettingsSectionView } from '@/components/settings/sections';

const isSection = (s: string): s is SettingsSection => (settingsNav as readonly string[]).includes(s);

export async function generateMetadata({ params }: { params: Promise<{ locale: string; section: string }> }): Promise<Metadata> {
  const { locale, section } = await params;
  if (!isSection(section)) return {};
  const t = await getTranslations({ locale, namespace: 'settings' });
  return { title: `${t(`nav.${section}`)} · ${t('title')}` };
}

export default async function SettingsSectionPage({ params }: { params: Promise<{ locale: string; section: string }> }) {
  const { locale, section } = await params;
  if (!isSection(section) || (isRealData() && demoOnlySettings.includes(section))) notFound();
  setRequestLocale(locale);
  return <SettingsSectionView section={section} />;
}
