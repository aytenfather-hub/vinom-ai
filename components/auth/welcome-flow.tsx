'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, ArrowRight, AtSign, AudioLines, BadgeDollarSign, Bot, Briefcase, Check, Clock, Film, Gift, GraduationCap, Image as ImageIcon,
  Languages, Layers, Lightbulb, Loader2, Megaphone, Music, Palette, PartyPopper, RotateCcw, Share2, Sparkles, Store, Trophy, UserRound,
  Video, Wand2, type LucideIcon,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { Link } from '@/i18n/navigation';
import { qk } from '@/lib/api/hooks';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/controls';
import { NumberRoll } from '@/components/ui/number-roll';
import { Spark } from '@/components/ui/spark';
import { plans, TRIAL_DAYS } from '@/config/plans';
import { TRIAL_CREDITS } from '@/config/plans';
import { staffOnlySection } from '@/config/availability';
import { usernameSchema } from '@/components/settings/schemas';
import { cn } from '@/lib/utils';
import { slideX } from '@/lib/motion';
import { WELCOME_BONUS, type Interest } from './onboarding-options';
import {
  EXPERIENCES, GOALS, HEARD, HEARD_AI, INTEREST_HREF, INTERESTS, PAINS, PAIN_FEATURE, QUESTION_STEPS, USAGES, WELCOME_STEPS,
  type Experience, type Goal, type Heard, type HeardAi, type Pain, type Usage, type WelcomeStep,
} from './welcome-options';

const FREE_DAILY = TRIAL_CREDITS; // the one-time free trial (config/plans)

const INTEREST_ICON: Record<Interest, LucideIcon> = {
  images: ImageIcon, video: Video, ads: Megaphone, film: Film, music: Music, voice: AudioLines, arabic: Languages, social: Share2, characters: UserRound, design: Palette,
};
const USAGE_ICON: Record<Usage, LucideIcon> = { personal: Sparkles, work: Briefcase, business: Store, school: GraduationCap };
const EXPERIENCE_ICON: Record<Experience, LucideIcon> = { new: Lightbulb, some: Wand2, pro: Trophy };
const PAIN_ICON: Record<Pain, LucideIcon> = { price: BadgeDollarSign, quality: Sparkles, time: Clock, arabic: Languages, tools: Layers, learning: Lightbulb };

export type WelcomeGift = 'email_unconfirmed' | 'signup_limit';
type Saved = { granted: number; alreadyClaimed: boolean; balance: number; blocked?: WelcomeGift };
type Question = Exclude<WelcomeStep, 'finish'>;

/**
 * The 8 welcome questions after sign-up. Every question can be skipped, or all of them at once.
 * The last screen saves the answers (POST /api/onboarding/welcome) and shows the existing one-time welcome gift
 * and the free trial credits. No payment prompt anywhere in the flow.
 */
export function WelcomeFlow({ name, username, initialBalance, initialInterests }: {
  name: string; username: string; initialBalance: number; initialInterests: string[];
}) {
  const t = useTranslations('auth.welcome');
  const tInterest = useTranslations('auth.onboarding.interests');
  const locale = useLocale() as 'ar' | 'en';
  const qc = useQueryClient();
  const reduce = useReducedMotion();
  const dir = locale === 'ar' ? -1 : 1;
  // what to try: only what a customer can open today (staff-only studios are left out)
  const interestsOffered = React.useMemo(() => INTERESTS.filter((k) => !staffOnlySection(INTEREST_HREF[k])), []);

  const [i, setI] = React.useState(0);
  const [back, setBack] = React.useState(false);
  const [usage, setUsage] = React.useState<Usage>();
  const [goal, setGoal] = React.useState<Goal>();
  const [experience, setExperience] = React.useState<Experience>();
  const [interests, setInterests] = React.useState<Interest[]>(() => initialInterests.filter((x): x is Interest => (interestsOffered as readonly string[]).includes(x)));
  const [heardFrom, setHeardFrom] = React.useState<Heard>();
  const [heardAi, setHeardAi] = React.useState<HeardAi>();
  const [pain, setPain] = React.useState<Pain>();
  const [handle, setHandle] = React.useState(username);
  const [savedHandle, setSavedHandle] = React.useState(username);
  const [skipped, setSkipped] = React.useState<Question[]>([]);
  const [skippedAll, setSkippedAll] = React.useState(false);
  const [save, setSave] = React.useState<{ state: 'idle' | 'saving' | 'done' | 'error'; res?: Saved }>({ state: 'idle' });
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  const step = WELCOME_STEPS[i];
  const total = WELCOME_STEPS.length;
  React.useEffect(() => { headingRef.current?.focus(); }, [i]);

  const answered: Record<Question, boolean> = {
    usage: !!usage, goal: !!goal, experience: !!experience, try: interests.length > 0, heard: !!heardFrom, pain: !!pain, username: true,
  };

  const go = (n: number) => { setBack(n < i); setI(n); };
  const finishAt = WELCOME_STEPS.indexOf('finish');

  const submit = React.useCallback(async (all: boolean, skip: Question[]) => {
    setSave({ state: 'saving' });
    try {
      const res = await api<Saved>('/api/onboarding/welcome', {
        body: {
          usage: skip.includes('usage') ? undefined : usage,
          goal: skip.includes('goal') ? undefined : goal,
          experience: skip.includes('experience') ? undefined : experience,
          interests: skip.includes('try') ? [] : interests,
          heardFrom: skip.includes('heard') ? undefined : heardFrom,
          heardAi: skip.includes('heard') || heardFrom !== 'ai' ? undefined : heardAi,
          pain: skip.includes('pain') ? undefined : pain,
          usernameChanged: savedHandle !== username,
          skipped: skip,
          skippedAll: all,
          locale,
        },
      });
      setSave({ state: 'done', res });
      qc.invalidateQueries({ queryKey: qk.me });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['settings'] });
    } catch {
      setSave({ state: 'error' });
    }
  }, [usage, goal, experience, interests, heardFrom, heardAi, pain, savedHandle, username, locale, qc]);

  const next = (skipThis = false) => {
    const q = step as Question;
    const s = skipThis ? [...new Set([...skipped, q])] : skipped.filter((x) => x !== q);
    setSkipped(s);
    if (i + 1 === finishAt) void submit(false, s);
    go(i + 1);
  };
  const skipAll = () => {
    const rest = QUESTION_STEPS.slice(QUESTION_STEPS.indexOf(step as Question)).filter((q) => q !== 'username');
    const s = [...new Set([...skipped, ...rest, 'username' as const])];
    setSkipped(s);
    setSkippedAll(true);
    void submit(true, s);
    go(finishAt);
  };

  const variants = slideX(back ? (-dir as 1 | -1) : (dir as 1 | -1), 24);

  return (
    <div className="flex flex-col gap-6" data-testid="welcome">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3 t-caption text-text-muted">
          <span data-testid="welcome-step">{t('step', { n: i + 1, total })}</span>
          <span className="truncate">{t('hello', { name })}</span>
        </div>
        <Progress value={((i + 1) / total) * 100} tone="text" aria-label={t('step', { n: i + 1, total })} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.section key={step} variants={variants} initial="hidden" animate="show" exit="exit" className="flex flex-col gap-5" aria-labelledby="wel-title" data-step={step}>
          {step === 'usage' && (
            <Choice headingRef={headingRef} title={t('usage.title')} body={t('usage.body')}>
              <div role="radiogroup" aria-labelledby="wel-title" className="grid gap-2 sm:grid-cols-2">
                {USAGES.map((k) => (
                  <CardOption key={k} on={usage === k} onPick={() => setUsage(k)} icon={USAGE_ICON[k]} title={t(`usage.options.${k}.title`)} body={t(`usage.options.${k}.body`)} testId={`usage-${k}`} />
                ))}
              </div>
            </Choice>
          )}

          {step === 'goal' && (
            <Choice headingRef={headingRef} title={t('goal.title')} body={t('goal.body')}>
              <div role="radiogroup" aria-labelledby="wel-title" className="grid gap-2">
                {GOALS.map((k) => <RowOption key={k} on={goal === k} onPick={() => setGoal(k)} label={t(`goal.options.${k}`)} testId={`goal-${k}`} />)}
              </div>
            </Choice>
          )}

          {step === 'experience' && (
            <Choice headingRef={headingRef} title={t('experience.title')} body={t('experience.body')}>
              <div role="radiogroup" aria-labelledby="wel-title" className="grid gap-2 sm:grid-cols-3">
                {EXPERIENCES.map((k) => (
                  <CardOption key={k} on={experience === k} onPick={() => setExperience(k)} icon={EXPERIENCE_ICON[k]} title={t(`experience.options.${k}.title`)} body={t(`experience.options.${k}.body`)} testId={`experience-${k}`} stacked />
                ))}
              </div>
            </Choice>
          )}

          {step === 'try' && (
            <Choice headingRef={headingRef} title={t('try.title')} body={t('try.body')}>
              <div role="group" aria-labelledby="wel-title" className="grid grid-cols-2 gap-2">
                {interestsOffered.map((k) => {
                  const on = interests.includes(k);
                  const I = INTEREST_ICON[k];
                  return (
                    <button
                      key={k} type="button" aria-pressed={on} data-testid={`try-${k}`}
                      onClick={() => setInterests((s) => (on ? s.filter((x) => x !== k) : [...s, k]))}
                      className={cn('relative flex min-h-12 items-center gap-2.5 rounded-md border px-3 py-2.5 text-start t-label transition-colors',
                        on ? 'border-text bg-surface-3 text-text' : 'border-line bg-surface-1 text-text-muted hover:bg-surface-2 hover:text-text')}
                    >
                      <I className="size-4 shrink-0" />
                      <span className="min-w-0 flex-1">{tInterest(k)}</span>
                      <Tick on={on} />
                    </button>
                  );
                })}
              </div>
            </Choice>
          )}

          {step === 'heard' && (
            <Choice headingRef={headingRef} title={t('heard.title')} body={t('heard.body')}>
              <div role="radiogroup" aria-labelledby="wel-title" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {HEARD.map((k) => (
                  <Chip key={k} on={heardFrom === k} onPick={() => { setHeardFrom(k); if (k !== 'ai') setHeardAi(undefined); }} label={t(`heard.options.${k}`)} testId={`heard-${k}`} icon={k === 'ai' ? Bot : undefined} />
                ))}
              </div>
              <AnimatePresence initial={false}>
                {heardFrom === 'ai' ? (
                  <motion.div
                    key="ai" initial={reduce ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={reduce ? undefined : { opacity: 0, height: 0 }}
                    className="overflow-hidden" data-testid="heard-ai"
                  >
                    <div className="flex flex-col gap-2 rounded-md border border-line bg-surface-1 p-3">
                      <p id="wel-ai" className="t-label text-text">{t('heard.aiTitle')}</p>
                      <div role="radiogroup" aria-labelledby="wel-ai" className="flex flex-wrap gap-2">
                        {HEARD_AI.map((k) => <Chip key={k} small on={heardAi === k} onPick={() => setHeardAi(k)} label={t(`heard.ai.${k}`)} testId={`heard-ai-${k}`} />)}
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </Choice>
          )}

          {step === 'pain' && (
            <Choice headingRef={headingRef} title={t('pain.title')} body={t('pain.body')}>
              <div role="radiogroup" aria-labelledby="wel-title" className="grid gap-2 sm:grid-cols-2">
                {PAINS.map((k) => <RowOption key={k} on={pain === k} onPick={() => setPain(k)} label={t(`pain.options.${k}`)} icon={PAIN_ICON[k]} testId={`pain-${k}`} />)}
              </div>
              <div aria-live="polite">
                {pain ? <PainCard key={pain} pain={pain} /> : null}
              </div>
            </Choice>
          )}

          {step === 'username' && (
            <UsernameStep headingRef={headingRef} handle={handle} setHandle={setHandle} saved={savedHandle} onSaved={setSavedHandle} />
          )}

          {step === 'finish' && (
            <FinishStep headingRef={headingRef} balance={save.res?.balance ?? initialBalance} save={save} skippedAll={skippedAll} onRetry={() => void submit(skippedAll, skipped)} />
          )}
        </motion.section>
      </AnimatePresence>

      <div className="flex flex-wrap items-center gap-2">
        {i > 0 && step !== 'finish' ? (
          <Button variant="ghost" size="lg" onClick={() => go(i - 1)} data-testid="welcome-back">
            <ArrowLeft className="rtl:-scale-x-100" />{t('back')}
          </Button>
        ) : null}
        {step !== 'finish' ? (
          <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" size="lg" onClick={skipAll} data-testid="welcome-skip-all">{t('skipAll')}</Button>
            {step !== 'username' ? <Button variant="secondary" size="lg" onClick={() => next(true)} data-testid="welcome-skip">{t('skip')}</Button> : null}
            <Button
              variant="bone" size="lg" onClick={() => next(false)} disabled={!answered[step as Question] || (step === 'heard' && heardFrom === 'ai' && !heardAi)}
              data-testid="welcome-next"
            >
              {t('next')}<ArrowRight className="rtl:-scale-x-100" />
            </Button>
          </div>
        ) : (
          <div className="ms-auto">
            <Button asChild={save.state === 'done'} variant="primary" size="lg" disabled={save.state !== 'done'} data-testid="welcome-start">
              {save.state === 'done'
                ? <Link href="/app">{t('finish.start')}<ArrowRight className="rtl:-scale-x-100" /></Link>
                : <span>{save.state === 'saving' ? <Loader2 className="animate-spin" /> : null}{t('finish.start')}</span>}
            </Button>
          </div>
        )}
      </div>
      {step !== 'finish' ? <p className="-mt-3 t-caption text-text-subtle">{t('skipNote')}</p> : null}
    </div>
  );
}

function Choice({ headingRef, title, body, children }: { headingRef: React.RefObject<HTMLHeadingElement | null>; title: string; body: string; children: React.ReactNode }) {
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 id="wel-title" ref={headingRef} tabIndex={-1} className="t-display-m outline-none">{title}</h1>
        <p className="t-body text-text-muted">{body}</p>
      </header>
      {children}
    </>
  );
}

function Tick({ on }: { on: boolean }) {
  return (
    <span className={cn('grid size-4 shrink-0 place-items-center rounded-full transition-opacity', on ? 'bg-text opacity-100' : 'opacity-0')} aria-hidden>
      <Check className="size-3 text-ink" strokeWidth={3} />
    </span>
  );
}

function CardOption({ on, onPick, icon: I, title, body, testId, stacked }: { on: boolean; onPick: () => void; icon: LucideIcon; title: string; body: string; testId: string; stacked?: boolean }) {
  return (
    <button
      type="button" role="radio" aria-checked={on} onClick={onPick} data-testid={testId}
      className={cn('flex gap-3 rounded-md border p-3 text-start transition-colors', stacked ? 'items-start sm:flex-col' : 'items-start',
        on ? 'border-text bg-surface-3' : 'border-line bg-surface-1 hover:bg-surface-2')}
    >
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-sm', on ? 'bg-text text-ink' : 'bg-surface-2 text-text-muted')}><I className="size-4" /></span>
      <span className="flex min-w-0 flex-col">
        <span className="t-label text-text">{title}</span>
        <span className="t-caption text-text-muted">{body}</span>
      </span>
    </button>
  );
}

function RowOption({ on, onPick, label, icon: I, testId }: { on: boolean; onPick: () => void; label: string; icon?: LucideIcon; testId: string }) {
  return (
    <button
      type="button" role="radio" aria-checked={on} onClick={onPick} data-testid={testId}
      className={cn('flex min-h-12 items-center gap-3 rounded-md border px-3 py-2.5 text-start t-label transition-colors',
        on ? 'border-text bg-surface-3 text-text' : 'border-line bg-surface-1 text-text-muted hover:bg-surface-2 hover:text-text')}
    >
      {I ? <I className="size-4 shrink-0" /> : null}
      <span className="min-w-0 flex-1">{label}</span>
      <Tick on={on} />
    </button>
  );
}

function Chip({ on, onPick, label, icon: I, testId, small }: { on: boolean; onPick: () => void; label: string; icon?: LucideIcon; testId: string; small?: boolean }) {
  return (
    <button
      type="button" role="radio" aria-checked={on} onClick={onPick} data-testid={testId}
      className={cn('inline-flex items-center justify-center gap-2 rounded-md border text-center t-label transition-colors',
        small ? 'min-h-10 px-3 py-1.5' : 'min-h-12 px-3 py-2.5',
        on ? 'border-text bg-surface-3 text-text' : 'border-line bg-surface-1 text-text-muted hover:bg-surface-2 hover:text-text')}
    >
      {I ? <I className="size-4 shrink-0" /> : null}
      <span>{label}</span>
    </button>
  );
}

/** The feature that answers the chosen pain: real, working today, with a link that opens in a new tab (the questions stay open). */
function PainCard({ pain }: { pain: Pain }) {
  const t = useTranslations('auth.welcome.pain');
  const reduce = useReducedMotion();
  const I = PAIN_ICON[pain];
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-lg border border-line bg-surface-1 p-4" data-testid="pain-card"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_80%_at_0%_0%,var(--ember-soft),transparent)] rtl:bg-[radial-gradient(70%_80%_at_100%_0%,var(--ember-soft),transparent)]" aria-hidden />
      <div className="relative flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-ember text-on-ember shadow-ember"><I className="size-5" /></span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="t-caption text-ember-ink">{t('solves')}</span>
          <span className="t-title text-text">{t(`cards.${pain}.title`)}</span>
          <p className="t-body-s text-text-muted">{t(`cards.${pain}.body`, { n: FREE_DAILY })}</p>
          <Link href={PAIN_FEATURE[pain].href} target="_blank" rel="noopener" className="mt-1 inline-flex w-fit items-center gap-1 t-label text-text underline-offset-4 hover:underline" data-testid="pain-cta">
            {t(`cards.${pain}.cta`)}<ArrowRight className="size-3.5 rtl:-scale-x-100" />
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

type NameCheck = { state: 'idle' | 'checking' | 'ok' | 'mine' | 'bad'; reason?: string; suggestion?: string };

function UsernameStep({ headingRef, handle, setHandle, saved, onSaved }: {
  headingRef: React.RefObject<HTMLHeadingElement | null>; handle: string; setHandle: (v: string) => void; saved: string; onSaved: (v: string) => void;
}) {
  const t = useTranslations('auth.welcome.username');
  const [check, setCheck] = React.useState<NameCheck>({ state: 'mine' });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const value = handle.trim().toLowerCase();

  React.useEffect(() => {
    setError(null);
    if (value === saved) { setCheck({ state: 'mine' }); return; }
    const local = usernameSchema.safeParse(value);
    if (!local.success) { setCheck({ state: 'bad', reason: local.error.issues[0]?.message }); return; }
    setCheck({ state: 'checking' });
    const ctl = new AbortController();
    const id = window.setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; current?: boolean; reason?: string; suggestion?: string }>(`/api/settings/username?u=${encodeURIComponent(value)}`, { signal: ctl.signal });
        setCheck(r.current ? { state: 'mine' } : r.available ? { state: 'ok' } : { state: 'bad', reason: r.reason, suggestion: r.suggestion });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setCheck({ state: 'idle' });
      }
    }, 350);
    return () => { ctl.abort(); window.clearTimeout(id); };
  }, [value, saved]);

  const use = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/api/settings/profile', { method: 'PATCH', body: { username: value } });
      onSaved(value);
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(code === 'username_taken' ? t('errors.usernameTaken') : t('errors.failed'));
    } finally {
      setBusy(false);
    }
  };

  const reason = check.reason && t.has(`errors.${check.reason}`) ? t(`errors.${check.reason}`) : null;
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 id="wel-title" ref={headingRef} tabIndex={-1} className="t-display-m outline-none">{t('title')}</h1>
        <p className="t-body text-text-muted">{t('body')}</p>
      </header>
      <div className="flex flex-col gap-2">
        <label htmlFor="wel-username" className="t-label text-text">{t('label')}</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <AtSign className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
            <Input
              id="wel-username" dir="ltr" value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={24} autoComplete="username" spellCheck={false}
              className="ps-9 font-mono" aria-describedby="wel-username-hint" aria-invalid={check.state === 'bad'} data-testid="welcome-username"
            />
          </div>
          <Button variant="secondary" size="lg" onClick={use} disabled={check.state !== 'ok' || busy} data-testid="welcome-username-use">
            {busy ? <Loader2 className="animate-spin" /> : null}{t('use', { name: value || '…' })}
          </Button>
        </div>
        <p id="wel-username-hint" aria-live="polite" className={cn('t-caption', check.state === 'bad' || error ? 'text-danger' : check.state === 'ok' ? 'text-success' : 'text-text-muted')} data-testid="welcome-username-hint">
          {error ?? (check.state === 'checking' ? t('checking')
            : check.state === 'ok' ? t('available')
            : check.state === 'mine' ? (saved !== '' ? t('saved', { name: saved }) : t('mine'))
            : check.state === 'bad' ? (check.reason === 'usernameTaken' ? (check.suggestion ? t('taken', { suggestion: `@${check.suggestion}` }) : t('takenNoSuggestion')) : reason ?? t('errors.usernameChars'))
            : '\u00a0')}
        </p>
        {check.state === 'bad' && check.suggestion ? (
          <Button variant="ghost" size="sm" className="w-fit" onClick={() => setHandle(check.suggestion!)} data-testid="welcome-username-suggestion">
            <Sparkles />{t('suggested')}: <span dir="ltr" className="font-mono">@{check.suggestion}</span>
          </Button>
        ) : null}
      </div>
    </>
  );
}

function FinishStep({ headingRef, balance, save, skippedAll, onRetry }: {
  headingRef: React.RefObject<HTMLHeadingElement | null>; balance: number; save: { state: 'idle' | 'saving' | 'done' | 'error'; res?: Saved }; skippedAll: boolean; onRetry: () => void;
}) {
  const t = useTranslations('auth.welcome.finish');
  const reduce = useReducedMotion();
  const res = save.res;
  const fresh = !!res && res.granted > 0;
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 id="wel-title" ref={headingRef} tabIndex={-1} className="t-display-m outline-none">{t('title')}</h1>
        <p className="t-body text-text-muted">{t('body', { n: FREE_DAILY, days: TRIAL_DAYS })}</p>
      </header>
      <div className="relative grid place-items-center overflow-hidden rounded-lg border border-line bg-surface-1 px-4 py-10" data-testid="welcome-finish" data-skipped-all={skippedAll || undefined}>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_40%,var(--ember-soft),transparent)]" aria-hidden />
        <motion.div
          className="relative grid size-20 place-items-center rounded-lg bg-ember text-on-ember shadow-ember"
          animate={fresh && !reduce ? { rotate: [0, -8, 8, 0], scale: [1, 1.12, 1] } : undefined}
          transition={{ duration: 0.6 }} aria-hidden
        >
          {fresh ? <PartyPopper className="size-9" /> : <Gift className="size-9" />}
        </motion.div>
        <div className="relative mt-5 flex flex-col items-center gap-1 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1 t-label text-text" data-testid="welcome-daily">
            <Spark className="size-3.5 text-ember-ink" />{t('daily', { n: FREE_DAILY })}
          </span>
          <span className="mt-3 t-caption text-text-muted">{t('balance')}</span>
          {save.state === 'saving' || save.state === 'idle' ? (
            <span className="inline-flex h-10 items-center"><Loader2 className="size-6 animate-spin text-text-muted" aria-label={t('balance')} /></span>
          ) : (
            <span className="inline-flex items-center gap-2 font-mono text-[40px] font-semibold leading-none text-text" aria-live="polite" data-testid="welcome-balance">
              <Spark className="size-7 text-ember-ink" />
              <NumberRoll value={balance} durationMs={1200} />
            </span>
          )}
        </div>
      </div>
      <div aria-live="polite" className="min-h-5">
        {save.state === 'error' ? (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2" role="alert" data-testid="welcome-error">
            <span className="t-body-s text-text">{t('error')}</span>
            <Button variant="secondary" size="sm" onClick={onRetry} data-testid="welcome-retry"><RotateCcw />{t('retry')}</Button>
          </div>
        ) : res ? (
          <p className={cn('t-body-s', fresh ? 'text-success' : 'text-text-muted')} data-testid="welcome-gift">
            {fresh ? t('giftNew', { n: res.granted || WELCOME_BONUS })
              : res.blocked ? t(res.blocked === 'email_unconfirmed' ? 'giftUnconfirmed' : 'giftUnavailable')
              : t('giftAlready')}
          </p>
        ) : null}
      </div>
    </>
  );
}
