'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from './client';
import { qk } from './hooks';
import type { Asset, ExploreItem, Folder, Generation, Notification, Project, ProjectMember } from '@/lib/types';

/** Library-area hooks: assets, folders, projects, history, notifications page, public profiles, follows. */

// ------------------------------------------------------------------ assets
export type AssetListFilters = {
  kind?: string; source?: string; folderId?: string; unfiled?: boolean; favorite?: boolean; trash?: boolean; q?: string;
  since?: string; sort?: string; limit?: number;
};
export type AssetCounts = { all: number; image: number; video: number; audio: number; uploads: number; favorites: number; trash: number };

export function useAssetList(f: AssetListFilters) {
  return useQuery({
    queryKey: qk.assets({ ...f, v: 2 }),
    queryFn: () => api<{ items: Asset[]; total: number; counts: AssetCounts }>(`/api/assets${qs(f)}`),
    // keep the grid while typing/filtering, but never show live items inside Trash (or vice versa)
    placeholderData: (prev, prevQuery) => ((prevQuery?.queryKey[1] as AssetListFilters | undefined)?.trash === f.trash ? prev : undefined),
  });
}

export type AssetDetail = {
  asset: Asset;
  folder: { id: string; name: string } | null;
  generation: { id: string; prompt: string; model: string; tool: string; cost: number; createdAt: string; params: Record<string, unknown> } | null;
};
export function useAssetDetail(id: string | null) {
  return useQuery({ queryKey: ['asset', id], queryFn: () => api<AssetDetail>(`/api/assets/${id}`), enabled: !!id });
}

function useInvalidateLibrary() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['assets'] });
    qc.invalidateQueries({ queryKey: ['asset'] });
    qc.invalidateQueries({ queryKey: ['folders'] });
  };
}

export type BulkAction = 'favorite' | 'unfavorite' | 'trash' | 'restore' | 'move' | 'delete';
export function useAssetBulk() {
  const done = useInvalidateLibrary();
  return useMutation({
    mutationFn: (b: { ids: string[]; action: BulkAction; folderId?: string | null }) => api<{ affected: number }>('/api/assets', { method: 'PATCH', body: b }),
    onSettled: done,
  });
}

export function useAssetPatch() {
  const done = useInvalidateLibrary();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; name?: string; favorite?: boolean; folderId?: string | null; trashed?: boolean }) =>
      api<{ asset: Asset }>(`/api/assets/${id}`, { method: 'PATCH', body }),
    onSettled: done,
  });
}

export function useShareAssets() {
  return useMutation({ mutationFn: (ids: string[]) => api<{ token: string; count: number }>('/api/assets/share', { body: { ids } }) });
}

// ------------------------------------------------------------------ folders
export type FolderRow = Folder & { count: number };
export function useFolders() {
  return useQuery({ queryKey: ['folders'], queryFn: () => api<{ items: FolderRow[]; unfiled: number }>('/api/folders') });
}
export function useFolderMutations() {
  const done = useInvalidateLibrary();
  return {
    create: useMutation({ mutationFn: (name: string) => api<{ folder: FolderRow }>('/api/folders', { body: { name } }).then((r) => r.folder), onSettled: done }),
    rename: useMutation({ mutationFn: ({ id, name }: { id: string; name: string }) => api(`/api/folders/${id}`, { method: 'PATCH', body: { name } }), onSettled: done }),
    remove: useMutation({ mutationFn: (id: string) => api<{ moved: number }>(`/api/folders/${id}`, { method: 'DELETE' }), onSettled: done }),
  };
}

// ------------------------------------------------------------------ projects
export type MemberView = {
  email: string; role: ProjectMember['role']; status: ProjectMember['status']; userId?: string; username?: string; displayName: string; avatarSeed: string;
};
export type ProjectSummary = Pick<Project, 'id' | 'name' | 'kind' | 'coverUrl' | 'createdAt' | 'updatedAt' | 'demo'> & {
  description: string; role: ProjectMember['role'] | null; href: string; thumbs: string[]; generationCount: number; members: MemberView[];
};

export function useProjects(f: { kind?: string; q?: string } = {}) {
  return useQuery({ queryKey: ['projects', f], queryFn: () => api<{ items: ProjectSummary[] }>(`/api/projects${qs(f)}`).then((r) => r.items), placeholderData: keepPreviousData });
}
export function useProject(id: string) {
  return useQuery({
    queryKey: ['project', id],
    queryFn: () => api<{ project: ProjectSummary; generations: Generation[] }>(`/api/projects/${id}`),
    refetchInterval: (q) => (q.state.data?.generations.some((g) => g.status === 'queued' || g.status === 'running') ? 1500 : false),
  });
}
export function useProjectMutations(id?: string) {
  const qc = useQueryClient();
  const done = () => { qc.invalidateQueries({ queryKey: ['projects'] }); qc.invalidateQueries({ queryKey: ['project'] }); qc.invalidateQueries({ queryKey: ['generations'] }); };
  return {
    create: useMutation({ mutationFn: (b: { name: string; description?: string; kind?: string }) => api<{ project: ProjectSummary }>('/api/projects', { body: b }).then((r) => r.project), onSettled: done }),
    update: useMutation({ mutationFn: (b: { name?: string; description?: string }) => api(`/api/projects/${id}`, { method: 'PATCH', body: b }), onSettled: done }),
    remove: useMutation({ mutationFn: (pid: string) => api(`/api/projects/${pid}`, { method: 'DELETE' }), onSettled: done }),
    invite: useMutation({ mutationFn: (b: { email: string; role: 'viewer' | 'editor' }) => api<{ member: MemberView }>(`/api/projects/${id}/members`, { body: b }), onSettled: done }),
    setRole: useMutation({ mutationFn: (b: { email: string; role: 'viewer' | 'editor' }) => api(`/api/projects/${id}/members`, { method: 'PATCH', body: b }), onSettled: done }),
    removeMember: useMutation({ mutationFn: (email: string) => api(`/api/projects/${id}/members`, { method: 'DELETE', body: { email } }), onSettled: done }),
    items: useMutation({ mutationFn: (b: { generationIds: string[]; action: 'add' | 'remove' }) => api<{ affected: number }>(`/api/projects/${id}/items`, { body: b }), onSettled: done }),
  };
}

// ------------------------------------------------------------------ history (generations with pagination + date range)
export type HistoryFilters = { toolPrefix?: string; model?: string; status?: string; q?: string; from?: string; to?: string; limit: number; offset: number };
export function useHistory(f: HistoryFilters) {
  return useQuery({
    queryKey: qk.generations({ ...f, history: true }),
    queryFn: () => api<{ items: Generation[]; total: number }>(`/api/generations${qs(f)}`),
    placeholderData: keepPreviousData,
    refetchInterval: (q) => (q.state.data?.items.some((g) => g.status === 'queued' || g.status === 'running') ? 1000 : false),
  });
}

// ------------------------------------------------------------------ notifications page
export function useNotificationList(unread: boolean) {
  return useQuery({
    queryKey: [...qk.notifications, { unread }],
    queryFn: () => api<{ items: Notification[]; unreadCount: number; total: number }>(`/api/notifications${qs({ unread, limit: 200 })}`),
    placeholderData: keepPreviousData,
    refetchInterval: 20_000,
  });
}
export function useNotificationMutations() {
  const qc = useQueryClient();
  const done = () => { qc.invalidateQueries({ queryKey: qk.notifications }); qc.invalidateQueries({ queryKey: qk.me }); };
  return {
    mark: useMutation({ mutationFn: (b: { ids?: string[]; all?: boolean; read: boolean }) => api('/api/notifications', { method: 'PATCH', body: b }), onSettled: done }),
    remove: useMutation({ mutationFn: (ids: string[]) => api('/api/notifications', { method: 'DELETE', body: { ids } }), onSettled: done }),
  };
}

// ------------------------------------------------------------------ public profiles
export type PublicProfile = {
  username: string; displayName: string; avatarSeed: string; avatarUrl?: string; bio: string; links: { label: string; url: string }[];
  followers: number; following: number; likes: number; published: number; joinedAt: string; isSelf: boolean; isFollowing: boolean; demo: boolean;
};
export type FollowRow = { username: string; displayName: string; avatarSeed: string; isFollowing: boolean; isSelf: boolean };

export function useProfile(username: string, initial?: PublicProfile) {
  return useQuery({ queryKey: ['profile', username], queryFn: () => api<{ profile: PublicProfile }>(`/api/users/${encodeURIComponent(username)}`).then((r) => r.profile), initialData: initial });
}
export function useLikedBy(username: string, enabled: boolean) {
  return useQuery({ queryKey: ['explore', { likedBy: username }], queryFn: () => api<{ items: ExploreItem[]; total: number }>(`/api/users/${encodeURIComponent(username)}/likes`), enabled });
}
export function useFollowList(username: string, type: 'followers' | 'following' | null) {
  return useQuery({ queryKey: ['follows', username, type], queryFn: () => api<{ items: FollowRow[] }>(`/api/users/${encodeURIComponent(username)}/follows?type=${type}`).then((r) => r.items), enabled: !!type });
}
export function useFollow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { username: string; follow: boolean }) => api<{ following: boolean; followers: number }>('/api/follows', { body: b }),
    onMutate: ({ username, follow }) => {
      qc.setQueryData<PublicProfile>(['profile', username], (p) => (p ? { ...p, isFollowing: follow, followers: p.followers + (follow ? 1 : -1) } : p));
    },
    onSuccess: (r, { username }) => qc.setQueryData<PublicProfile>(['profile', username], (p) => (p ? { ...p, isFollowing: r.following, followers: r.followers } : p)),
    onSettled: () => { qc.invalidateQueries({ queryKey: ['profile'] }); qc.invalidateQueries({ queryKey: ['follows'] }); },
  });
}
