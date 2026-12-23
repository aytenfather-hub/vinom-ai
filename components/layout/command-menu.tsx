'use client';
import * as React from 'react';
import { Command } from 'cmdk';
import { useLocale, useTranslations } from 'next-intl';
import { Dialog as D } from 'radix-ui';
import { ArrowRight, Cpu, FileImage, Search, Settings, Sparkles, Wand2, LayoutGrid } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { tools } from '@/lib/catalog/tools';
import { models } from '@/lib/catalog/models';
import { presets } from '@/lib/catalog/presets';
import { appMore, appNav, demoOnlySettings, settingsNav } from '@/config/nav';
import { hiddenSection, notReady } from '@/config/availability';
import { useIsDemo } from '@/components/providers/demo-only';
import { sectionSoon } from '@/config/availability';
import { useFeature, useFlags } from '@/lib/api/catalog';
import { useAssets, useMe } from '@/lib/api/hooks';
import { Icon } from '@/components/ui/icon';
import { l10n } from '@/lib/utils';

/** ⌘K global search: tools, models, presets, my assets, pages, settings. */
export function CommandMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations('nav');
  const ts = useTranslations('settings');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const [q, setQ] = React.useState('');
  const { data: me } = useMe();
  const flags = useFlags();
  const isDemo = useIsDemo();
  const kitOn = useFeature('brain.brand_kit');
  const prefsOn = useFeature('brain.preferences');
  const assets = useAssets({ q: q.length > 1 ? q : undefined, limit: 6 });
  const go = (href: string) => { onOpenChange(false); router.push(href); };
  const presetMatches = q.length > 1 ? presets.filter((p) => l10n(p.name, locale).toLowerCase().includes(q.toLowerCase())).slice(0, 6) : presets.slice(0, 4);
  const item = 'flex h-11 cursor-pointer items-center gap-3 rounded-md px-3 t-label text-text data-[selected=true]:bg-surface-2 [&_svg]:size-4 [&_svg]:text-text-muted';
  const group = '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:t-caption [&_[cmdk-group-heading]]:text-text-muted';
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-scrim backdrop-blur-[2px]" />
        <D.Content className="fixed inset-x-3 top-[8dvh] z-50 mx-auto max-w-[640px] overflow-hidden rounded-lg border border-line bg-surface-1 shadow-pop outline-none data-[state=open]:animate-[pop-in_160ms_cubic-bezier(.2,.8,.2,1)]" aria-describedby={undefined}>
          <D.Title className="sr-only">{t('search')}</D.Title>
          <Command shouldFilter label={t('search')} className="flex max-h-[76dvh] flex-col">
            <div className="flex items-center gap-2 border-b border-line px-4">
              <Search className="size-4 text-text-muted" />
              <Command.Input value={q} onValueChange={setQ} autoFocus placeholder={t('searchPlaceholder')} className="h-14 flex-1 bg-transparent t-body text-text outline-none placeholder:text-text-muted" data-testid="search-input" />
            </div>
            <Command.List className="overflow-y-auto p-2">
              <Command.Empty className="px-3 py-10 text-center t-body text-text-muted">{t('noResults')}</Command.Empty>
              <Command.Group heading={t('groupTools')} className={group}>
                {tools.filter((tool) => !hiddenSection(tool.href, me?.user.role === 'admin') && !notReady(tool.slug, flags)).map((tool) => (
                  <Command.Item key={tool.slug} value={`tool ${tool.name.en} ${tool.name.ar}`} onSelect={() => go(tool.href)} className={item}>
                    <Icon name={tool.icon} /> {l10n(tool.name, locale)} <span className="ms-auto t-caption text-text-muted">{t(`cat.${tool.category}`)}</span>
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading={t('groupModels')} className={group}>
                {models.map((m) => (
                  <Command.Item key={m.slug} value={`model ${m.name}`} onSelect={() => go(`/models/${m.slug}`)} className={item}>
                    <Cpu /> {m.name} <span className="ms-auto t-caption text-text-muted">{t(`cat.${m.kind}`)}</span>
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading={t('groupPresets')} className={group}>
                {presetMatches.map((p) => (
                  <Command.Item key={p.id} value={`preset ${p.name.en} ${p.name.ar}`} onSelect={() => go(`/app/video?preset=${p.id}`)} className={item}>
                    <Wand2 /> {l10n(p.name, locale)}
                  </Command.Item>
                ))}
              </Command.Group>
              {me && (assets.data?.items.length ?? 0) > 0 && (
                <Command.Group heading={t('groupAssets')} className={group}>
                  {assets.data!.items.slice(0, 6).map((a) => (
                    <Command.Item key={a.id} value={`asset ${a.name} ${q}`} onSelect={() => go(`/app/assets?focus=${a.id}`)} className={item}>
                      <FileImage /> <span className="truncate">{a.name}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading={t('groupPages')} className={group}>
                {[...appNav, ...appMore].filter((n) => !hiddenSection(n.href, me?.user.role === 'admin')).map((n) => (
                  <Command.Item key={n.href} value={`page ${t(n.key)}`} onSelect={() => go(n.href)} className={item}>
                    <LayoutGrid /> {t(n.key)}{sectionSoon(n.href) && <span className="rounded-full bg-surface-3 px-1.5 py-px text-[10px] text-text-muted">{tc('comingSoon')}</span>} <ArrowRight className="ms-auto rtl:rotate-180" />
                  </Command.Item>
                ))}
                <Command.Item value={`page ${t('pricing')}`} onSelect={() => go('/pricing')} className={item}><Sparkles /> {t('pricing')}</Command.Item>
              </Command.Group>
              <Command.Group heading={t('groupSettings')} className={group}>
                {settingsNav.filter((s) => (s !== 'brain' || kitOn || prefsOn) && (isDemo || !demoOnlySettings.includes(s))).map((s) => (
                  <Command.Item key={s} value={`settings ${ts(`nav.${s}`)}`} onSelect={() => go(`/app/settings/${s}`)} className={item}>
                    <Settings /> {ts(`nav.${s}`)}
                  </Command.Item>
                ))}
              </Command.Group>
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
