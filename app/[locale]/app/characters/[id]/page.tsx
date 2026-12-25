import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CharacterDetail } from '@/components/characters/character-detail';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { getRealCharacter } from '@/lib/server/gen/characters-real';
import { charactersOn } from '@/lib/server/gen/characters-gate';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'characters' });
  return { title: t('meta.title') };
}

export default async function CharacterPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  // owner check on the server too: another user's (or a missing) character is a plain 404
  const user = await getSessionUser();
  if (isRealData()) {
    // real site: the same owner check as GET /api/characters/[id] (the demo store has no real characters)
    if (!user || !(await charactersOn(user)) || !(await getRealCharacter(user.id, id)).ok) notFound();
    return <CharacterDetail id={id} />;
  }
  const ch = getDb().characters.get(id);
  if (!user || !ch || ch.userId !== user.id) notFound();
  return <CharacterDetail id={id} />;
}
