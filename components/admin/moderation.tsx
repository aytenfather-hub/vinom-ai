'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Ban, Check, EyeOff, Plus, ShieldAlert, Trash2, UserRound, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { useAdmin, useAdminAction, type AdminGeneration, type AutoBlock, type FlaggedItem, type ModerationReport } from '@/lib/api/admin';
import { ErrorState, Mono, PageHeader, ReasonDialog, Section, StatusBadge, When } from './kit';
import { GenThumb, GenerationDialog, modelName } from './generations';

type Data = { reports: ModerationReport[]; flagged: FlaggedItem[]; bannedWords: string[]; blocks?: AutoBlock[]; real?: boolean };
type Action = 'approve' | 'warn' | 'unpublish' | 'delete' | 'ban';
type Pending = { action: Action; reportId?: string; generationId?: string; name: string } | null;

export function ModerationPage() {
  const t = useTranslations('admin.moderation');
  const q = useAdmin<Data>('moderation');
  const [tab, setTab] = React.useState<'queue' | 'flagged' | 'blocked' | 'resolved' | 'words'>('queue');
  const [pending, setPending] = React.useState<Pending>(null);
  const [gen, setGen] = React.useState<AdminGeneration | null>(null);
  const act = useAdminAction<{ action: Action; reportId?: string; generationId?: string; reason?: string }>((v) => ({ path: 'moderation', body: v }), {
    success: (_r, v) => t(`done.${v.action}`),
  });
  const d = q.data;
  const open = d?.reports.filter((r) => r.status === 'pending') ?? [];
  const resolved = d?.reports.filter((r) => r.status !== 'pending') ?? [];

  const run = (p: NonNullable<Pending>, reason?: string) => act.mutateAsync({ action: p.action, reportId: p.reportId, generationId: p.generationId, reason }).then(() => setPending(null)).catch(() => undefined);

  const actions = (r: { reportId?: string; generationId?: string; name: string; authorBanned?: boolean; profileOnly?: boolean }) => {
    const { profileOnly, authorBanned, ...target } = r;
    return (
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="secondary" onClick={() => run({ action: 'approve', ...target })} disabled={act.isPending} data-testid="mod-approve"><Check />{t('actions.approve')}</Button>
        <Button size="sm" variant="outline" onClick={() => setPending({ action: 'warn', ...target })} data-testid="mod-warn"><ShieldAlert />{t('actions.warn')}</Button>
        {!profileOnly ? <Button size="sm" variant="outline" onClick={() => setPending({ action: 'unpublish', ...target })}><EyeOff />{t('actions.unpublish')}</Button> : null}
        {!profileOnly ? <Button size="sm" variant="outline" onClick={() => setPending({ action: 'delete', ...target })}><Trash2 />{t('actions.delete')}</Button> : null}
        {!authorBanned ? <Button size="sm" variant="danger" onClick={() => setPending({ action: 'ban', ...target })} data-testid="mod-ban"><Ban />{t('actions.ban')}</Button> : null}
      </div>
    );
  };
  const reasonLabel = (reason: string) => (t.has(`reasons.${reason}`) ? t(`reasons.${reason}`) : reason);

  const card = (g: AdminGeneration | null, meta: React.ReactNode, controls: React.ReactNode, key: string) => (
    <li key={key} className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-3 sm:flex-row sm:items-center">
      {g ? <button type="button" onClick={() => setGen(g)} aria-label={t('view')} className="shrink-0"><GenThumb gen={g} className="size-20 rounded-md" /></button> : null}
      {!g ? <span className="grid size-20 shrink-0 place-items-center rounded-md bg-surface-2 text-text-muted" aria-hidden><UserRound className="size-6" /></span> : null}
      <div className="min-w-0 flex-1">
        <p dir="auto" className="line-clamp-2 text-start t-body text-text">{g?.prompt ?? t('profileReport')}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 t-caption text-text-muted">{meta}</div>
      </div>
      <div className="shrink-0">{controls}</div>
    </li>
  );

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Tabs
        className="mb-4"
        value={tab}
        onChange={setTab}
        layoutId="mod-tabs"
        items={[
          { value: 'queue', label: t('tabs.queue'), count: d ? open.length : undefined },
          { value: 'flagged', label: t('tabs.flagged'), count: d?.flagged.length },
          { value: 'blocked', label: t('tabs.blocked'), count: d?.blocks?.length },
          { value: 'resolved', label: t('tabs.resolved'), count: d ? resolved.length : undefined },
          { value: 'words', label: t('tabs.words'), count: d?.bannedWords.length },
        ]}
      />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !d ? <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-lg" />)}</div> : null}

      {d && tab === 'queue' ? (
        open.length ? (
          <ul className="flex flex-col gap-2" data-testid="mod-queue">
            {open.map((r) => card(
              r.generation,
              <>
                <Badge variant={r.reason === 'auto_flag' ? 'pro' : r.reason === 'minors' || r.reason === 'non_consensual' ? 'danger' : 'warning'}>{reasonLabel(r.reason)}</Badge>
                {r.generation ? <Link href={`/admin/users/${r.generation.userId}`} className="hover:text-text">{r.generation.author.displayName}</Link>
                  : r.target ? <Link href={`/admin/users/${r.target.id}`} className="hover:text-text" dir="ltr">@{r.target.username}</Link> : null}
                {r.generation ? <span>· {modelName(r.generation.model)}</span> : null}
                <span>· {r.reporter ? t('reportedBy', { name: r.reporter }) : t('system')}</span>
                {r.note ? <span>· “{r.note}”</span> : null}
                <span>·</span><When iso={r.createdAt} relative />
              </>,
              actions({ reportId: r.id, name: r.generation?.author.displayName ?? r.target?.displayName ?? '', authorBanned: r.authorStatus === 'banned', profileOnly: !r.generation }),
              r.id,
            ))}
          </ul>
        ) : <Empty text={t('emptyQueue')} />
      ) : null}

      {d && tab === 'flagged' ? (
        d.flagged.length ? (
          <ul className="flex flex-col gap-2">
            {d.flagged.map((g) => card(
              g,
              <>
                <Badge variant="pro">{t('matched', { word: g.matched })}</Badge>
                <Link href={`/admin/users/${g.userId}`} className="hover:text-text">{g.author.displayName}</Link>
                <span>·</span><When iso={g.createdAt} relative />
              </>,
              actions({ generationId: g.id, name: g.author.displayName }),
              g.id,
            ))}
          </ul>
        ) : <Empty text={t('emptyFlagged')} />
      ) : null}

      {d && tab === 'resolved' ? (
        resolved.length ? (
          <ul className="flex flex-col gap-2">
            {resolved.map((r) => card(
              r.generation,
              <><StatusBadge status={r.status} /><Badge variant="outline">{reasonLabel(r.reason)}</Badge>{r.generation ? <span>{r.generation.author.displayName}</span> : r.target ? <span dir="ltr">@{r.target.username}</span> : null}{r.note ? <span>· “{r.note}”</span> : null}<When iso={r.createdAt} relative /></>,
              <Mono>{r.id}</Mono>,
              r.id,
            ))}
          </ul>
        ) : <Empty text={t('emptyResolved')} />
      ) : null}

      {d && tab === 'blocked' ? <Blocked items={d.blocks ?? []} /> : null}

      {d && tab === 'words' ? <BannedWords words={d.bannedWords} /> : null}

      <ReasonDialog
        open={!!pending}
        onOpenChange={(v) => !v && setPending(null)}
        title={pending ? t(`confirm.${pending.action}.title`) : ''}
        description={pending ? t(`confirm.${pending.action}.description`, { name: pending.name }) : undefined}
        confirmLabel={pending ? t(`actions.${pending.action}`) : ''}
        danger={pending?.action === 'ban' || pending?.action === 'delete'}
        required={pending?.action === 'ban'}
        pending={act.isPending}
        onConfirm={(reason) => (pending ? run(pending, reason || undefined) : undefined)}
      />
      <GenerationDialog gen={gen} onOpenChange={(v) => !v && setGen(null)} />
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed border-line px-4 py-12 text-center t-body text-text-muted">{text}</div>;
}

function Blocked({ items }: { items: AutoBlock[] }) {
  const t = useTranslations('admin.moderation.blocked');
  const label = (group: 'point' | 'by' | 'category', k: string) => (t.has(`${group}.${k}`) ? t(`${group}.${k}`) : k);
  if (!items.length) return <Empty text={t('empty')} />;
  return (
    <div>
      <p className="mb-3 t-caption text-text-muted">{t('hint')}</p>
      <ul className="flex flex-col gap-2" data-testid="mod-blocked">
        {items.map((b) => (
          <li key={b.id} className="rounded-lg border border-line bg-surface-1 p-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 t-caption text-text-muted">
              <Badge variant={b.category === 'sexual_minors' || b.category === 'minor_sexual' ? 'danger' : 'warning'}>{label('category', b.category)}</Badge>
              <Badge variant="outline">{label('point', b.point)}</Badge>
              <span>{label('by', b.by)}</span>
              {b.user ? <><span>·</span><Link href={`/admin/users/${b.user.id}`} className="hover:text-text">{b.user.displayName}</Link></> : null}
              <span>·</span><When iso={b.at} relative />
            </div>
            {b.excerpt ? <p dir="auto" className="mt-2 line-clamp-3 text-start t-body text-text">{b.excerpt}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function BannedWords({ words }: { words: string[] }) {
  const t = useTranslations('admin.moderation.words');
  const tc = useTranslations('admin.common');
  const [list, setList] = React.useState(words);
  const [input, setInput] = React.useState('');
  React.useEffect(() => setList(words), [words]);
  const save = useAdminAction<string[]>((w) => ({ path: 'moderation', method: 'PUT', body: { words: w } }), { success: t('saved') });
  const dirty = list.join('|') !== words.join('|');
  const add = () => {
    const parts = input.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!parts.length) return;
    setList((l) => [...new Set([...l, ...parts])]);
    setInput('');
  };
  return (
    <Section title={t('title')} actions={<Button variant="secondary" disabled={!dirty || save.isPending} onClick={() => save.mutate(list)} data-testid="words-save">{save.isPending ? tc('saving') : tc('save')}</Button>}>
      <p className="mb-3 t-caption text-text-muted">{t('hint')}</p>
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('placeholder')} aria-label={t('placeholder')} className="h-10 max-w-md" data-testid="words-input" maxLength={120} />
        <Button type="submit" variant="outline" disabled={!input.trim()}><Plus />{t('add')}</Button>
      </form>
      <ul className="flex flex-wrap gap-2">
        {list.map((w) => (
          <li key={w} className="inline-flex h-8 items-center gap-1 rounded-sm bg-surface-2 ps-2.5 pe-1 font-mono text-[13px]">
            {w}
            <button type="button" onClick={() => setList((l) => l.filter((x) => x !== w))} className="grid size-6 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-danger" aria-label={t('remove', { word: w })}><X className="size-3.5" /></button>
          </li>
        ))}
        {!list.length ? <li className="t-caption text-text-muted">{t('empty')}</li> : null}
      </ul>
    </Section>
  );
}
