'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ImagePlus, Loader2, Plus, Printer, Sparkles, Wand2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { MediaPickerPopover, type RefItem } from '@/components/studio/reference-uploader';
import { api } from '@/lib/api/client';
import { useFeature } from '@/lib/api/catalog';
import { extractPalette, inkOn } from '@/lib/brand/palette';
import { fontPairs, FONTS_CSS, getFont } from '@/lib/fonts/catalog';
import { cn } from '@/lib/utils';

interface BrandKit { name: string; logoAssetId: string | null; colors: string[]; headingFont: string | null; bodyFont: string | null; tone: string; useInPrompts: boolean }
const EMPTY: BrandKit = { name: '', logoAssetId: null, colors: [], headingFont: null, bodyFont: null, tone: '', useInPrompts: true };
const TONES = ['friendly', 'premium', 'bold', 'professional', 'playful', 'calm'] as const;

/** Pixels of an image URL, downscaled (the browser does the work; nothing is sent anywhere). */
async function readPixels(url: string): Promise<{ data: Uint8ClampedArray; w: number; h: number }> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  await img.decode();
  const s = Math.min(1, 96 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * s)), h = Math.max(1, Math.round(img.naturalHeight * s));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}

/**
 * /app/brand — brand identity studio v1 (flag `studio.brand`): logo → colours read from it (in the browser) → font pair →
 * tone → the brand guide. Saved as the user's Brand Kit, which the prompt enhancer already applies to generations.
 */
export function BrandStudio() {
  const on = useFeature('studio.brand');
  const t = useTranslations('brand');
  const locale = useLocale();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['brain', 'kit', 'studio'], queryFn: () => api<{ kit: BrandKit; logoUrl: string | null }>('/api/brain/brand-kit'), enabled: on });
  const [kit, setKit] = React.useState<BrandKit>(EMPTY);
  const [logoUrl, setLogoUrl] = React.useState<string | null>(null);
  const [view, setView] = React.useState<'build' | 'guide'>('build');
  const [reading, setReading] = React.useState(false);
  React.useEffect(() => { if (q.data) { setKit(q.data.kit); setLogoUrl(q.data.logoUrl); } }, [q.data]);
  const save = useMutation({
    mutationFn: (k: BrandKit) => api<{ kit: BrandKit }>('/api/brain/brand-kit', { method: 'PUT', body: k }),
    onSuccess: () => { toast.success(t('saved')); void qc.invalidateQueries({ queryKey: ['brain', 'kit'] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('error')),
  });

  if (!on) return <div className="mx-auto max-w-3xl p-6 t-body text-text-muted" data-testid="brand-soon">{t('soon')}</div>;
  if (q.isLoading) return <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-text-muted" /></div>;

  const set = (p: Partial<BrandKit>) => setKit((k) => ({ ...k, ...p }));
  const pickLogo = async (r: RefItem) => {
    set({ logoAssetId: r.assetId ?? null });
    setLogoUrl(r.url);
    setReading(true);
    try {
      const px = await readPixels(r.url);
      const colors = extractPalette(px.data, px.w, px.h, 5);
      if (colors.length) { set({ logoAssetId: r.assetId ?? null, colors }); toast.success(t('colorsFound', { n: colors.length })); }
      else toast.message(t('noColors'));
    } catch { toast.message(t('noColors')); } finally { setReading(false); }
  };
  const pair = fontPairs.find((p) => p.heading === kit.headingFont && p.body === kit.bodyFont);
  const heading = getFont(kit.headingFont), body = getFont(kit.bodyFont);
  const logoPrompt = encodeURIComponent(t('logoPrompt', { name: kit.name || t('yourBrand') }));
  const toneText = (k: (typeof TONES)[number]) => t(`tones.${k}`);

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-6 px-3 py-6 sm:px-6 print:max-w-none print:p-0" data-testid="brand-studio">
      <link rel="stylesheet" href={FONTS_CSS} />
      <header className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="t-display-m text-text">{t('title')}</h1>
          <p className="mt-1 max-w-2xl t-body text-text-muted">{t('subtitle')}</p>
        </div>
        <div className="flex gap-1 rounded-md border border-line p-1" role="tablist">
          {(['build', 'guide'] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} data-testid={`brand-tab-${v}`}
              className={cn('rounded px-3 py-1.5 t-label', view === v ? 'bg-surface-2 text-text' : 'text-text-muted')}>{t(`tabs.${v}`)}</button>
          ))}
        </div>
      </header>

      {view === 'build' ? (
        <div className="space-y-4">
          <Step n={1} title={t('steps.logo')}>
            <div className="flex flex-wrap items-center gap-3">
              <div className="grid size-24 place-items-center overflow-hidden rounded-lg border border-line bg-[#ffffff]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {logoUrl ? <img src={logoUrl} alt={t('logoAlt')} crossOrigin="anonymous" className="size-full object-contain p-2" data-testid="brand-logo" /> : <ImagePlus className="size-6 text-[#0b0b0f]/40" />}
              </div>
              <MediaPickerPopover kind="image" onPick={pickLogo}>
                <Button variant="secondary" data-testid="brand-pick-logo">{reading ? <Loader2 className="animate-spin" /> : <ImagePlus />}{kit.logoAssetId ? t('changeLogo') : t('pickLogo')}</Button>
              </MediaPickerPopover>
              <Button variant="ghost" asChild><Link href={`/app/image?model=ideogram-4-6&ar=1:1&prompt=${logoPrompt}`}><Wand2 />{t('designLogo')}</Link></Button>
              {kit.logoAssetId ? <Button variant="ghost" size="sm" onClick={() => { set({ logoAssetId: null }); setLogoUrl(null); }} aria-label={t('removeLogo')}><X /></Button> : null}
            </div>
            <label className="mt-4 block max-w-sm t-caption text-text-muted">{t('name')}
              <Input value={kit.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} dir="auto" className="mt-1" data-testid="brand-name" />
            </label>
          </Step>

          <Step n={2} title={t('steps.colors')}>
            <div className="flex flex-wrap items-center gap-3" data-testid="brand-colors">
              {kit.colors.map((c, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <label className="relative block size-14 cursor-pointer overflow-hidden rounded-lg border border-line" style={{ background: c }}>
                    <input type="color" value={c} onChange={(e) => set({ colors: kit.colors.map((x, j) => (j === i ? e.target.value : x)) })} className="absolute inset-0 cursor-pointer opacity-0" aria-label={t('editColor')} />
                  </label>
                  <span className="font-mono t-caption text-text-muted" dir="ltr">{c}</span>
                  <button type="button" className="t-caption text-text-muted hover:text-text" onClick={() => set({ colors: kit.colors.filter((_, j) => j !== i) })}>{t('remove')}</button>
                </div>
              ))}
              {kit.colors.length < 6 ? (
                <button type="button" onClick={() => set({ colors: [...kit.colors, '#ff5a1f'] })} className="grid size-14 place-items-center rounded-lg border border-dashed border-line text-text-muted hover:text-text" aria-label={t('addColor')}><Plus /></button>
              ) : null}
            </div>
            {!kit.colors.length ? <p className="mt-2 t-caption text-text-muted">{t('colorsHint')}</p> : null}
          </Step>

          <Step n={3} title={t('steps.fonts')}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {fontPairs.map((p) => {
                const h = getFont(p.heading)!, b = getFont(p.body)!;
                const sel = pair?.id === p.id;
                return (
                  <button key={p.id} type="button" onClick={() => set({ headingFont: p.heading, bodyFont: p.body })} aria-pressed={sel} data-testid={`brand-pair-${p.id}`}
                    className={cn('rounded-lg border p-3 text-start transition-colors', sel ? 'border-ember bg-surface-2' : 'border-line bg-surface-1 hover:border-text-muted')}>
                    <span className="flex items-center justify-between t-caption text-text-muted">{p.mood[locale === 'ar' ? 'ar' : 'en']}{sel ? <Check className="size-4 text-ember" /> : null}</span>
                    <span className="mt-2 block text-[22px] leading-tight text-text" style={{ fontFamily: `'${h.family}'`, fontWeight: 700 }} dir="auto">{kit.name || t('yourBrand')}</span>
                    <span className="mt-1 block text-[13px] text-text-muted" style={{ fontFamily: `'${b.family}'` }} dir="ltr">{h.family} + {b.family}</span>
                  </button>
                );
              })}
            </div>
          </Step>

          <Step n={4} title={t('steps.tone')}>
            <div className="flex flex-wrap gap-2">
              {TONES.map((k) => (
                <button key={k} type="button" onClick={() => set({ tone: toneText(k) })} aria-pressed={kit.tone === toneText(k)}
                  className={cn('rounded-md border px-3 py-1.5 t-label', kit.tone === toneText(k) ? 'border-text bg-surface-2 text-text' : 'border-line text-text-muted hover:text-text')}>{toneText(k)}</button>
              ))}
            </div>
            <Textarea value={kit.tone} onChange={(e) => set({ tone: e.target.value })} maxLength={300} rows={2} dir="auto" className="mt-3" placeholder={t('tonePlaceholder')} data-testid="brand-tone" />
          </Step>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={() => save.mutate({ ...kit, useInPrompts: true })} disabled={save.isPending} data-testid="brand-save">
              {save.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}{t('save')}
            </Button>
            <Button variant="outline" onClick={() => setView('guide')}>{t('seeGuide')}</Button>
            <p className="t-caption text-text-muted">{t('applies')}</p>
          </div>
        </div>
      ) : (
        <Guide kit={kit} logoUrl={logoUrl} headingFamily={heading?.family} bodyFamily={body?.family} />
      )}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface-1 p-4" aria-label={title}>
      <h2 className="mb-3 flex items-center gap-2 t-label text-text"><span className="grid size-6 place-items-center rounded-full bg-surface-3 t-caption">{n}</span>{title}</h2>
      {children}
    </section>
  );
}

/** The brand guide: one page the owner can print or save as PDF. */
function Guide({ kit, logoUrl, headingFamily, bodyFamily }: { kit: BrandKit; logoUrl: string | null; headingFamily?: string; bodyFamily?: string }) {
  const t = useTranslations('brand');
  const hf = headingFamily ? `'${headingFamily}'` : undefined, bf = bodyFamily ? `'${bodyFamily}'` : undefined;
  const main = kit.colors[0] ?? '#111111';
  return (
    <article className="space-y-6 rounded-xl bg-[#ffffff] p-6 text-[#0b0b0f] sm:p-10 print:rounded-none print:p-8" data-testid="brand-guide">
      <div className="flex justify-end print:hidden"><Button variant="secondary" onClick={() => window.print()}><Printer />{t('print')}</Button></div>
      <header>
        <p className="text-[12px] uppercase tracking-[.18em] text-[#0b0b0f]/50">{t('guide.kicker')}</p>
        <h2 className="mt-1 text-[40px] leading-tight" style={{ fontFamily: hf, fontWeight: 700 }} dir="auto">{kit.name || t('yourBrand')}</h2>
      </header>
      <section>
        <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-[#0b0b0f]/60">{t('guide.logo')}</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {[{ bg: '#ffffff', b: true }, { bg: '#0b0b0f' }, { bg: main }].map((s, i) => (
            <div key={i} className={cn('grid aspect-[4/3] place-items-center rounded-lg p-6', s.b && 'border border-[#0b0b0f]/10')} style={{ background: s.bg }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logoUrl ? <img src={logoUrl} alt="" className="max-h-full max-w-full object-contain" /> : <span style={{ fontFamily: hf, color: inkOn(s.bg), fontWeight: 700 }} className="text-[28px]" dir="auto">{kit.name || t('yourBrand')}</span>}
            </div>
          ))}
        </div>
      </section>
      <section>
        <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-[#0b0b0f]/60">{t('guide.colors')}</h3>
        {kit.colors.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {kit.colors.map((c, i) => (
              <div key={i} className="overflow-hidden rounded-lg border border-[#0b0b0f]/10">
                <div className="grid h-20 place-items-center text-[13px] font-bold" style={{ background: c, color: inkOn(c) }}>{i === 0 ? t('guide.primary') : 'Aa'}</div>
                <p className="px-2 py-1.5 font-mono text-[12px]" dir="ltr">{c.toUpperCase()}</p>
              </div>
            ))}
          </div>
        ) : <p className="text-[#0b0b0f]/50">{t('guide.none')}</p>}
      </section>
      <section>
        <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-[#0b0b0f]/60">{t('guide.type')}</h3>
        {headingFamily ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div><p className="text-[12px] text-[#0b0b0f]/50">{t('guide.heading')} · {headingFamily}</p><p className="text-[34px] leading-tight" style={{ fontFamily: hf, fontWeight: 700 }} dir="rtl">عرض الصيف وصل</p></div>
            <div><p className="text-[12px] text-[#0b0b0f]/50">{t('guide.body')} · {bodyFamily}</p><p className="text-[18px] leading-relaxed" style={{ fontFamily: bf }} dir="ltr">Summer offer is here — 30% off every order this week.</p></div>
          </div>
        ) : <p className="text-[#0b0b0f]/50">{t('guide.none')}</p>}
      </section>
      <section>
        <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-[#0b0b0f]/60">{t('guide.voice')}</h3>
        <p className="text-[16px]" dir="auto">{kit.tone || t('guide.none')}</p>
      </section>
      <footer className="border-t border-[#0b0b0f]/10 pt-4 text-[12px] text-[#0b0b0f]/50">{t('guide.footer')}</footer>
    </article>
  );
}
