'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Clapperboard, Film, Loader2, MoreHorizontal, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Select, Switch } from '@/components/ui/controls';
import { OptionChips } from '@/components/studio/pickers';
import { useFeature } from '@/lib/api/catalog';
import { useFilmFeature } from './use-film-feature';
import { STORY_LENGTHS, STORY_LENGTHS_V2, PLAN_V2, STORY_STYLES, type StoryAspect, type StoryLength, type StoryStyle } from '@/lib/film-storyboard';
import { Skeleton } from '@/components/ui/card';
import { DemoTag } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { HowItWorks } from '@/components/studio/results-panel';
import { fmtRelative } from '@/lib/utils';
import { useCreateFilm, useDeleteFilm, useFilmCharacters, useFilms } from './api';
import { allShots, filmDuration } from './types';

export function FilmList() {
  const t = useTranslations('film');
  const locale = useLocale();
  const router = useRouter();
  const films = useFilms();
  const create = useCreateFilm();
  const del = useDeleteFilm();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [starter, setStarter] = React.useState(true);
  const [toDelete, setToDelete] = React.useState<string | null>(null);
  // idea → storyboard (flag film.storyboard): free, the shots are paid one by one later
  const storyOn = useFeature('film.storyboard');
  // film.ai_script: the screenwriter takes a few seconds, so the button says what is happening
  const aiScript = useFeature('film.ai_script');
  // film.script_v2 (admins always): three minutes, scenes of shots
  const v2 = useFilmFeature('film.script_v2');
  const chars = useFilmCharacters();
  const [mode, setMode] = React.useState<'idea' | 'blank'>('idea');
  const [idea, setIdea] = React.useState('');
  const [length, setLength] = React.useState<StoryLength>(15);
  const [style, setStyle] = React.useState<StoryStyle>('cinematic');
  const [aspect, setAspect] = React.useState<StoryAspect>('16:9');
  const [charId, setCharId] = React.useState('');
  const fromIdea = storyOn && mode === 'idea';

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (fromIdea && idea.trim().length < 3) { toast.warning(t('story.needIdea')); return; }
    try {
      const p = await create.mutateAsync({
        name: name.trim() || undefined, starter,
        storyboard: fromIdea ? { idea: idea.trim(), length, style, aspect, characterId: charId || null } : undefined,
      });
      if (fromIdea) { setIdea(''); toast.success(t('story.ready')); }
      setOpen(false); setName('');
      router.push(`/app/film/${p.id}`);
    } catch { toast.error(t('errors.generic')); }
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-8 px-3 py-6 sm:px-6 lg:py-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="t-caption font-semibold uppercase tracking-wide text-text-muted">{t('list.kicker')}</p>
          <h1 className="mt-2 t-display-l">{t('list.title')}</h1>
          <p className="mt-3 t-body-l text-text-muted">{t('list.body')}</p>
        </div>
        <Button variant="secondary" size="lg" onClick={() => setOpen(true)} data-testid="new-film"><Plus />{t('list.new')}</Button>
      </header>

      {films.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="aspect-[16/10] rounded-lg" />)}</div>
      ) : !films.data?.length ? (
        <EmptyState title={t('list.empty')} description={t('list.emptyBody')} action={<Button variant="secondary" onClick={() => setOpen(true)}><Plus />{t('list.new')}</Button>} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="film-list">
          {films.data.map((f) => {
            const shots = allShots(f.data).length;
            return (
              <li key={f.id} className="group relative overflow-hidden rounded-lg border border-line bg-surface-1">
                <Link href={`/app/film/${f.id}`} className="block" data-testid="film-card">
                  <div className="relative aspect-[21/9] bg-surface-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {f.coverUrl ? <img src={f.coverUrl} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : <Film className="m-auto mt-10 size-8 text-text-muted" />}
                    {f.demo && <DemoTag className="absolute start-2 top-2" label={t('demo')} />}
                  </div>
                  <div className="p-3 pe-12">
                    <h2 className="truncate t-label text-text">{f.name}</h2>
                    <p className="mt-0.5 t-caption text-text-muted">{t('list.meta', { scenes: f.data.scenes.length, shots, s: filmDuration(f.data) })} · {fmtRelative(f.updatedAt, locale)}</p>
                  </div>
                </Link>
                <Menu>
                  <MenuTrigger className="absolute bottom-3 end-2 grid size-9 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('list.menu')}><MoreHorizontal className="size-4" /></MenuTrigger>
                  <MenuContent>
                    <MenuItem onSelect={() => router.push(`/app/film/${f.id}`)}><Clapperboard />{t('list.open')}</MenuItem>
                    <MenuItem className="text-danger" onSelect={() => setToDelete(f.id)}><Trash2 className="!text-danger" />{t('list.delete')}</MenuItem>
                  </MenuContent>
                </Menu>
              </li>
            );
          })}
        </ul>
      )}

      <section aria-labelledby="film-how">
        <h2 id="film-how" className="mb-3 text-[18px] font-semibold">{t('list.howTitle')}</h2>
        <HowItWorks steps={[{ title: t('list.how1'), body: t('list.how1b') }, { title: t('list.how2'), body: t('list.how2b') }, { title: t('list.how3'), body: t('list.how3b') }]} />
      </section>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <form onSubmit={submit}>
            <DialogHeader><DialogTitle>{t('list.newTitle')}</DialogTitle><DialogDescription>{fromIdea ? t('story.body') : t('list.newBody')}</DialogDescription></DialogHeader>
            <DialogBody className="space-y-4">
              {storyOn && (
                <OptionChips value={mode} onChange={setMode} options={['idea', 'blank'] as const as unknown as ('idea' | 'blank')[]} ariaLabel={t('story.mode')} format={(v) => t(`story.mode_${v}`)} />
              )}
              {fromIdea ? (
                <div className="space-y-4" data-testid="film-story">
                  <div>
                    <label htmlFor="film-idea" className="mb-1.5 block t-label">{t('story.idea')}</label>
                    <Textarea id="film-idea" value={idea} onChange={(e) => setIdea(e.target.value.slice(0, 600))} placeholder={t('story.ideaPh')} rows={3} autoFocus data-testid="film-idea" />
                  </div>
                  <div><div className="mb-1.5 t-label">{t('story.length')}</div>
                    <OptionChips value={length} onChange={setLength} options={v2 ? [...STORY_LENGTHS_V2] : [...STORY_LENGTHS]} ariaLabel={t('story.length')} format={(v) => (v >= 180 ? t('story.minutes', { n: v / 60 }) : t('story.seconds', { n: v }))} />
                    {v2 && <p className="mt-1.5 t-caption text-text-muted" data-testid="story-plan">{t('story.planV2', { scenes: PLAN_V2[length].scenes, shots: PLAN_V2[length].scenes * PLAN_V2[length].perScene })}</p>}</div>
                  <div><div className="mb-1.5 t-label">{t('story.style')}</div>
                    <OptionChips value={style} onChange={setStyle} options={[...STORY_STYLES]} ariaLabel={t('story.style')} format={(v) => t(`story.style_${v}`)} /></div>
                  <div><div className="mb-1.5 t-label">{t('story.aspect')}</div>
                    <OptionChips value={aspect} onChange={setAspect} options={['16:9', '9:16', '21:9'] as StoryAspect[]} ariaLabel={t('story.aspect')} /></div>
                  <div>
                    <div className="mb-1.5 t-label">{t('story.character')}</div>
                    {chars.data?.length ? (
                      <Select value={charId || 'none'} onValueChange={(v) => setCharId(v === 'none' ? '' : v)} ariaLabel={t('story.character')}
                        options={[{ value: 'none', label: t('story.noCharacter') }, ...chars.data.map((c) => ({ value: c.id, label: c.name }))]} />
                    ) : (
                      <p className="t-caption text-text-muted">{t('story.noCharacters')} <Link href="/app/characters" className="font-medium text-text underline underline-offset-2">{t('story.makeCharacter')}</Link></p>
                    )}
                  </div>
                  <p className="rounded-md bg-surface-2 px-3 py-2 t-caption text-text-muted">{t('story.free')}</p>
                </div>
              ) : (
                <>
                  <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} placeholder={t('list.namePh')} aria-label={t('list.name')} autoFocus data-testid="film-name" />
                  <label className="flex items-center justify-between gap-3">
                    <span><span className="block t-label">{t('list.starter')}</span><span className="block t-caption text-text-muted">{t('list.starterBody')}</span></span>
                    <Switch checked={starter} onCheckedChange={setStarter} />
                  </label>
                </>
              )}
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)}>{t('editor.cancel')}</Button>
              <Button type="submit" variant="secondary" disabled={create.isPending} data-testid="film-create">{create.isPending ? <Loader2 className="animate-spin" /> : fromIdea ? <Sparkles /> : <Plus />}<span aria-live="polite">{fromIdea ? t(create.isPending && aiScript ? 'story.writing' : 'story.create') : t('list.create')}</span></Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)} title={t('list.deleteTitle')} description={t('list.deleteBody')} confirmLabel={t('list.delete')} cancelLabel={t('editor.cancel')} danger
        pending={del.isPending} onConfirm={async () => { if (toDelete) await del.mutateAsync(toDelete).catch(() => toast.error(t('errors.generic'))); setToDelete(null); toast.success(t('list.deleted')); }} />
    </div>
  );
}
