import { pathPrefix } from '@/i18n/routing';
import { ScopedMessages } from '@/components/providers/scoped-messages';
import { notFound, redirect } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/server/session';
import { getViewerProfile } from '@/lib/server/identity';
import { AdminShell } from '@/components/admin/admin-shell';
import { isRealData } from '@/lib/env';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin');
  return { title: { default: t('title'), template: `%s · ${t('title')} · VINOM AI` }, robots: { index: false, follow: false } };
}

/**
 * Admin shell. Server-side role check: signed-out → login, anyone who is not an active admin → 404
 * (an impersonation session carries the target user's role, so it is also blocked here).
 * A real admin without two-factor is sent to Settings → Security to turn it on first.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  const locale = await getLocale();
  if (!user) redirect(`${pathPrefix(locale)}/login?next=${encodeURIComponent(`${pathPrefix(locale)}/admin`)}`);
  if (user.role !== 'admin') notFound();
  // Real accounts: the admin opens only with two-factor on (the API enforces the same in withAdmin).
  if (isRealData() && !user.twoFactorEnabled) redirect(`${pathPrefix(locale)}/app/settings/security?require2fa=admin`);
  const p = await getViewerProfile(user.id);
  return <ScopedMessages group="admin"><AdminShell admin={{ name: p?.displayName ?? user.email, seed: p?.avatarSeed ?? user.id, email: user.email }}>{children}</AdminShell></ScopedMessages>;
}
