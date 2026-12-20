'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Calendar, Link2, Pencil, Share2, UserCheck, UserPlus } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { DemoTag } from '@/components/ui/badge';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState } from '@/components/ui/empty-state';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/card';
import { ExploreMasonry, MasonrySkeleton } from '@/components/library/explore-masonry';
import { useExplore } from '@/lib/api/hooks';
import { useFollow, useFollowList, useLikedBy, useProfile, type PublicProfile } from '@/lib/api/library';
import { ReportButton } from '@/components/community/report-button';
import { fmtDate, fmtNumber } from '@/lib/utils';

export function ProfileView({ initial, signedIn }: { initial: PublicProfile; signedIn: boolean }) {
  const t = useTranslations('profile');
  const tc = useTranslations('common');
  const locale = useLocale();
  const pathname = usePathname();
  const q = useProfile(initial.username, initial);
  const p = q.data ?? initial;
  const follow = useFollow();
  const [tab, setTab] = React.useState<'published' | 'liked'>('published');
  const [list, setList] = React.useState<'followers' | 'following' | null>(null);
  const published = useExplore({ author: p.username, limit: 60 });
  const liked = useLikedBy(p.username, tab === 'liked');
  const active = tab === 'published' ? published : liked;
  const items = active.data?.items ?? [];

  const toggleFollow = () => follow.mutate({ username: p.username, follow: !p.isFollowing }, {
    onSuccess: (r) => toast.success(r.following ? t('followed', { username: p.username }) : t('unfollowed', { username: p.username })),
    onError: () => toast.error(tc('errorGeneric')),
  });
  const share = async () => {
    await navigator.clipboard?.writeText(window.location.href).catch(() => {});
    toast.success(t('copied'));
  };
  const stat = (n: number, label: string, onClick?: () => void, testId?: string) => {
    const inner = (<><span className="block font-mono text-[18px] font-semibold text-text tabular-nums" dir="ltr">{fmtNumber(n, locale)}</span><span className="block t-caption text-text-muted">{label}</span></>);
    return onClick ? (
      <button type="button" onClick={onClick} className="min-w-16 rounded-md px-2 py-1 text-start hover:bg-surface-2" data-testid={testId}>{inner}</button>
    ) : <div className="min-w-16 px-2 py-1">{inner}</div>;
  };

  return (
    <div className="container-page py-10 md:py-14" data-testid="profile-page">
      <header className="flex flex-col gap-6 md:flex-row md:items-start">
        <Avatar seed={p.avatarSeed} name={p.displayName} src={p.avatarUrl} size={112} className="ring-4 ring-surface-2" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="[unicode-bidi:plaintext] rtl:text-right t-display-m break-words text-text">{p.displayName}</h1>
            {p.demo ? <DemoTag label={tc('demo')} /> : null}
          </div>
          <p className="mt-1 t-body text-text-muted"><span dir="ltr">@{p.username}</span></p>
          {p.bio ? <p className="[unicode-bidi:plaintext] rtl:text-right mt-3 max-w-2xl t-body-l text-text">{p.bio}</p> : null}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 t-caption text-text-muted">
            <span className="inline-flex items-center gap-1.5"><Calendar className="size-3.5" />{t('joined', { date: fmtDate(p.joinedAt, locale, { month: 'long', year: 'numeric' }) })}</span>
            {p.links.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="inline-flex items-center gap-1.5 text-text hover:underline"><Link2 className="size-3.5" />{l.label}</a>
            ))}
          </div>
          <div className="-ms-2 mt-4 flex flex-wrap gap-1">
            {stat(p.followers, t('stats.followers'), () => setList('followers'), 'profile-followers')}
            {stat(p.following, t('stats.following'), () => setList('following'), 'profile-following')}
            {stat(p.published, t('stats.published'))}
            {stat(p.likes, t('stats.likes'))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 md:justify-end">
          {p.isSelf ? (
            <Button asChild variant="secondary"><Link href="/app/settings/profile"><Pencil />{t('editProfile')}</Link></Button>
          ) : signedIn ? (
            <Button variant={p.isFollowing ? 'outline' : 'secondary'} className={p.isFollowing ? undefined : 'border-transparent bg-text text-ink hover:bg-text hover:opacity-90'} onClick={toggleFollow} disabled={follow.isPending} aria-pressed={p.isFollowing} data-testid="follow-btn">
              {p.isFollowing ? <UserCheck /> : <UserPlus />}{p.isFollowing ? t('following') : t('follow')}
            </Button>
          ) : (
            <Button asChild variant="secondary" className="border-transparent bg-text text-ink hover:bg-text hover:opacity-90"><Link href={`/login?next=${encodeURIComponent(pathname)}`} data-testid="follow-signin"><UserPlus />{t('signInToFollow')}</Link></Button>
          )}
          <Button variant="outline" size="icon" onClick={share} aria-label={t('share')}><Share2 /></Button>
          {!p.isSelf ? <ReportButton target={{ username: p.username }} ownerUsername={p.username} variant="icon" /> : null}
        </div>
      </header>

      <Tabs className="mt-10" value={tab} onChange={setTab} layoutId="profile-tabs"
        items={[{ value: 'published', label: t('tabs.published'), count: published.data?.total }, { value: 'liked', label: t('tabs.liked'), count: liked.data?.total }]} />
      <div className="mt-6">
        {active.isLoading ? <MasonrySkeleton /> : items.length === 0 ? (
          <EmptyState
            title={tab === 'published' ? t('empty.published') : t('empty.liked')}
            description={tab === 'published' ? (p.isSelf ? t('empty.publishedSelf') : undefined) : t('empty.likedBody')}
            action={p.isSelf && tab === 'published' ? <Button asChild variant="secondary"><Link href="/app/image">{t('openStudio')}</Link></Button> : undefined}
          />
        ) : <ExploreMasonry items={items} showAuthor={tab === 'liked'} testId={`profile-${tab}`} />}
      </div>

      <FollowListDialog username={p.username} type={list} onClose={() => setList(null)} />
    </div>
  );
}

function FollowListDialog({ username, type, onClose }: { username: string; type: 'followers' | 'following' | null; onClose: () => void }) {
  const t = useTranslations('profile');
  const q = useFollowList(username, type);
  return (
    <Dialog open={!!type} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{type ? t(`lists.${type}`) : ''}</DialogTitle>
          <DialogDescription className="sr-only" dir="ltr">@{username}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {q.isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div> : !q.data?.length ? (
            <p className="py-6 text-center t-body text-text-muted">{t('lists.empty')}</p>
          ) : (
            <ul className="space-y-1">
              {q.data.map((u) => (
                <li key={u.username}>
                  <Link href={`/u/${u.username}`} onClick={onClose} className="flex items-center gap-3 rounded-md p-2 hover:bg-surface-2">
                    <Avatar seed={u.avatarSeed} name={u.displayName} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="[unicode-bidi:plaintext] rtl:text-right block truncate t-label text-text">{u.displayName}{u.isSelf ? <span className="text-text-muted"> · {t('lists.you')}</span> : null}</span>
                      <span className="block truncate t-caption text-text-muted"><span dir="ltr">@{u.username}</span></span>
                    </span>
                    {u.isFollowing ? <UserCheck className="size-4 text-text-muted" aria-label={t('following')} /> : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
