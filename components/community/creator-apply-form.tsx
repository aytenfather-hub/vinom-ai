'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Checkbox, Select } from '@/components/ui/controls';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/api/hooks';
import { ApiClientError } from '@/lib/api/client';
import { useCreatorApply, type CreatorApplication } from '@/lib/api/community';
import { Link } from '@/i18n/navigation';
import { duration, ease } from '@/lib/motion';

const PLATFORMS = ['instagram', 'tiktok', 'youtube', 'x', 'snapchat', 'other'] as const;
const AUDIENCES = ['lt1k', '1k-10k', '10k-100k', '100k+'] as const;
type Errors = Partial<Record<keyof CreatorApplication | 'terms', string>>;

export function CreatorApplyForm() {
  const t = useTranslations('content.creators.form');
  const { data: me } = useMe();
  const apply = useCreatorApply();
  const [form, setForm] = React.useState<CreatorApplication>({ name: '', email: '', handle: '', platform: 'instagram', audience: '1k-10k', pitch: '' });
  const [terms, setTerms] = React.useState(false);
  const [errors, setErrors] = React.useState<Errors>({});
  const [doneId, setDoneId] = React.useState<string | null>(null);

  // Prefill for signed-in creators (only empty fields).
  React.useEffect(() => {
    if (!me) return;
    setForm((f) => ({ ...f, name: f.name || me.profile.displayName, email: f.email || me.user.email, handle: f.handle || me.profile.username }));
  }, [me]);

  const set = <K extends keyof CreatorApplication>(k: K, v: CreatorApplication[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const validate = (): Errors => {
    const e: Errors = {};
    if (form.name.trim().length < 2) e.name = t('errors.name');
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = t('errors.email');
    if (form.handle.trim().replace(/^@/, '').length < 2) e.handle = t('errors.handle');
    if (form.pitch.trim().length < 20) e.pitch = t('errors.pitch');
    if (!terms) e.terms = t('errors.terms');
    return e;
  };

  const onSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      const first = Object.keys(e)[0];
      document.getElementById(`apply-${first}`)?.focus();
      return;
    }
    apply.mutate(
      { ...form, handle: form.handle.trim().replace(/^@/, '') },
      {
        onSuccess: (r) => { setDoneId(r.id); toast.success(t('success')); },
        onError: (err) => toast.error(err instanceof ApiClientError && err.code === 'already_applied' ? t('already') : t('failed')),
      },
    );
  };

  return (
    <div className="rounded-lg border border-line bg-surface-1 p-5 md:p-8">
      <AnimatePresence mode="wait" initial={false}>
        {doneId ? (
          <motion.div key="done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.base, ease: ease.brand }} className="flex flex-col items-start gap-4 py-6" role="status">
            <CheckCircle2 className="size-10 text-success" aria-hidden />
            <h3 className="t-display-m">{t('doneTitle')}</h3>
            <p className="max-w-lg t-body text-text-muted">{t('doneBody')}</p>
            <p className="font-mono text-[12px] text-text-muted" dir="ltr">#{doneId}</p>
            <Button asChild variant="secondary"><Link href="/explore">{t('doneCta')}</Link></Button>
          </motion.div>
        ) : (
          <motion.form key="form" exit={{ opacity: 0 }} transition={{ duration: duration.fast }} onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2" data-testid="creator-apply-form">
            <Field label={t('name')} htmlFor="apply-name" error={errors.name}>
              <Input id="apply-name" autoComplete="name" value={form.name} onChange={(e) => set('name', e.target.value)} aria-invalid={!!errors.name} maxLength={80} />
            </Field>
            <Field label={t('email')} htmlFor="apply-email" error={errors.email}>
              <Input id="apply-email" type="email" autoComplete="email" dir="ltr" value={form.email} onChange={(e) => set('email', e.target.value)} aria-invalid={!!errors.email} maxLength={160} />
            </Field>
            <Field label={t('handle')} htmlFor="apply-handle" error={errors.handle} hint={t('handleHint')}>
              <Input id="apply-handle" dir="ltr" placeholder="@yourname" value={form.handle} onChange={(e) => set('handle', e.target.value)} aria-invalid={!!errors.handle} maxLength={60} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('platform')}>
                <Select ariaLabel={t('platform')} value={form.platform} onValueChange={(v) => set('platform', v)} options={PLATFORMS.map((p) => ({ value: p, label: t(`platforms.${p}`) }))} />
              </Field>
              <Field label={t('audience')}>
                <Select ariaLabel={t('audience')} value={form.audience} onValueChange={(v) => set('audience', v)} options={AUDIENCES.map((a) => ({ value: a, label: t(`audiences.${a}`) }))} />
              </Field>
            </div>
            <Field label={t('pitch')} htmlFor="apply-pitch" error={errors.pitch} hint={t('pitchHint')} className="sm:col-span-2">
              <Textarea id="apply-pitch" rows={4} value={form.pitch} onChange={(e) => set('pitch', e.target.value)} aria-invalid={!!errors.pitch} maxLength={1000} />
            </Field>
            <div className="sm:col-span-2">
              <label className="flex min-h-10 cursor-pointer items-start gap-3 t-body text-text-muted">
                <Checkbox id="apply-terms" checked={terms} onCheckedChange={(v) => { setTerms(v === true); setErrors((e) => ({ ...e, terms: undefined })); }} className="mt-0.5" aria-invalid={!!errors.terms} />
                <span>{t.rich('terms', { link: (c) => <Link href="/legal/terms" className="text-text underline underline-offset-4">{c}</Link> })}</span>
              </label>
              {errors.terms ? <p className="mt-1 t-caption text-danger" role="alert">{errors.terms}</p> : null}
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Button type="submit" variant="primary" size="lg" disabled={apply.isPending} data-testid="creator-apply-submit">
                {apply.isPending ? t('sending') : t('submit')}
              </Button>
              <p className="t-caption text-text-muted">{t('reply')}</p>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
