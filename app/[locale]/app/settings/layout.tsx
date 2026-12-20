import { setRequestLocale } from 'next-intl/server';
import { SettingsShell } from '@/components/settings/settings-shell';
import { LegalStrip } from '@/components/company/legal-strip';

export default async function SettingsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <>
      <SettingsShell>{children}</SettingsShell>
      <LegalStrip className="container-page border-t border-line py-6" />
    </>
  );
}
