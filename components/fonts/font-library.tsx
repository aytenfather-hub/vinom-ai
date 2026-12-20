'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/controls';
import { useFeature } from '@/lib/api/catalog';
import { fonts, fontPairs, getFont, FONTS_CSS, type FontDef } from '@/lib/fonts/catalog';
import { cn } from '@/lib/utils';

import { useSessionState } from '@/lib/use-session-state';
type Filter = 'all' | 'arabic' | 'latin';

/** /app/fonts — font library (flag `fonts.library`): live preview, ready Arabic+English pairs, text as a PNG layer. */
export function FontLibrary() {
  const on = useFeature('fonts.library');
  const t = useTranslations('fonts');
  const locale = useLocale();
  const [text, setText] = React.useState('');
  const [size, setSize] = React.useState(40);
  const [filter, setFilter] = useSessionState<Filter>('filter', 'all');
  const [layerFont, setLayerFont] = React.useState<FontDef>(fonts[0]);
  if (!on) return <div className="mx-auto max-w-3xl p-6 t-body text-text-muted" data-testid="fonts-soon">{t('soon')}</div>;
  const shown = fonts.filter((f) => filter === 'all' || f.script === filter);
  return (
    <div className="container-page flex flex-col gap-8 py-8" data-testid="font-library">
      {/* our own copy of the fonts; loaded only on this page */}
      <link rel="stylesheet" href={FONTS_CSS} />
      <header>
        <h1 className="t-display-m text-text">{t('title')}</h1>
        <p className="t-body text-text-muted">{t('subtitle')}</p>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('typeHere')} className="max-w-md" data-testid="font-text" />
        <div className="flex w-48 items-center gap-2"><span className="t-caption text-text-muted">{t('size')}</span><Slider min={16} max={96} step={2} value={[size]} onValueChange={(v) => setSize(v[0])} aria-label={t('size')} /></div>
        <div className="flex gap-1" role="radiogroup" aria-label={t('filter')}>
          {(['all', 'arabic', 'latin'] as Filter[]).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={filter === f} onClick={() => setFilter(f)} className={cn('rounded-md border px-3 py-1.5 t-label', filter === f ? 'border-text bg-surface-2 text-text' : 'border-line text-text-muted')}>{t(`filters.${f}`)}</button>
          ))}
        </div>
      </div>

      <section aria-labelledby="pairs-title">
        <h2 id="pairs-title" className="mb-3 t-label text-text">{t('pairs')}</h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {fontPairs.map((p) => {
            const h = getFont(p.heading)!; const b = getFont(p.body)!;
            return (
              <div key={p.id} className="rounded-lg border border-line bg-surface-1 p-4" data-testid={`pair-${p.id}`}>
                <p className="t-caption text-text-muted">{p.mood[locale === 'ar' ? 'ar' : 'en']}</p>
                <p style={{ fontFamily: `'${h.family}'`, fontWeight: 700 }} className="mt-2 text-[26px] leading-tight text-text" dir="rtl">{text || 'عرض الصيف وصل'}</p>
                <p style={{ fontFamily: `'${b.family}'` }} className="mt-1 text-[15px] text-text-muted" dir="ltr">{'Summer offer is here — 30% off'}</p>
                <p className="mt-3 t-caption text-text-muted" dir="ltr">{h.family} + {b.family}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="all-title">
        <h2 id="all-title" className="mb-3 t-label text-text">{t('all', { n: shown.length })}</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((f) => (
            <button key={f.id} type="button" onClick={() => setLayerFont(f)} className={cn('rounded-lg border p-4 text-start', layerFont.id === f.id ? 'border-text bg-surface-2' : 'border-line bg-surface-1 hover:bg-surface-2')} data-testid={`font-${f.id}`}>
              <span className="flex items-center justify-between t-caption text-text-muted"><span dir="ltr">{f.family}</span><span>{t(`cats.${f.category}`)} · {f.weights.join('/')}</span></span>
              <span style={{ fontFamily: `'${f.family}'`, fontSize: size }} className="mt-2 block truncate leading-snug text-text" dir={f.script === 'arabic' ? 'rtl' : 'ltr'}>{text || f.sample}</span>
            </button>
          ))}
        </div>
      </section>

      <TextLayer font={layerFont} initial={text} />
      <p className="t-caption text-text-muted">{t('license')}</p>
    </div>
  );
}

/** Text as a layer: renders the text with the chosen font on a transparent canvas and downloads a PNG. */
function TextLayer({ font, initial }: { font: FontDef; initial: string }) {
  const t = useTranslations('fonts.layer');
  const [text, setText] = React.useState(initial || font.sample);
  const [color, setColor] = React.useState('#ffffff');
  const [weight, setWeight] = React.useState(font.weights.includes(700) ? 700 : font.weights[0]);
  React.useEffect(() => { setWeight(font.weights.includes(700) ? 700 : font.weights[0]); }, [font]);
  const download = async () => {
    const px = 160;
    const spec = `${weight} ${px}px '${font.family}'`;
    await document.fonts.load(spec, text);
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    ctx.font = spec;
    const w = Math.ceil(ctx.measureText(text).width) + 80;
    c.width = Math.min(8000, w); c.height = Math.ceil(px * 1.6);
    const g = c.getContext('2d')!;
    g.font = spec; g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.direction = font.script === 'arabic' ? 'rtl' : 'ltr';
    g.fillText(text, c.width / 2, c.height / 2);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `vinom-text-${font.id}.png`;
    a.click();
  };
  return (
    <section aria-labelledby="layer-title" className="rounded-lg border border-line bg-surface-1 p-4" data-testid="text-layer">
      <h2 id="layer-title" className="t-label text-text">{t('title', { font: font.family })}</h2>
      <p className="t-caption text-text-muted">{t('hint')}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Input value={text} onChange={(e) => setText(e.target.value)} className="max-w-md" aria-label={t('text')} />
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label={t('color')} className="size-10 cursor-pointer rounded" />
        {font.weights.length > 1 ? (
          <div className="flex gap-1">{font.weights.map((w) => <button key={w} type="button" onClick={() => setWeight(w)} className={cn('rounded-md border px-2.5 py-1 t-caption', weight === w ? 'border-text text-text' : 'border-line text-text-muted')}>{w}</button>)}</div>
        ) : null}
        <Button onClick={download} data-testid="layer-download"><Download />{t('download')}</Button>
      </div>
      <div className="mt-3 rounded-md bg-[repeating-conic-gradient(#3333_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-6 text-center">
        <span style={{ fontFamily: `'${font.family}'`, fontWeight: weight, color }} className="text-[48px]" dir={font.script === 'arabic' ? 'rtl' : 'ltr'}>{text}</span>
      </div>
    </section>
  );
}
