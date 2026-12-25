'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowLeft, Image as ImageIcon, Type } from 'lucide-react';
import { StudioLayout, SettingGroup } from '@/components/studio/studio-layout';
import { GenerateButton } from '@/components/studio/generate-button';
import { useStudioGenerate } from '@/components/studio/use-generate';
import { ResultsPanel } from '@/components/studio/results-panel';
import { imageActions, videoActions } from '@/components/studio/result-card';
import { OptionChips } from '@/components/studio/pickers';
import type { RefItem } from '@/components/studio/reference-uploader';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { Textarea } from '@/components/ui/input';
import { SourcePicker } from '@/components/edit/source-picker';
import { refFromUrl, toInput } from '@/components/edit/media-utils';
import { Link } from '@/i18n/navigation';
import { appFromCost } from '@/lib/catalog/tool-prices';
import { useDisplayTable } from '@/lib/api/catalog-prices';
import { appJob } from '@/lib/catalog/app-recipes';
import { isRealData } from '@/lib/env';
import { cn, l10n } from '@/lib/utils';
import { getApp, visibleApps } from './catalog';
import { AppCover } from './app-cover';
import { useFeature } from '@/lib/api/catalog';
import { AppCard } from './apps-store';
import { SampleImage } from '@/components/media/sample-media';

export function AppRunner({ slug, src }: { slug: string; src?: string }) {
  const t = useTranslations('apps');
  const locale = useLocale();
  const app = getApp(slug)!;
  const templatesOn = useFeature('apps.global_templates');
  const needsImage = app.input !== 'text';
  const hasText = app.input !== 'image';
  const [image, setImage] = React.useState<RefItem | null>(() => (src && needsImage ? refFromUrl(src, 'image') : null));
  const [text, setText] = React.useState('');
  const [style, setStyle] = React.useState(0);
  const [outputs, setOutputs] = React.useState(app.kind === 'video' ? 1 : 2);
  const name = l10n(app.name, locale);
  const styleName = l10n(app.styles[style], 'en');

  // real data: the server runs the app's own model (one result a run) and prices it as that model
  const real = isRealData();
  const table = useDisplayTable();
  const job = real ? appJob(app.slug, styleName, text.trim()) : null;
  const params = React.useMemo(() => ({
    app: app.slug, outputs: real ? 1 : outputs, style: styleName, kind: app.kind, aspectRatio: app.ratio,
  }), [app, outputs, styleName, real]);
  const prompt = real ? text.trim() : [text.trim(), `${app.name.en} · ${styleName}`].filter(Boolean).join(' — ');
  const g = useStudioGenerate({
    tool: 'apps.run',
    params,
    prompt,
    inputs: image ? [toInput(image, 'app-input')] : [],
    requirePrompt: false,
    requireInputs: needsImage ? 1 : 0,
    extraValid: !app.textRequired || text.trim().length > 0,
    pricedAs: job ? { tool: job.tool, params: job.params } : null,
  });
  const blocker = needsImage && !image ? t('runner.needImage') : app.textRequired && !text.trim() ? t('runner.needText') : null;
  const list = visibleApps(templatesOn);
  const more = list.filter((a) => a.slug !== app.slug && a.category === app.category).concat(list.filter((a) => a.slug !== app.slug && a.category !== app.category)).slice(0, 4);

  const panel = (
    <>
      <div className="flex items-center gap-3 rounded-md bg-surface-2 p-2.5">
        <AppCover app={app} sizes="56px" priority className="size-14 shrink-0 overflow-hidden rounded-sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate t-label text-text">{name}</div>
          <div className="mt-0.5 flex items-center gap-2 t-caption text-text-muted">
            <span>{t(`category.${app.category}`)}</span>·<span className="inline-flex items-center gap-1"><Credits value={g.quote?.total ?? appFromCost(app.slug, real, table)} className="text-ember-ink" /> / {t(real ? 'perRun' : 'perOutput')}</span>
          </div>
        </div>
      </div>
      {needsImage && (
        <SettingGroup label={t('runner.image')} hint={t('runner.imageHint')}>
          <SourcePicker value={image} onChange={setImage} kind="image" testId="app-image" />
        </SettingGroup>
      )}
      {hasText && (
        <SettingGroup label={app.textLabel ? l10n(app.textLabel, locale) : t('runner.text')}>
          <Textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 300))} rows={3} dir="auto"
            placeholder={app.textPlaceholder ? l10n(app.textPlaceholder, locale) : ''} aria-label={app.textLabel ? l10n(app.textLabel, locale) : t('runner.text')} data-testid="app-text" />
          <div className="mt-1 text-end t-caption font-mono text-text-muted" dir="ltr">{text.length}/300</div>
        </SettingGroup>
      )}
      <SettingGroup label={t('runner.style')}>
        <div role="radiogroup" aria-label={t('runner.style')} className="flex flex-wrap gap-1.5">
          {app.styles.map((s, i) => (
            <button key={i} type="button" role="radio" aria-checked={style === i} onClick={() => setStyle(i)}
              className={cn('h-9 rounded-sm px-3 t-caption transition-colors', style === i ? 'bg-surface-3 text-text ring-1 ring-text/40' : 'text-text-muted hover:bg-surface-3 hover:text-text')}>
              {l10n(s, locale)}
            </button>
          ))}
        </div>
      </SettingGroup>
      {real ? null : (
        <SettingGroup label={t('runner.outputs')} hint={app.kind === 'video' ? t('runner.videoHint') : t('runner.outputsHint')}>
          <OptionChips value={outputs} onChange={setOutputs} options={app.kind === 'video' ? [1, 2] : [1, 2, 3, 4]} ariaLabel={t('runner.outputs')} />
        </SettingGroup>
      )}
    </>
  );

  return (
    <StudioLayout
      header={
        <Link href="/app/apps" className="inline-flex h-9 items-center gap-1.5 rounded-sm px-2 t-label text-text-muted hover:bg-surface-2 hover:text-text" data-testid="apps-back">
          <ArrowLeft className="size-4 rtl:-scale-x-100" />{t('back')}
        </Link>
      }
      panel={panel}
      footer={
        <div className="space-y-2">
          {blocker ? <p className="text-center t-caption text-text-muted" data-testid="app-blocker">{blocker}</p> : null}
          <GenerateButton {...g.buttonProps} label={t('runner.run')} testId="app-generate" />
        </div>
      }
      mobileSummary={<span>{name} · {l10n(app.styles[style], locale)}{real ? '' : ` · ×${outputs}`}</span>}
      results={
        <div className="space-y-6 p-3 lg:p-0">
          <header className="flex flex-col gap-4 overflow-hidden rounded-lg border border-line bg-surface-1 sm:flex-row">
            <AppCover app={app} sizes="(min-width: 640px) 224px, 100vw" priority className="aspect-[16/9] h-auto w-full sm:aspect-auto sm:min-h-40 sm:w-56" />
            <div className="flex flex-1 flex-col justify-center gap-2 p-4 sm:ps-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{t(`category.${app.category}`)}</Badge>
                {app.category !== 'video' ? <Badge variant="outline">{t(`kind.${app.kind}`)}</Badge> : null}
                {app.tags?.includes('new') ? <Badge variant="new">{t('tag.new')}</Badge> : null}
              </div>
              <h1 className="t-display-m">{name}</h1>
              <p className="t-body text-text-muted">{l10n(app.tagline, locale)}</p>
              <p className="flex flex-wrap items-center gap-3 t-caption text-text-muted">
                {needsImage ? <span className="inline-flex items-center gap-1"><ImageIcon className="size-3.5" />{t('input.image')}</span> : null}
                {hasText ? <span className="inline-flex items-center gap-1"><Type className="size-3.5" />{t('input.text')}</span> : null}
              </p>
            </div>
          </header>
          <ResultsPanel
            filters={{ toolPrefix: 'apps.' }}
            actions={app.kind === 'video' ? videoActions : imageActions}
            communityKind={app.kind}
            how={[1, 2, 3].map((i) => ({ title: t(`how.${i}.title`), body: t(`how.${i}.body`) }))}
          />
          <section aria-labelledby="more-apps">
            <h2 id="more-apps" className="mb-3 t-label text-text-muted">{t('more')}</h2>
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {more.map((a) => <li key={a.slug}><AppCard app={a} compact /></li>)}
            </ul>
          </section>
        </div>
      }
    />
  );
}
