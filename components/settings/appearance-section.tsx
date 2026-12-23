'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, Lightbulb, Monitor, Moon, Sun, Trophy, Wand2 } from 'lucide-react';
import { Switch } from '@/components/ui/controls';
import { Spark } from '@/components/ui/spark';
import { applyReduceMotion, applyTheme, currentThemePref } from '@/components/layout/prefs';
import { useMe } from '@/lib/api/hooks';
import { useUpdatePreferences } from '@/lib/api/settings';
import { SectionHeader, SectionSkeleton, SettingRow, SettingsCard, useToastError } from './kit';
import { cn } from '@/lib/utils';
import { DEFAULT_EXPERIENCE, EXPERIENCES, welcomeShown, type Experience } from '@/components/auth/welcome-options';
import { useFlags } from '@/lib/api/catalog';

type Theme = 'dark' | 'light' | 'system';

function ThemePreview({ theme }: { theme: 'dark' | 'light' }) {
  return (
    <div data-theme={theme} className="flex h-20 w-full gap-1.5 overflow-hidden rounded-sm border border-line bg-ink p-2" aria-hidden>
      <div className="flex w-1/3 flex-col gap-1 rounded-[6px] bg-surface-1 p-1.5">
        <span className="h-1.5 w-3/4 rounded-full bg-surface-3" />
        <span className="h-1.5 w-1/2 rounded-full bg-surface-3" />
        <span className="mt-auto h-3 w-full rounded-full bg-ember" />
      </div>
      <div className="grid flex-1 grid-cols-2 gap-1">
        <span className="rounded-[4px] bg-surface-2" />
        <span className="rounded-[4px] bg-surface-3" />
        <span className="rounded-[4px] bg-surface-3" />
        <span className="flex items-center justify-center rounded-[4px] bg-surface-2 text-text-muted"><Spark className="size-2.5" /></span>
      </div>
    </div>
  );
}

/** Theme + reduced motion apply instantly (cookies vinom_theme / vinom_rm) and are saved to preferences. */
export function AppearanceSection() {
  const t = useTranslations('settings');
  const toastError = useToastError();
  const { data: me } = useMe();
  const update = useUpdatePreferences();
  const flags = useFlags();
  const [theme, setTheme] = React.useState<Theme | null>(null);
  const [rm, setRm] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    setTheme(currentThemePref());
    setRm(document.documentElement.dataset.reduceMotion === 'true');
  }, []);
  if (!me || theme === null || rm === null) return <><SectionHeader title={t('nav.appearance')} description={t('appearance.subtitle')} /><SectionSkeleton rows={2} /></>;

  const chooseTheme = async (v: Theme) => {
    const prev = theme;
    applyTheme(v);
    setTheme(v);
    try { await update.mutateAsync({ theme: v }); toast.success(t('appearance.themeSaved', { theme: t(`appearance.themes.${v}`) })); }
    catch (e) { applyTheme(prev); setTheme(prev); toastError(e); }
  };
  const chooseRm = async (on: boolean) => {
    applyReduceMotion(on);
    setRm(on);
    try { await update.mutateAsync({ reduceMotion: on }); toast.success(on ? t('appearance.rmOn') : t('appearance.rmOff')); }
    catch (e) { applyReduceMotion(!on); setRm(!on); toastError(e); }
  };
  const options: { value: Theme; icon: React.ReactNode }[] = [
    { value: 'dark', icon: <Moon className="size-4" /> },
    { value: 'light', icon: <Sun className="size-4" /> },
    { value: 'system', icon: <Monitor className="size-4" /> },
  ];

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.appearance')} description={t('appearance.subtitle')} />
      <SettingsCard title={t('appearance.theme')} description={t('appearance.themeHint')}>
        <div role="radiogroup" aria-label={t('appearance.theme')} className="grid gap-3 sm:grid-cols-3">
          {options.map((o) => {
            const on = theme === o.value;
            return (
              <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => chooseTheme(o.value)} data-testid={`theme-${o.value}`}
                className={cn('flex flex-col gap-2 rounded-md border bg-surface-2 p-2.5 text-start transition-colors', on ? 'border-text' : 'border-line hover:border-text-muted')}>
                {o.value === 'system' ? (
                  <div className="grid grid-cols-2 gap-1"><ThemePreview theme="dark" /><ThemePreview theme="light" /></div>
                ) : <ThemePreview theme={o.value} />}
                <span className="flex items-center gap-2 t-label text-text">{o.icon}{t(`appearance.themes.${o.value}`)}{on ? <Check className="ms-auto size-4" /> : null}</span>
              </button>
            );
          })}
        </div>
      </SettingsCard>
      {welcomeShown(flags) ? <ExperienceCard /> : null}
      <SettingsCard title={t('appearance.motion')}>
        <SettingRow label={t('appearance.reduceMotion')} description={t('appearance.reduceMotionHint')} htmlFor="ap-rm">
          <Switch id="ap-rm" checked={rm} onCheckedChange={chooseRm} data-testid="reduce-motion" />
        </SettingRow>
      </SettingsCard>
    </div>
  );
}

const EXP_ICON: Record<Experience, React.ReactNode> = { new: <Lightbulb className="size-4" />, some: <Wand2 className="size-4" />, pro: <Trophy className="size-4" /> };

/** Experience with AI tools (first asked in the welcome questions): the app home shows more guidance or more shortcuts. */
function ExperienceCard() {
  const t = useTranslations('settings.experience');
  const toastError = useToastError();
  const { data: me } = useMe();
  const update = useUpdatePreferences();
  const value = me?.preferences.experience ?? DEFAULT_EXPERIENCE;
  const choose = async (v: Experience) => {
    if (v === value) return;
    try { await update.mutateAsync({ experience: v }); toast.success(t('saved')); }
    catch (e) { toastError(e); }
  };
  return (
    <SettingsCard title={t('title')} description={t('body')} testId="settings-experience">
      <div role="radiogroup" aria-label={t('title')} className="grid gap-2 sm:grid-cols-3">
        {EXPERIENCES.map((k) => {
          const on = value === k;
          return (
            <button key={k} type="button" role="radio" aria-checked={on} onClick={() => choose(k)} disabled={update.isPending} data-testid={`experience-${k}`}
              className={cn('flex min-h-11 items-center gap-2 rounded-md border bg-surface-2 px-3 py-2 text-start t-label transition-colors', on ? 'border-text text-text' : 'border-line text-text-muted hover:border-text-muted hover:text-text')}>
              {EXP_ICON[k]}{t(`options.${k}`)}{on ? <Check className="ms-auto size-4" /> : null}
            </button>
          );
        })}
      </div>
    </SettingsCard>
  );
}
