import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { owned } from '@/lib/server/http';
import { FilmEditor } from '@/components/film/editor';
import { isRealData } from '@/lib/env';
import { filmOpenFor, getFilmReal } from '@/lib/server/film-real';

type Props = { params: Promise<{ locale: string; id: string }> };

async function load(id: string) {
  const user = await getSessionUser();
  // real site: the same owner check as GET /api/film/projects/[id] (the demo store has no real films: every one was a 404)
  if (isRealData()) return user && (await filmOpenFor(user)) ? await getFilmReal(user, id) : null;
  const p = getDb().projects.get(id);
  return user && owned(p, user) && p.kind === 'film' ? p : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: (await load(id))?.name ?? 'VINOM' };
}

/** Owner-only: another user's film id renders the 404 page. */
export default async function Page({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!(await load(id))) notFound();
  return <FilmEditor id={id} />;
}
