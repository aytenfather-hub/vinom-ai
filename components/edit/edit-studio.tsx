'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion, useReducedMotion } from 'motion/react';
import { Brush, Eraser, Eye, Layers, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { StudioLayout, SettingGroup, SettingRow } from '@/components/studio/studio-layout';
import { GenerateButton } from '@/components/studio/generate-button';
import { useStudioGenerate } from '@/components/studio/use-generate';
import { ResultsPanel } from '@/components/studio/results-panel';
import { imageActions, videoActions } from '@/components/studio/result-card';
import { PromptBox } from '@/components/studio/prompt-box';
import { OptionChips } from '@/components/studio/pickers';
import type { RefItem } from '@/components/studio/reference-uploader';
import { Segmented, Select, Slider, Switch } from '@/components/ui/controls';
import { Badge } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import { Progress } from '@/components/ui/controls';
import { useGenerations, useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { useRouter } from '@/i18n/navigation';
import { editTools, getTool, type EditToolSlug } from '@/lib/catalog/tools';
import { editToolSoon, notReady } from '@/config/availability';
import { useFlags } from '@/lib/api/catalog';
import { cn, l10n } from '@/lib/utils';
import type { Generation } from '@/lib/types';
import { CompareSlider } from './compare-slider';
import { BrushCanvas, renderMask, type Stroke } from './brush-canvas';
import { LightPad, PointPad } from './pads';
import { SourcePicker } from './source-picker';
import { closestRatio, ratioValue, refFromUrl, toInput, useMediaMeta } from './media-utils';
import { bgSwatches, checkerboard, cropRect, editToolKind, luts, schemaOf } from './tool-config';
import { sampleStillUrl } from '@/components/media/sample-media';

type Dir = 'all' | 'left' | 'right' | 'up' | 'down';
interface S {
  scale: 2 | 4; faceEnhance: boolean;
  res: '1080p' | '4K'; denoise: boolean;
  bgMode: 'transparent' | 'color'; bg: (typeof bgSwatches)[number]['id']; refine: boolean;
  brush: number; erase: boolean; strokes: Stroke[];
  direction: Dir; target: string; zoom: number;
  lx: number; ly: number; temp: number; lightPower: number;
  strength: number; stabMode: 'smooth' | 'tripod'; cropEdges: boolean;
  lut: string; lutIntensity: number; autoWb: boolean;
  reframe: '9:16' | '1:1' | '4:5'; fx: number; fy: number; tracking: boolean;
  quality: 'high' | 'balanced' | 'small'; targetMb: number; format: 'h264' | 'h265' | 'webm';
}
const initialState: S = {
  scale: 2, faceEnhance: false, res: '1080p', denoise: true, bgMode: 'transparent', bg: 'white', refine: true,
  brush: 8, erase: false, strokes: [], direction: 'all', target: '16:9', zoom: 1.4,
  lx: 0.25, ly: 0.25, temp: 4500, lightPower: 60, strength: 60, stabMode: 'smooth', cropEdges: true,
  lut: 'desert-gold', lutIntensity: 70, autoWb: true, reframe: '9:16', fx: 0.5, fy: 0.5, tracking: true,
  quality: 'balanced', targetMb: 0, format: 'h264',
};

const RES_RANK: Record<string, number> = { '720p': 1, '1080p': 2, '4K': 3 };

export function EditStudio({ slug, src }: { slug: EditToolSlug; src?: string }) {
  const t = useTranslations('edit');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const kind = editToolKind[slug];
  const tool = getTool(slug);
  const toolName = tool ? l10n(tool.name, locale) : slug;
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);

  const [source, setSource] = React.useState<RefItem | null>(() => (src ? refFromUrl(src, kind) : null));
  useMediaMeta(source, (m) => setSource((s) => (s ? { ...s, ...m } : s)));
  const [s, setS] = React.useState<S>(initialState);
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));
  const [prompt, setPrompt] = React.useState('');
  const [view, setView] = React.useState<'edit' | 'compare'>(slug === 'inpaint' || slug === 'outpaint' || slug === 'reframe' ? 'edit' : 'compare');
  const [runs, setRuns] = React.useState<{ id: string; src: string }[]>([]);

  const srcRatio = source?.width && source?.height ? source.width / source.height : 16 / 9;
  const ratioStr = closestRatio(source?.width, source?.height);
  const duration = Math.max(1, Math.min(120, Math.round(source?.durationSec ?? 5)));
  const origMb = Math.max(1, Math.round(duration * 1.6 * 10) / 10);
  const targetMb = s.targetMb || Math.max(0.5, Math.round(origMb * 0.4 * 10) / 10);
  const mask = React.useMemo(() => (slug === 'inpaint' ? renderMask(s.strokes) : { dataUrl: '', coverage: 0 }), [slug, s.strokes]);

  const maxRes = me?.plan.maxResolution ?? '720p';
  const lockedRes = (['1080p', '4K'] as const).filter((r) => (RES_RANK[r] ?? 0) > (RES_RANK[maxRes] ?? 0));

  // ---- params (must satisfy toolSchemas['edit.image' | 'edit.video']; extra keys are stored for the job)
  const params: Record<string, unknown> = React.useMemo(() => {
    if (kind === 'image') {
      const base: Record<string, unknown> = { tool: slug, scale: slug === 'upscale-image' ? s.scale : 1, aspectRatio: slug === 'outpaint' ? s.target : ratioStr };
      if (slug === 'upscale-image') Object.assign(base, { faceEnhance: s.faceEnhance });
      if (slug === 'remove-bg') Object.assign(base, { output: s.bgMode, background: s.bgMode === 'color' ? s.bg : 'none', refineEdges: s.refine });
      if (slug === 'inpaint') Object.assign(base, { maskCoverage: mask.coverage, maskStrokes: s.strokes });
      if (slug === 'outpaint') Object.assign(base, { direction: s.direction, expand: s.zoom });
      if (slug === 'relight') Object.assign(base, { lightX: +s.lx.toFixed(2), lightY: +s.ly.toFixed(2), temperature: s.temp, intensity: s.lightPower });
      return base;
    }
    const base: Record<string, unknown> = { tool: slug, duration, targetResolution: slug === 'upscale-video' ? s.res : '1080p', aspectRatio: slug === 'reframe' ? s.reframe : ratioStr };
    if (slug === 'upscale-video') Object.assign(base, { resolution: s.res, denoise: s.denoise });
    if (slug === 'stabilize') Object.assign(base, { strength: s.strength, mode: s.stabMode, cropEdges: s.cropEdges });
    if (slug === 'color') Object.assign(base, { lut: s.lut, intensity: s.lutIntensity, autoWhiteBalance: s.autoWb });
    if (slug === 'reframe') Object.assign(base, { focusX: +s.fx.toFixed(2), focusY: +s.fy.toFixed(2), tracking: s.tracking });
    if (slug === 'compress') Object.assign(base, { quality: s.quality, targetMb, format: s.format });
    return base;
  }, [kind, slug, s, ratioStr, duration, mask.coverage, targetMb]);

  const autoPrompt = `${toolName}${slug === 'upscale-image' ? ` · ${s.scale}×` : slug === 'upscale-video' ? ` · ${s.res}` : slug === 'reframe' ? ` · ${s.reframe}` : ''}`;
  const g = useStudioGenerate({
    tool: schemaOf(slug),
    params,
    // inpaint / outpaint: the prompt goes to the model, so only what the user wrote (an empty fill matches the surroundings)
    prompt: prompt.trim() || (slug === 'inpaint' || slug === 'outpaint' || slug === 'relight' ? '' : autoPrompt),
    inputs: source ? [toInput(source, 'source')] : [],
    requirePrompt: false,
    requireInputs: 1,
    extraValid: slug !== 'inpaint' || s.strokes.length > 0,
    onCreated: (gen) => source && setRuns((r) => [{ id: gen.id, src: source.url }, ...r]),
  });

  // latest finished result for the current source (shares the ResultsPanel query → same cache)
  const list = useGenerations({ limit: 60, toolPrefix: 'edit.' });
  const result: Generation | undefined = React.useMemo(() => {
    if (!source) return undefined;
    const ids = runs.filter((r) => r.src === source.url).map((r) => r.id);
    return list.data?.items.find((x) => ids.includes(x.id) && x.status === 'succeeded' && x.outputs.length > 0);
  }, [list.data, runs, source]);
  React.useEffect(() => { if (result) setView('compare'); }, [result?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const flags = useFlags();
  const disabledHint = !source ? t('hint.needSource') : slug === 'inpaint' && !s.strokes.length ? t('inpaint.needMask') : null;

  const toolSwitcher = (
    <Select
      ariaLabel={t('switchTool')}
      value={slug}
      onValueChange={(v) => {
        const keep = source && editToolKind[v as EditToolSlug] === kind && !source.url.startsWith('data:') ? `?src=${encodeURIComponent(source.url)}` : '';
        router.push(`/app/edit/${v}${keep}`);
      }}
      options={editTools.filter((x) => x === slug || !notReady(x, flags)).map((x) => {
        const d = getTool(x);
        const soon = editToolSoon(x) && x !== slug;
        return { value: x, disabled: soon, label: <span className="inline-flex items-center gap-2"><Icon name={d?.icon ?? 'sparkles'} className="size-4 text-text-muted" />{d ? l10n(d.name, locale) : x}{editToolSoon(x) && <span className="rounded-full bg-surface-3 px-1.5 py-px text-[10px] text-text-muted">{tc('comingSoon')}</span>}</span> };
      })}
    />
  );

  const panel = (
    <>
      <SettingGroup label={t(kind === 'image' ? 'sourceImage' : 'sourceVideo')}>
        <SourcePicker value={source} onChange={(r) => { setSource(r); set({ strokes: [] }); }} kind={kind} />
      </SettingGroup>
      <ToolControls slug={slug} s={s} set={set} locked={lockedRes} onLocked={() => openModal('upgrade', { reason: 'resolution_locked' })}
        source={source} origMb={origMb} targetMb={targetMb} coverage={mask.coverage} />
      {(slug === 'inpaint' || slug === 'outpaint' || slug === 'relight') && (
        <SettingGroup label={t(`${slug}.promptLabel`)} hint={t(`${slug}.promptHint`)}>
          <PromptBox value={prompt} onChange={setPrompt} minRows={2} maxLength={600} placeholder={t(`${slug}.promptPlaceholder`)} ariaLabel={t(`${slug}.promptLabel`)} />
        </SettingGroup>
      )}
    </>
  );

  const footer = (
    <div className="space-y-2">
      {disabledHint ? <p className="text-center t-caption text-text-muted" data-testid="edit-hint">{disabledHint}</p> : null}
      <GenerateButton {...g.buttonProps} label={t('apply')} testId="edit-generate" />
    </div>
  );

  return (
    <StudioLayout
      header={toolSwitcher}
      panel={panel}
      footer={footer}
      mobileSummary={<span>{autoPrompt}</span>}
      results={
        <div className="space-y-6 p-3 lg:p-0">
          <section className="rounded-lg border border-line bg-surface-1 p-3 md:p-4" aria-labelledby="edit-title" data-testid="edit-stage-card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-3"><Icon name={tool?.icon ?? 'sparkles'} className="size-4" /></span>
                <div className="min-w-0">
                  <h1 id="edit-title" className="truncate text-[17px] font-semibold text-text">{toolName}</h1>
                  <p className="truncate t-caption text-text-muted">{tool ? l10n(tool.description, locale) : ''}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {result ? <Badge variant="success">{t('compare.result')}</Badge> : source ? <Badge>{t('compare.preview')}</Badge> : null}
                {(slug === 'inpaint' || slug === 'outpaint' || slug === 'reframe') && source ? (
                  <Segmented size="sm" value={view} onChange={setView} ariaLabel={t('viewLabel')}
                    options={[{ value: 'edit', label: <><Layers className="size-3.5" />{t(`${slug}.editView`)}</> }, { value: 'compare', label: <><Eye className="size-3.5" />{t('compare.short')}</> }]} />
                ) : null}
              </div>
            </div>
            <Stage slug={slug} source={source} s={s} set={set} view={view} srcRatio={srcRatio} result={result} mask={mask.dataUrl} active={g.active} onSource={setSource} />
          </section>
          <ResultsPanel
            filters={{ toolPrefix: 'edit.' }}
            actions={kind === 'image' ? imageActions : videoActions}
            communityKind={kind}
            how={[1, 2, 3].map((i) => ({ title: t(`how.${i}.title`), body: t(`how.${i}.body`) }))}
          />
        </div>
      }
    />
  );
}

// ------------------------------------------------------------------ controls (panel)
function ToolControls({ slug, s, set, locked, onLocked, source, origMb, targetMb, coverage }: {
  slug: EditToolSlug; s: S; set: (p: Partial<S>) => void; locked: string[]; onLocked: () => void; source: RefItem | null; origMb: number; targetMb: number; coverage: number;
}) {
  const t = useTranslations('edit');
  switch (slug) {
    case 'upscale-image': {
      const w = source?.width ?? 1024;
      const h = source?.height ?? 1024;
      return (
        <SettingGroup label={t('upscale.factor')} hint={<span dir="ltr" className="font-mono">{w}×{h} → {w * s.scale}×{h * s.scale}</span>}>
          <OptionChips value={s.scale} onChange={(v) => set({ scale: v })} options={[2, 4] as (2 | 4)[]} ariaLabel={t('upscale.factor')} format={(v) => `${v}×`} />
          <div className="mt-2"><SettingRow label={t('upscale.face')} hint={t('upscale.faceHint')}><Switch checked={s.faceEnhance} onCheckedChange={(v) => set({ faceEnhance: v })} aria-label={t('upscale.face')} /></SettingRow></div>
        </SettingGroup>
      );
    }
    case 'upscale-video':
      return (
        <SettingGroup label={t('upscale.target')} hint={locked.length ? t('upscale.lockedHint') : undefined}>
          <OptionChips value={s.res} onChange={(v) => set({ res: v })} options={['1080p', '4K'] as ('1080p' | '4K')[]} locked={locked as ('1080p' | '4K')[]} onLocked={onLocked} ariaLabel={t('upscale.target')} />
          <div className="mt-2"><SettingRow label={t('upscale.denoise')}><Switch checked={s.denoise} onCheckedChange={(v) => set({ denoise: v })} aria-label={t('upscale.denoise')} /></SettingRow></div>
        </SettingGroup>
      );
    case 'remove-bg':
      return (
        <SettingGroup label={t('removeBg.output')}>
          <OptionChips value={s.bgMode} onChange={(v) => set({ bgMode: v })} options={['transparent', 'color'] as S['bgMode'][]} ariaLabel={t('removeBg.output')} format={(v) => t(`removeBg.${v}`)} />
          {s.bgMode === 'color' && (
            <div role="radiogroup" aria-label={t('removeBg.colour')} className="mt-3 flex gap-2">
              {bgSwatches.map((b) => (
                <button key={b.id} type="button" role="radio" aria-checked={s.bg === b.id} aria-label={t(`removeBg.swatch.${b.id}`)} onClick={() => set({ bg: b.id })}
                  className={cn('size-10 rounded-full border border-line', s.bg === b.id && 'ring-2 ring-ultra ring-offset-2 ring-offset-surface-2')} style={{ background: b.css }} />
              ))}
            </div>
          )}
          <div className="mt-2"><SettingRow label={t('removeBg.refine')} hint={t('removeBg.refineHint')}><Switch checked={s.refine} onCheckedChange={(v) => set({ refine: v })} aria-label={t('removeBg.refine')} /></SettingRow></div>
        </SettingGroup>
      );
    case 'inpaint':
      return (
        <SettingGroup label={t('inpaint.brush')} hint={coverage ? t('inpaint.coverage', { n: coverage }) : t('inpaint.paintHint')}>
          <BrushTools s={s} set={set} />
        </SettingGroup>
      );
    case 'outpaint':
      return (
        <>
          <SettingGroup label={t('outpaint.direction')}>
            <OptionChips value={s.direction} onChange={(v) => set({ direction: v })} options={['all', 'left', 'right', 'up', 'down'] as Dir[]} ariaLabel={t('outpaint.direction')} format={(v) => t(`outpaint.dir.${v}`)} />
          </SettingGroup>
          <SettingGroup label={t('outpaint.ratio')}>
            <OptionChips value={s.target} onChange={(v) => set({ target: v })} options={['16:9', '9:16', '1:1', '4:5', '21:9']} ariaLabel={t('outpaint.ratio')} />
            <div className="mt-3 flex items-center justify-between t-caption text-text-muted"><span>{t('outpaint.amount')}</span><span className="font-mono" dir="ltr">{Math.round((s.zoom - 1) * 100)}%</span></div>
            <Slider className="mt-1" min={1.1} max={2} step={0.05} value={[s.zoom]} onValueChange={([v]) => set({ zoom: v })} aria-label={t('outpaint.amount')} />
          </SettingGroup>
        </>
      );
    case 'relight': {
      const pos = `${Math.round(s.lx * 100)}%, ${Math.round(s.ly * 100)}%`;
      return (
        <>
          <SettingGroup label={t('relight.direction')} hint={t('relight.padHint')}>
            <LightPad x={s.lx} y={s.ly} onChange={(lx, ly) => set({ lx, ly })} label={t('relight.direction')} valueText={pos} />
            <div className="mt-3 grid grid-cols-4 gap-1">
              {([['left', 0.1, 0.5], ['top', 0.5, 0.08], ['right', 0.9, 0.5], ['front', 0.5, 0.5]] as const).map(([k, x, y]) => (
                <button key={k} type="button" onClick={() => set({ lx: x, ly: y })} className="h-8 rounded-sm bg-surface-3 t-caption text-text-muted hover:text-text">{t(`relight.preset.${k}`)}</button>
              ))}
            </div>
          </SettingGroup>
          <SettingGroup label={t('relight.temperature')} action={<span className="t-caption font-mono text-text" dir="ltr">{s.temp}K</span>}>
            <Slider min={2700} max={9000} step={100} value={[s.temp]} onValueChange={([v]) => set({ temp: v })} aria-label={t('relight.temperature')} />
            <div className="mt-1 flex justify-between t-caption text-text-muted"><span>{t('relight.warm')}</span><span>{t('relight.cool')}</span></div>
            <div className="mt-3 flex items-center justify-between t-caption text-text-muted"><span>{t('relight.power')}</span><span className="font-mono" dir="ltr">{s.lightPower}%</span></div>
            <Slider className="mt-1" min={0} max={100} step={5} value={[s.lightPower]} onValueChange={([v]) => set({ lightPower: v })} aria-label={t('relight.power')} />
          </SettingGroup>
        </>
      );
    }
    case 'stabilize':
      return (
        <SettingGroup label={t('stabilize.strength')} action={<span className="t-caption font-mono text-text" dir="ltr">{s.strength}%</span>}>
          <Slider min={0} max={100} step={5} value={[s.strength]} onValueChange={([v]) => set({ strength: v })} aria-label={t('stabilize.strength')} />
          <div className="mt-3"><OptionChips value={s.stabMode} onChange={(v) => set({ stabMode: v })} options={['smooth', 'tripod'] as S['stabMode'][]} ariaLabel={t('stabilize.mode')} format={(v) => t(`stabilize.${v}`)} /></div>
          <div className="mt-2"><SettingRow label={t('stabilize.crop')} hint={t('stabilize.cropHint')}><Switch checked={s.cropEdges} onCheckedChange={(v) => set({ cropEdges: v })} aria-label={t('stabilize.crop')} /></SettingRow></div>
        </SettingGroup>
      );
    case 'color':
      return (
        <SettingGroup label={t('color.look')}>
          <div role="radiogroup" aria-label={t('color.look')} className="grid grid-cols-4 gap-2" data-testid="lut-chips">
            {luts.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={s.lut === l.id} onClick={() => set({ lut: l.id })} className={cn('group flex flex-col gap-1 rounded-sm p-1 text-start', s.lut === l.id ? 'bg-surface-3 ring-1 ring-text/40' : 'hover:bg-surface-3')}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={source?.thumbUrl ?? sampleStillUrl('/samples/videos/vid-01.jpg', 240)} alt="" loading="lazy" className="aspect-square w-full rounded-[6px] object-cover" style={{ filter: l.filter(1) }} />
                <span className={cn('truncate text-[11px] font-semibold', s.lut === l.id ? 'text-text' : 'text-text-muted')}>{t(`color.luts.${l.id}`)}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between t-caption text-text-muted"><span>{t('color.intensity')}</span><span className="font-mono" dir="ltr">{s.lutIntensity}%</span></div>
          <Slider className="mt-1" min={0} max={100} step={5} value={[s.lutIntensity]} onValueChange={([v]) => set({ lutIntensity: v })} aria-label={t('color.intensity')} />
          <div className="mt-2"><SettingRow label={t('color.autoWb')}><Switch checked={s.autoWb} onCheckedChange={(v) => set({ autoWb: v })} aria-label={t('color.autoWb')} /></SettingRow></div>
        </SettingGroup>
      );
    case 'reframe':
      return (
        <SettingGroup label={t('reframe.ratio')} hint={t('reframe.focusHint')}>
          <OptionChips value={s.reframe} onChange={(v) => set({ reframe: v })} options={['9:16', '1:1', '4:5'] as S['reframe'][]} ariaLabel={t('reframe.ratio')} />
          <div className="mt-2"><SettingRow label={t('reframe.tracking')} hint={t('reframe.trackingHint')}><Switch checked={s.tracking} onCheckedChange={(v) => set({ tracking: v })} aria-label={t('reframe.tracking')} /></SettingRow></div>
          <button type="button" onClick={() => set({ fx: 0.5, fy: 0.5 })} className="mt-1 inline-flex h-8 items-center gap-1.5 t-caption text-text-muted hover:text-text"><RotateCcw className="size-3.5" />{t('reframe.center')}</button>
        </SettingGroup>
      );
    case 'compress':
      return (
        <SettingGroup label={t('compress.quality')}>
          <OptionChips value={s.quality} onChange={(v) => set({ quality: v, targetMb: 0 })} options={['high', 'balanced', 'small'] as S['quality'][]} ariaLabel={t('compress.quality')} format={(v) => t(`compress.${v}`)} />
          <div className="mt-3 flex items-center justify-between t-caption text-text-muted"><span>{t('compress.target')}</span><span className="font-mono text-text" dir="ltr">{targetMb} MB</span></div>
          <Slider className="mt-1" min={0.5} max={origMb} step={0.1} value={[targetMb]} onValueChange={([v]) => set({ targetMb: +v.toFixed(1) })} aria-label={t('compress.target')} />
          <p className="mt-2 t-caption text-text-muted" dir="ltr"><span className="font-mono">{origMb} MB → {targetMb} MB</span> · −{Math.max(0, Math.round((1 - targetMb / origMb) * 100))}%</p>
          <div className="mt-3"><Select ariaLabel={t('compress.format')} value={s.format} onValueChange={(v) => set({ format: v as S['format'] })}
            options={[{ value: 'h264', label: 'MP4 · H.264' }, { value: 'h265', label: 'MP4 · H.265' }, { value: 'webm', label: 'WebM · VP9' }]} /></div>
        </SettingGroup>
      );
  }
}

function BrushTools({ s, set, compact }: { s: S; set: (p: Partial<S>) => void; compact?: boolean }) {
  const t = useTranslations('edit');
  return (
    <div className={cn('flex flex-col gap-3', compact && 'flex-row flex-wrap items-center')}>
      {!compact && (
        <div>
          <div className="flex items-center justify-between t-caption text-text-muted"><span>{t('inpaint.size')}</span><span className="font-mono" dir="ltr">{s.brush}</span></div>
          <Slider className="mt-1" min={2} max={24} step={1} value={[s.brush]} onValueChange={([v]) => set({ brush: v })} aria-label={t('inpaint.size')} />
        </div>
      )}
      <Segmented size="sm" value={s.erase ? 'erase' : 'brush'} onChange={(v) => set({ erase: v === 'erase' })} ariaLabel={t('inpaint.mode')} className={compact ? undefined : 'flex w-full [&>button]:flex-1'}
        options={[{ value: 'brush', label: <><Brush className="size-3.5" />{t('inpaint.paint')}</> }, { value: 'erase', label: <><Eraser className="size-3.5" />{t('inpaint.eraser')}</> }]} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => set({ strokes: s.strokes.slice(0, -1) })} disabled={!s.strokes.length} className="inline-flex h-9 items-center gap-1.5 rounded-sm px-2.5 t-label text-text-muted hover:bg-surface-3 hover:text-text disabled:opacity-40" data-testid="mask-undo">
          <Undo2 className="size-4" />{t('inpaint.undo')}
        </button>
        <button type="button" onClick={() => set({ strokes: [] })} disabled={!s.strokes.length} className="inline-flex h-9 items-center gap-1.5 rounded-sm px-2.5 t-label text-text-muted hover:bg-surface-3 hover:text-text disabled:opacity-40" data-testid="mask-clear">
          <Trash2 className="size-4" />{t('inpaint.clear')}
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ stage (preview / compare)
function SourceMedia({ item, style, className, videoRef, fit = 'contain' }: { item: { url: string; kind: string; thumbUrl?: string }; style?: React.CSSProperties; className?: string; videoRef?: React.Ref<HTMLVideoElement>; fit?: 'contain' | 'cover' }) {
  const cls = cn('absolute inset-0 size-full', fit === 'cover' ? 'object-cover' : 'object-contain', className);
  if (item.kind === 'video') return <video ref={videoRef} src={item.url} poster={item.thumbUrl} autoPlay muted loop playsInline className={cls} style={style} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={item.url} alt="" draggable={false} className={cls} style={style} />;
}

function Stage({ slug, source, s, set, view, srcRatio, result, mask, active, onSource }: {
  slug: EditToolSlug; source: RefItem | null; s: S; set: (p: Partial<S>) => void; view: 'edit' | 'compare'; srcRatio: number;
  result?: Generation; mask: string; active: Generation | null; onSource: (r: RefItem | null) => void;
}) {
  const t = useTranslations('edit');
  const reduce = useReducedMotion();
  const a = React.useRef<HTMLVideoElement>(null);
  const b = React.useRef<HTMLVideoElement>(null);

  // keep the two compare videos in sync
  React.useEffect(() => {
    const master = a.current;
    if (!master) return;
    const sync = () => { const sl = b.current; if (sl && Math.abs(sl.currentTime - master.currentTime) > 0.15) sl.currentTime = master.currentTime; };
    master.addEventListener('timeupdate', sync);
    return () => master.removeEventListener('timeupdate', sync);
  });

  if (!source) {
    return (
      <div className="grid aspect-video place-items-center rounded-md border border-dashed border-line bg-surface-2 p-6 text-center" data-testid="edit-empty-stage">
        <div className="max-w-xs space-y-3">
          <p className="t-body text-text-muted">{t('hint.empty')}</p>
          <div className="mx-auto max-w-[280px]"><SourcePicker value={null} onChange={onSource} kind={editToolKind[slug]} testId="stage-source" /></div>
        </div>
      </div>
    );
  }

  const isVideo = source.kind === 'video';
  const ratio = Math.max(0.5, Math.min(2.4, srcRatio));
  const out = result?.outputs[0];
  const pending = active ? (
    <div className="absolute inset-x-3 bottom-3 z-10 rounded-md bg-scrim p-2.5 backdrop-blur" data-testid="edit-progress">
      <div className="mb-1.5 flex justify-between t-caption text-bone"><span>{t('processing')}</span><span className="font-mono" dir="ltr">{active.progress}%</span></div>
      <Progress value={active.progress} />
    </div>
  ) : null;

  // ---- tool editors
  if (view === 'edit' && slug === 'inpaint') {
    return (
      <div className="space-y-3">
        <div className="relative mx-auto max-h-[62dvh] overflow-hidden rounded-md bg-surface-2" style={{ aspectRatio: String(ratio), maxWidth: `calc(62dvh * ${ratio})` }}>
          <SourceMedia item={source} />
          <BrushCanvas strokes={s.strokes} onChange={(strokes) => set({ strokes })} size={s.brush} erase={s.erase} />
          {pending}
        </div>
        <BrushTools s={s} set={set} compact />
      </div>
    );
  }
  if (view === 'edit' && slug === 'reframe') {
    const tr = ratioValue(s.reframe);
    const c = cropRect(ratio, tr, s.fx, s.fy);
    return (
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <PointPad x={s.fx} y={s.fy} onChange={(fx, fy) => set({ fx, fy })} label={t('reframe.focus')} className="relative min-w-0 flex-1 overflow-hidden rounded-md bg-surface-2" testId="focus-pad"
          handle={<span className="grid size-8 place-items-center rounded-full border-2 border-bone bg-scrim"><span className="size-2 rounded-full bg-bone" /></span>}>
          <div style={{ aspectRatio: String(ratio) }} className="relative w-full">
            <SourceMedia item={source} style={{ filter: 'brightness(.4)' }} />
            <div className="absolute overflow-hidden outline outline-2 outline-bone" style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }}>
              <div className="absolute" style={{ width: `${100 / c.w}%`, height: `${100 / c.h}%`, left: `${(-c.x / c.w) * 100}%`, top: `${(-c.y / c.h) * 100}%` }}>
                <SourceMedia item={source} />
              </div>
            </div>
          </div>
        </PointPad>
        <div className="mx-auto w-28 shrink-0 md:w-36">
          <div className="relative overflow-hidden rounded-md border-4 border-surface-3 bg-surface-2" style={{ aspectRatio: String(tr) }} aria-label={t('reframe.preview')} role="img">
            <SourceMedia item={source} fit="cover" style={{ objectPosition: `${s.fx * 100}% ${s.fy * 100}%` }} />
          </div>
          <p className="mt-1.5 text-center t-caption font-mono text-text-muted" dir="ltr">{s.reframe}</p>
        </div>
      </div>
    );
  }
  if (slug === 'outpaint') {
    const tr = ratioValue(s.target);
    const fitW = Math.min(1, ratio / tr) / s.zoom; // width fraction of the frame
    const fitH = Math.min(1, tr / ratio) / s.zoom;
    const jx = s.direction === 'left' ? 'flex-end' : s.direction === 'right' ? 'flex-start' : 'center';
    const jy = s.direction === 'up' ? 'flex-end' : s.direction === 'down' ? 'flex-start' : 'center';
    const frame = (extended: boolean) => (
      <div className="absolute inset-0 flex" dir="ltr" style={{ justifyContent: jx, alignItems: jy, background: extended ? undefined : 'var(--surface-2)' }}>
        {extended && <SourceMedia item={source} fit="cover" style={{ filter: 'blur(18px) saturate(1.1)', transform: 'scale(1.15)' }} />}
        <div className={cn('relative', extended && 'outline-dashed outline-2 outline-bone/70')} style={{ width: `${fitW * 100}%`, height: `${fitH * 100}%` }}>
          <SourceMedia item={source} fit="cover" />
        </div>
      </div>
    );
    return (
      <div className="relative mx-auto max-h-[62dvh]" style={{ aspectRatio: String(tr), maxWidth: `calc(62dvh * ${tr})` }}>
        {view === 'edit' && !out ? (
          <div className="absolute inset-0 overflow-hidden rounded-md" data-testid="outpaint-preview">{frame(true)}</div>
        ) : (
          <CompareSlider ratio={tr} className="absolute inset-0" before={frame(false)} after={out ? <SourceMedia item={out} fit="cover" /> : frame(true)} />
        )}
        {pending}
      </div>
    );
  }

  // ---- compare (all other tools)
  let beforeStyle: React.CSSProperties | undefined;
  let after: React.ReactNode;
  if (out) {
    after = <SourceMedia item={out} videoRef={b} />;
  } else {
    switch (slug) {
      case 'upscale-image':
      case 'upscale-video':
        beforeStyle = { filter: 'blur(1.4px) saturate(.92)' };
        after = <SourceMedia item={source} videoRef={b} style={{ filter: 'contrast(1.08) saturate(1.08)' }} />;
        break;
      case 'remove-bg': {
        const sw = bgSwatches.find((x) => x.id === s.bg)?.css;
        const m = `radial-gradient(ellipse 40% 56% at 50% 56%, black ${s.refine ? 62 : 70}%, transparent ${s.refine ? 74 : 71}%)`;
        after = (
          <div className="absolute inset-0" style={{ background: s.bgMode === 'transparent' ? checkerboard : sw }}>
            <SourceMedia item={source} style={{ WebkitMaskImage: m, maskImage: m }} />
          </div>
        );
        break;
      }
      case 'inpaint':
        after = (
          <>
            <SourceMedia item={source} />
            {mask ? <SourceMedia item={source} style={{ filter: 'blur(14px) saturate(1.1)', WebkitMaskImage: `url(${mask})`, maskImage: `url(${mask})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }} /> : null}
          </>
        );
        break;
      case 'relight': {
        const w = Math.max(-1, Math.min(1, (5600 - s.temp) / 2900));
        const p = s.lightPower / 100;
        const f = w >= 0 ? `sepia(${0.4 * w}) saturate(${1 + 0.25 * w})` : `hue-rotate(${18 * w}deg) saturate(${1 + 0.2 * w})`;
        after = (
          <>
            <SourceMedia item={source} style={{ filter: `${f} brightness(${1 - 0.45 * p}) contrast(${1 + 0.1 * p})` }} />
            <div aria-hidden className="absolute inset-0 mix-blend-overlay" style={{ background: `radial-gradient(circle at ${s.lx * 100}% ${s.ly * 100}%, var(--bone) 0%, color-mix(in oklab, var(--bone) ${Math.round(40 + 50 * p)}%, transparent) ${Math.round(20 + 15 * p)}%, transparent ${Math.round(55 + 30 * p)}%)` }} />
            <div aria-hidden className="absolute inset-0 mix-blend-soft-light" style={{ background: `radial-gradient(circle at ${s.lx * 100}% ${s.ly * 100}%, color-mix(in oklab, var(--bone) ${Math.round(50 * p)}%, transparent) 0%, transparent 70%)` }} />
          </>
        );
        break;
      }
      case 'stabilize':
        after = <SourceMedia item={source} videoRef={b} style={{ transform: `scale(${s.cropEdges ? 1.06 : 1})` }} />;
        break;
      case 'color': {
        const l = luts.find((x) => x.id === s.lut) ?? luts[0];
        after = <SourceMedia item={source} videoRef={b} style={{ filter: l.filter(s.lutIntensity / 100) }} />;
        break;
      }
      case 'reframe': {
        const c = cropRect(ratio, ratioValue(s.reframe), s.fx, s.fy);
        after = (
          <>
            <SourceMedia item={source} videoRef={b} style={{ filter: 'brightness(.35)' }} />
            <div className="absolute outline outline-2 outline-bone" style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }} />
          </>
        );
        break;
      }
      case 'compress': {
        const q = s.quality === 'high' ? 0.15 : s.quality === 'balanced' ? 0.45 : 0.9;
        after = <SourceMedia item={source} videoRef={b} style={{ filter: `blur(${q}px) saturate(${1 - q * 0.08})` }} />;
        break;
      }
    }
  }
  const shaky = slug === 'stabilize' && !out && !reduce;
  const amp = 1 + s.strength / 40;
  const beforeNode = shaky ? (
    <motion.div className="absolute inset-0" animate={{ x: [0, -3 * amp, 2 * amp, -2 * amp, 3 * amp, 0], y: [0, 2 * amp, -3 * amp, 1, -1 * amp, 0], rotate: [0, -0.4, 0.3, -0.2, 0.4, 0] }} transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}>
      <SourceMedia item={source} videoRef={a} style={{ transform: 'scale(1.06)' }} />
    </motion.div>
  ) : <SourceMedia item={source} videoRef={isVideo ? a : undefined} style={beforeStyle} />;

  return (
    <div className="relative mx-auto max-h-[62dvh]" style={{ aspectRatio: String(ratio), maxWidth: `calc(62dvh * ${ratio})` }}>
      <CompareSlider ratio={ratio} className="absolute inset-0" before={beforeNode} after={after} afterLabel={out ? t('compare.result') : t('compare.after')} />
      {pending}
    </div>
  );
}
