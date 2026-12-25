import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { ensureLibraryDemo, projectRole } from '@/lib/server/library';
import { ProjectDetail } from '@/components/projects/project-detail';
import { isRealData } from '@/lib/env';
import { projectRoleReal } from '@/lib/server/gen/projects-real';

type Props = { params: Promise<{ locale: string; id: string }> };

/** Members only — anyone else gets the 404 page (ids of other users' projects are not disclosed). */
async function load(id: string) {
  const user = await getSessionUser();
  if (!user) return null;
  // real site: the same members-only check as GET /api/projects/[id] (the demo store has no real projects)
  if (isRealData()) return (await projectRoleReal(user.id, id))?.row ?? null;
  ensureLibraryDemo();
  const p = getDb().projects.get(id);
  return p && projectRole(p, user) ? p : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).id);
  return { title: p?.name ?? 'Not found', robots: { index: false } };
}

export default async function ProjectPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!(await load(id))) notFound();
  return <ProjectDetail id={id} />;
}
