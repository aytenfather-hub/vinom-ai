'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowLeft, ArrowRight, AudioLines, Briefcase, Building2, Check, Clapperboard, Code2, Film, Gift, GraduationCap, Image as ImageIcon,
  Languages, Loader2, Megaphone, Music, Palette, PartyPopper, Share2, Smile, Sparkles, Store, UserRound, Video,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { Link } from '@/i18n/navigation';
import { qk } from '@/lib/api/hooks';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/controls';
import { NumberRoll } from '@/components/ui/number-roll';
import { Spark } from '@/components/ui/spark';
import { plans } from '@/config/plans';
import { cn, fmtDate, l10n } from '@/lib/utils';
import { slideX } from '@/lib/motion';
import { INTERESTS, USE_CASES, WELCOME_BONUS, type Interest, type UseCase } from './onboarding-options';

const INTEREST_ICON: Record<Interest, React.ComponentType<{ className?: string }>> = {
  images: ImageIcon, video: Video, ads: Megaphone, film: Film, music: Music, voice: AudioLines, arabic: Languages, social: Share2, characters: UserRound, design: Palette,
};
const USE_CASE_ICON: Record<UseCase, React.ComponentType<{ className?: string }>> = {
  creator: Sparkles, marketer: Megaphone, brand: Store, agency: Building2, filmmaker: Clapperboard, developer: Code2, student: GraduationCap, fun: Smile,
};

export type GiftBlock = 'email_unconfirmed' | 'signup_limit' | 'disposable_email' | 'email_used' | 'network_limit' | 'gift_taken' | 'not_free';
/** The free trial (switch credits.trial_v1): the welcome gift became the one-time trial, granted when the page loads. */
export type TrialInfo = { amount: number; expiresAt: string | null };

export function OnboardingFlow({ name, initialBalance, initialInterests, alreadyClaimed, giftBlocked = null, plan: planParam, trial = null }: {
  name: string; initialBalance: number; initialInterests: string[]; alreadyClaimed: boolean; giftBlocked?: GiftBlock | null; plan?: string; trial?: TrialInfo | null;
}) {
  const t = useTranslations('auth.onboarding');
  const locale = useLocale();
  const qc = useQueryClient();
  const dir = locale === 'ar' ? -1 : 1;
  const [step, setStep] = React.useState(0);
  const [back, setBack] = React.useState(false);
  const [interests, setInterests] = React.useState<Interest[]>(() => initialInterests.filter((i): i is Interest => (INTERESTS as readonly string[]).includes(i)));
  const [useCase, setUseCase] = React.useState<UseCase | null>(null);
  const [showError, setShowError] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [balance, setBalance] = React.useState(initialBalance);
  const [claimed, setClaimed] = React.useState<null | 'new' | 'already' | 'blocked'>(null);
  const [blocked, setBlocked] = React.useState<GiftBlock | null>(giftBlocked);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const plan = plans.find((p) => p.id === planParam && p.id !== 'free');

  React.useEffect(() => { headingRef.current?.focus(); }, [step]);

  const go = (n: number) => { setBack(n < step); setShowError(false); setStep(n); };
  const next = () => {
    if (step === 0 && interests.length === 0) return setShowError(true);
    if (step === 1 && !useCase) return setShowError(true);
    go(step + 1);
  };

  const claim = async () => {
    if (!useCase || interests.length === 0) return go(interests.length ? 1 : 0);
    setBusy(true);
    try {
      const res = await api<{ granted: number; alreadyClaimed: boolean; balance: number; blocked?: GiftBlock }>('/api/onboarding', { body: { interests, useCase } });
      setBalance(res.balance);
      if (res.blocked) setBlocked(res.blocked);
      setClaimed(res.alreadyClaimed ? 'already' : res.blocked ? 'blocked' : 'new');
      qc.invalidateQueries({ queryKey: qk.me });
      qc.invalidateQueries({ queryKey: ['ledger'] });
    } catch {
      toast.error(t('error'));
    } finally {
      setBusy(false);
    }
  };

  const variants = slideX(back ? (-dir as 1 | -1) : (dir as 1 | -1), 24);
  const total = 3;

  return (
    <div className="flex flex-col gap-6" data-testid="onboarding">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between t-caption text-text-muted">
          <span>{t('step', { n: step + 1, total })}</span>
          <span>{t('hello', { name })}</span>
        </div>
        <Progress value={((step + 1) / total) * 100} tone="text" aria-label={t('step', { n: step + 1, total })} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.section key={step} variants={variants} initial="hidden" animate="show" exit="exit" className="flex flex-col gap-5" aria-labelledby="onb-title">
          {step === 0 && (
            <>
              <header className="flex flex-col gap-2">
                <h1 id="onb-title" ref={headingRef} tabIndex={-1} className="t-display-m outline-none">{t('interestsTitle')}</h1>
                <p className="t-body text-text-muted">{t('interestsBody')}</p>
              </header>
              <div role="group" aria-labelledby="onb-title" aria-describedby={showError ? 'onb-error' : undefined} className="grid grid-cols-2 gap-2">
                {INTERESTS.map((k) => {
                  const on = interests.includes(k);
                  const I = INTEREST_ICON[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={on}
                      onClick={() => { setShowError(false); setInterests((s) => (on ? s.filter((x) => x !== k) : [...s, k])); }}
                      data-testid={`interest-${k}`}
                      className={cn(
                        'relative flex min-h-12 items-center gap-2.5 rounded-md border px-3 py-2.5 text-start t-label transition-colors',
                        on ? 'border-text bg-surface-3 text-text' : 'border-line bg-surface-1 text-text-muted hover:bg-surface-2 hover:text-text',
                      )}
                    >
                      <I className="size-4 shrink-0" />
                      <span className="min-w-0 flex-1">{t(`interests.${k}`)}</span>
                      <span className={cn('grid size-4 shrink-0 place-items-center rounded-full transition-opacity', on ? 'bg-text opacity-100' : 'opacity-0')} aria-hidden>
                        <Check className="size-3 text-ink" strokeWidth={3} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <header className="flex flex-col gap-2">
                <h1 id="onb-title" ref={headingRef} tabIndex={-1} className="t-display-m outline-none">{t('useCaseTitle')}</h1>
                <p className="t-body text-text-muted">{t('useCaseBody')}</p>
              </header>
              <div role="radiogroup" aria-labelledby="onb-title" aria-describedby={showError ? 'onb-error' : undefined} className="grid gap-2 sm:grid-cols-2">
                {USE_CASES.map((k) => {
                  const on = useCase === k;
                  const I = USE_CASE_ICON[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => { setShowError(false); setUseCase(k); }}
                      data-testid={`usecase-${k}`}
                      className={cn(
                        'flex items-start gap-3 rounded-md border p-3 text-start transition-colors',
                        on ? 'border-text bg-surface-3' : 'border-line bg-surface-1 hover:bg-surface-2',
                      )}
                    >
                      <span className={cn('grid size-9 shrink-0 place-items-center rounded-sm', on ? 'bg-text text-ink' : 'bg-surface-2 text-text-muted')}><I className="size-4" /></span>
                      <span className="flex min-w-0 flex-col">
                        <span className="t-label text-text">{t(`useCases.${k}.title`)}</span>
                        <span className="t-caption text-text-muted">{t(`useCases.${k}.body`)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 2 && (
            <GiftStep
              headingRef={headingRef}
              balance={balance}
              claimed={claimed ?? (alreadyClaimed ? 'already' : null)}
              blocked={blocked}
              busy={busy}
              onClaim={claim}
              trial={trial}
            />
          )}
        </motion.section>
      </AnimatePresence>

      <p id="onb-error" role="alert" aria-live="polite" className={showError ? 't-caption text-danger' : 'sr-only'}>
        {showError ? (step === 0 ? t('pickInterest') : t('pickUseCase')) : ''}
      </p>

      <div className="flex items-center gap-2">
        {step > 0 && !(step === 2 && claimed) ? (
          <Button variant="ghost" size="lg" onClick={() => go(step - 1)} disabled={busy}>
            <ArrowLeft className="rtl:-scale-x-100" />{t('back')}
          </Button>
        ) : null}
        <div className="ms-auto flex flex-wrap justify-end gap-2">
          {step < 2 ? (
            <Button variant="bone" size="lg" onClick={next} data-testid="onboarding-next">
              {t('next')}<ArrowRight className="rtl:-scale-x-100" />
            </Button>
          ) : claimed || alreadyClaimed || blocked || trial ? ( // trial mode: the last step always has a way forward
            <>
              {plan ? (
                <Button asChild variant="secondary" size="lg"><Link href={{ pathname: '/pricing', query: { plan: plan.id } }}>{t('upgradePlan', { plan: l10n(plan.name, locale) })}</Link></Button>
              ) : null}
              {claimed ? (
                <Button asChild variant="primary" size="lg" data-testid="onboarding-start"><Link href="/app">{t('start')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>
              ) : (
                <Button variant="primary" size="lg" onClick={claim} disabled={busy} data-testid="onboarding-finish">
                  {busy ? <Loader2 className="animate-spin" /> : null}{t('finish')}
                </Button>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function GiftStep({ headingRef, balance, claimed, blocked, busy, onClaim, trial }: {
  headingRef: React.RefObject<HTMLHeadingElement | null>; balance: number; claimed: null | 'new' | 'already' | 'blocked'; blocked: GiftBlock | null; busy: boolean; onClaim: () => void; trial: TrialInfo | null;
}) {
  const t = useTranslations('auth.onboarding');
  const locale = useLocale();
  const reduce = useReducedMotion();
  if (trial) return <TrialStep headingRef={headingRef} balance={balance} blocked={blocked} trial={trial} reduce={!!reduce} locale={locale} />;
  const fresh = claimed === 'new';
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 id="onb-title" ref={headingRef} tabIndex={-1} className="t-display-m outline-none">{fresh ? t('giftDoneTitle') : t('giftTitle')}</h1>
        <p className="t-body text-text-muted">
          {claimed === 'already' ? t('alreadyClaimed')
            : blocked ? t(blocked === 'email_unconfirmed' ? 'giftUnconfirmed' : 'giftUnavailable')
            : fresh ? t('giftDoneBody', { n: WELCOME_BONUS }) : t('giftBody', { n: WELCOME_BONUS })}
        </p>
      </header>
      <div className="relative grid place-items-center overflow-hidden rounded-lg border border-line bg-surface-1 px-4 py-10">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_40%,var(--ember-soft),transparent)]" aria-hidden />
        {fresh && !reduce ? <SparkBurst /> : null}
        <motion.div
          className="relative grid size-20 place-items-center rounded-lg bg-ember text-on-ember shadow-ember"
          animate={fresh && !reduce ? { rotate: [0, -8, 8, 0], scale: [1, 1.12, 1] } : undefined}
          transition={{ duration: 0.6 }}
          aria-hidden
        >
          {fresh ? <PartyPopper className="size-9" /> : <Gift className="size-9" />}
        </motion.div>
        <div className="relative mt-5 flex flex-col items-center gap-1">
          <span className="t-caption text-text-muted">{t('balance')}</span>
          <span className="inline-flex items-center gap-2 font-mono text-[40px] font-semibold leading-none text-text" aria-live="polite" data-testid="onboarding-balance">
            <Spark className="size-7 text-ember-ink" />
            <NumberRoll value={balance} durationMs={1200} />
          </span>
          {fresh ? <span className="mt-1 t-credits text-success" dir="ltr">+{WELCOME_BONUS}</span> : null}
        </div>
        {!claimed && !blocked ? (
          <Button variant="primary" size="lg" className="relative mt-6" onClick={onClaim} disabled={busy} data-testid="onboarding-claim">
            {busy ? <><Loader2 className="animate-spin" />{t('claiming')}</> : <><Gift />{t('claim', { n: WELCOME_BONUS })}</>}
          </Button>
        ) : null}
      </div>
      <p className="flex items-center gap-2 t-caption text-text-muted"><Briefcase className="size-3.5" aria-hidden />{t('giftNote')}</p>
    </>
  );
}

/** The trial step: the credits were granted when the page loaded (or why not). Nothing to claim, so no button here. */
function TrialStep({ headingRef, balance, blocked, trial, reduce, locale }: {
  headingRef: React.RefObject<HTMLHeadingElement | null>; balance: number; blocked: GiftBlock | null; trial: TrialInfo; reduce: boolean; locale: string;
}) {
  const t = useTranslations('auth.onboarding');
  const ready = !!trial.expiresAt;
  const body = ready
    ? t('trialBody', { n: trial.amount, date: fmtDate(trial.expiresAt as string, locale, { day: 'numeric', month: 'long', year: 'numeric' }) })
    : blocked === 'email_unconfirmed' ? t('trialUnconfirmed')
    : blocked ? t('trialUnavailable')
    // no end date and no reason: the trial was used up or ended earlier
    : t('trialDone');
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 id="onb-title" ref={headingRef} tabIndex={-1} className="t-display-m outline-none">{ready ? t('trialTitle') : t('giftDoneTitle')}</h1>
        <p className="t-body text-text-muted" data-testid="onboarding-trial">{body}</p>
      </header>
      <div className="relative grid place-items-center overflow-hidden rounded-lg border border-line bg-surface-1 px-4 py-10">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_40%,var(--ember-soft),transparent)]" aria-hidden />
        {ready && !reduce ? <SparkBurst /> : null}
        <div className="relative grid size-20 place-items-center rounded-lg bg-ember text-on-ember shadow-ember" aria-hidden>
          {ready ? <PartyPopper className="size-9" /> : <Gift className="size-9" />}
        </div>
        <div className="relative mt-5 flex flex-col items-center gap-1">
          <span className="t-caption text-text-muted">{t('balance')}</span>
          <span className="inline-flex items-center gap-2 font-mono text-[40px] font-semibold leading-none text-text" aria-live="polite" data-testid="onboarding-balance">
            <Spark className="size-7 text-ember-ink" />
            <NumberRoll value={balance} durationMs={1200} />
          </span>
        </div>
      </div>
      <p className="flex items-center gap-2 t-caption text-text-muted"><Briefcase className="size-3.5" aria-hidden />{t('trialNote')}</p>
    </>
  );
}

/** One-shot burst of sparks from the gift tile (transform/opacity only). */
function SparkBurst() {
  const sparks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const d = 70 + (i % 3) * 22;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 0.6 + (i % 4) * 0.2, delay: (i % 4) * 0.03 };
  });
  return (
    <div className="pointer-events-none absolute left-1/2 top-[76px] -translate-x-1/2" aria-hidden>
      {sparks.map((p, i) => (
        <motion.span
          key={i}
          className="absolute -ms-2 -mt-2 text-ember-ink"
          initial={{ x: 0, y: 0, opacity: 0, scale: 0 }}
          animate={{ x: p.x, y: p.y, opacity: [0, 1, 0], scale: [0, p.s, p.s * 0.6] }}
          transition={{ duration: 1, delay: p.delay, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <Spark className="size-4" />
        </motion.span>
      ))}
    </div>
  );
}
