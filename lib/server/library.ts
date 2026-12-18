import 'server-only';
import { isRealData } from '@/lib/env';
import { getDb, newId, nowIso } from './db';
import { publicGeneration } from './jobs';
import type { Asset, Generation, Profile, Project, ProjectMember, User } from '@/lib/types';

/**
 * Library area (assets, folders, projects, public profiles, follows).
 * Every helper takes the acting user and returns null / filters rows so that callers answer 404 for other users' data.
 */

export type ProjectRole = ProjectMember['role'];

// ------------------------------------------------------------------ demo bootstrapping (runs once per DB instance)
const booted = new WeakSet<object>();
/** Attach a few of the pro demo user's generations to the seeded projects so project pages are not empty. */
export function ensureLibraryDemo() {
  const db = getDb();
  if (booted.has(db)) return;
  booted.add(db);
  // repair rows from an older seed where `tool` was lost (seed.ts is fixed; this heals an already-running dev DB)
  for (const g of db.generations.values()) {
    if (g.tool) continue;
    const k = g.outputs[0]?.kind ?? (/seedance|kling|hailuo|veo|wan/.test(g.model) ? 'video' : g.model.startsWith('eleven-') ? 'audio' : 'image');
    g.tool = k === 'video' ? 'video.create' : k === 'audio' ? 'audio.tts' : 'image.create';
  }
  if ([...db.generations.values()].some((g) => g.projectId)) return;
  const own = [...db.generations.values()].filter((g) => g.userId === 'u_pro' && g.status === 'succeeded').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const map: Record<string, (g: Generation) => boolean> = {
    prj_1: (g) => g.tool === 'mstudio.ad' || /coffee|قهوة|perfume|product|sneakers|unboxing/i.test(g.prompt),
    prj_2: (g) => /desert|dunes|صحراء|falconer|camel|rider/i.test(g.prompt),
    prj_3: (g) => g.outputs[0]?.kind === 'image',
  };
  for (const [pid, test] of Object.entries(map)) {
    if (!db.projects.has(pid)) continue;
    own.filter((g) => !g.projectId && test(g)).slice(0, 8).forEach((g) => { g.projectId = pid; });
  }
}

// ------------------------------------------------------------------ projects
export function projectRole(project: Project | undefined, user: { id: string; email?: string }): ProjectRole | null {
  if (!project) return null;
  if (project.userId === user.id) return 'owner';
  const m = getDb().projectMembers.find((x) => x.projectId === project.id && x.status === 'active' && x.userId === user.id);
  return m ? m.role : null;
}

export function memberView(m: ProjectMember) {
  const db = getDb();
  const prof = m.userId ? db.profiles.get(m.userId) : undefined;
  return {
    email: m.email,
    role: m.role,
    status: m.status,
    userId: m.userId,
    username: prof?.username,
    displayName: prof?.displayName ?? m.email.split('@')[0],
    avatarSeed: prof?.avatarSeed ?? m.email,
  };
}
export type MemberView = ReturnType<typeof memberView>;

export function projectMembers(project: Project): ProjectMember[] {
  const db = getDb();
  const rows = db.projectMembers.filter((m) => m.projectId === project.id);
  if (!rows.some((m) => m.role === 'owner')) {
    const owner = db.users.get(project.userId);
    rows.unshift({ projectId: project.id, userId: project.userId, email: owner?.email ?? '', role: 'owner', status: 'active' });
  }
  return rows;
}

export function projectGenerations(project: Project) {
  const db = getDb();
  const memberIds = new Set(projectMembers(project).filter((m) => m.status === 'active' && m.userId).map((m) => m.userId!));
  return [...db.generations.values()]
    .filter((g) => g.projectId === project.id && !g.deletedAt && memberIds.has(g.userId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function projectHref(p: Project) {
  if (p.kind === 'marketing') return `/app/marketing/projects/${p.id}`;
  if (p.kind === 'film') return `/app/film/${p.id}`;
  return `/app/projects/${p.id}`;
}

export function projectSummary(p: Project, user: User) {
  const gens = projectGenerations(p);
  const thumbs = gens.flatMap((g) => g.outputs.filter((o) => o.kind !== 'audio').map((o) => o.thumbUrl ?? o.url)).slice(0, 4);
  return {
    id: p.id, name: p.name, kind: p.kind, description: p.description ?? '', coverUrl: p.coverUrl, createdAt: p.createdAt, updatedAt: p.updatedAt,
    demo: p.demo, role: projectRole(p, user), href: projectHref(p), thumbs, generationCount: gens.length,
    members: projectMembers(p).map(memberView),
  };
}
export type ProjectSummary = ReturnType<typeof projectSummary>;

export function accessibleProjects(user: User) {
  ensureLibraryDemo();
  return [...getDb().projects.values()].filter((p) => projectRole(p, user) !== null).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function projectDetail(p: Project, user: User) {
  const gens = projectGenerations(p);
  return { project: projectSummary(p, user), generations: gens.map(publicGeneration) };
}

export function touchProject(p: Project) {
  p.updatedAt = nowIso();
}

// ------------------------------------------------------------------ assets
export function assetWithGeneration(a: Asset, user: User) {
  const db = getDb();
  const g = a.generationId ? db.generations.get(a.generationId) : undefined;
  const folder = a.folderId ? db.folders.get(a.folderId) : undefined;
  return {
    asset: a,
    folder: folder && folder.userId === user.id ? { id: folder.id, name: folder.name } : null,
    generation: g && g.userId === user.id && !g.deletedAt ? { id: g.id, prompt: g.prompt, model: g.model, tool: g.tool ?? '', cost: g.cost, createdAt: g.createdAt, params: g.params } : null,
  };
}

/** Mock share links (Phase 2: signed, revocable links). Kept per process. */
type ShareRow = { userId: string; ids: string[]; createdAt: string };
const shares: Map<string, ShareRow> = ((globalThis as unknown as { __vinomShares?: Map<string, ShareRow> }).__vinomShares ??= new Map<string, ShareRow>());
export function createShare(user: User, ids: string[]) {
  const token = newId('shr').slice(4);
  shares.set(token, { userId: user.id, ids, createdAt: nowIso() });
  return token;
}
/** Public view of a share link: only the shared, non-trashed assets (no owner private data). */
export function getShare(token: string) {
  const s = shares.get(token);
  if (!s) return null;
  const db = getDb();
  const owner = db.profiles.get(s.userId);
  const items = s.ids.map((id) => db.assets.get(id)).filter((a): a is Asset => !!a && !a.trashedAt)
    .map((a) => ({ id: a.id, kind: a.kind, name: a.name, url: a.url, thumbUrl: a.thumbUrl, width: a.width, height: a.height }));
  return { owner: owner ? { username: owner.username, displayName: owner.displayName } : null, items, createdAt: s.createdAt };
}

// ------------------------------------------------------------------ profiles & follows
export function profileByUsername(username: string) {
  if (isRealData()) return null; // public profiles move to the database in step 2.8
  const db = getDb();
  const prof = [...db.profiles.values()].find((p) => p.username.toLowerCase() === username.toLowerCase());
  if (!prof) return null;
  const u = db.users.get(prof.userId);
  if (!u || u.status !== 'active') return null;
  return { prof, user: u };
}

/** Public projection — never email, balance, plan, role or ids beyond the username. */
export function publicProfile(prof: Profile, user: User, viewerId?: string) {
  const db = getDb();
  let published = 0;
  for (const g of db.generations.values()) if (g.userId === prof.userId && g.published && g.status === 'succeeded' && !g.deletedAt) published++;
  return {
    username: prof.username,
    displayName: prof.displayName,
    avatarSeed: prof.avatarSeed,
    avatarUrl: prof.avatarUrl,
    bio: prof.bio,
    links: prof.links.filter((l) => /^https?:\/\//.test(l.url)),
    followers: prof.followers,
    following: prof.following,
    likes: prof.likes,
    published,
    joinedAt: user.createdAt,
    isSelf: viewerId === prof.userId,
    isFollowing: viewerId ? db.follows.has(`${viewerId}:${prof.userId}`) : false,
    demo: !!user.demo,
  };
}
export type PublicProfile = ReturnType<typeof publicProfile>;

export function setFollow(follower: User, target: Profile, follow: boolean) {
  const db = getDb();
  const key = `${follower.id}:${target.userId}`;
  const had = db.follows.has(key);
  const me = db.profiles.get(follower.id);
  if (follow && !had) {
    db.follows.add(key);
    target.followers += 1;
    if (me) me.following += 1;
    if (me) {
      db.notifications.unshift({
        id: newId('ntf'), userId: target.userId, kind: 'follow', title: `${me.displayName} followed you`, body: `@${me.username}`,
        href: `/u/${me.username}`, read: false, createdAt: nowIso(),
      });
    }
  } else if (!follow && had) {
    db.follows.delete(key);
    target.followers = Math.max(0, target.followers - 1);
    if (me) me.following = Math.max(0, me.following - 1);
  }
  return { following: db.follows.has(key), followers: target.followers };
}

export function followList(prof: Profile, type: 'followers' | 'following', viewerId?: string) {
  const db = getDb();
  const ids: string[] = [];
  for (const k of db.follows) {
    const [a, b] = k.split(':');
    if (type === 'followers' && b === prof.userId) ids.push(a);
    if (type === 'following' && a === prof.userId) ids.push(b);
  }
  return ids
    .map((id) => ({ p: db.profiles.get(id), u: db.users.get(id) }))
    .filter((x): x is { p: Profile; u: User } => !!x.p && x.u?.status === 'active')
    .map(({ p }) => ({ username: p.username, displayName: p.displayName, avatarSeed: p.avatarSeed, isFollowing: viewerId ? db.follows.has(`${viewerId}:${p.userId}`) : false, isSelf: viewerId === p.userId }));
}
