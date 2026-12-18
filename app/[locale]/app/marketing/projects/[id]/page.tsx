import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { owned } from '@/lib/server/http';
import { MarketingWorkspace } from '@/components/mstudio/workspace';

type Props = { params: Promise<{ locale: string; id: string }> };

async function load(id: string) {
  const user = await getSessionUser();
  const p = getDb().projects.get(id);
  return user && owned(p, user) && p.kind === 'marketing' ? p : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const p = await load(id);
  return { title: p?.name ?? 'VINOM' };
}

/** Owner-only: someone else's project id renders the 404 page. */
export default async function Page({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!(await load(id))) notFound();
  return <MarketingWorkspace id={id} />;
}
