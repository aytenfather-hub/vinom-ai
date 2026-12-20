'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { z } from 'zod';
import { motion } from 'motion/react';
import { CircleCheck, Loader2, Send } from 'lucide-react';
import { api } from '@/lib/api/client';
import { useMe } from '@/lib/api/hooks';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/controls';
import { FormField } from '@/components/auth/form-field';
import { fieldErrors } from '@/components/auth/schemas';
import { fadeUp } from '@/lib/motion';

const TOPICS = ['general', 'support', 'billing', 'appeal', 'press', 'partnership', 'sales'] as const;
const APPEAL_KINDS = ['prompt', 'upload', 'result', 'removed', 'warning', 'account'] as const;
const TEAM = ['1-10', '11-50', '51-200', '201-1000', '1000+'] as const;
const VOLUME = ['lt10k', '10k-100k', '100k-1m', 'gt1m'] as const;

type Values = { name: string; email: string; company: string; topic: (typeof TOPICS)[number]; teamSize: string; volume: string; message: string };

/** Contact form (variant "contact") and contact-sales form (variant "enterprise"). POST /api/contact → SupportTicket. */
export function ContactForm({ variant }: { variant: 'contact' | 'enterprise' }) {
  const t = useTranslations('marketing.form');
  const sales = variant === 'enterprise';
  const { data: me } = useMe();
  const [values, setValues] = React.useState<Values>({ name: '', email: '', company: '', topic: sales ? 'sales' : 'general', teamSize: '', volume: '', message: '' });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [ticket, setTicket] = React.useState<string | null>(null);
  const doneRef = React.useRef<HTMLHeadingElement>(null);
  const p = sales ? 'sales' : 'contact';

  React.useEffect(() => {
    if (!me) return;
    setValues((v) => ({ ...v, email: v.email || me.user.email, name: v.name || me.profile.displayName.replace(/\s*\(.*\)$/, '') }));
  }, [me]);
  React.useEffect(() => { if (ticket) doneRef.current?.focus(); }, [ticket]);
  // "Send the question to the team" from the help assistant: /contact?topic=support&message=…
  // "Ask for a human review" from a block or removal notice: /contact?topic=appeal&kind=prompt|upload|result|removed|warning&ref=…
  React.useEffect(() => {
    if (sales) return;
    const sp = new URLSearchParams(window.location.search);
    const topic = sp.get('topic');
    let message = sp.get('message')?.slice(0, 4000);
    if (topic === 'appeal' && !message) {
      const kind = APPEAL_KINDS.find((k) => k === sp.get('kind')) ?? 'account';
      const ref = (sp.get('ref') ?? '').replace(/[^\w@.:-]/g, '').slice(0, 80);
      message = t('appeal.prefill', { what: t(`appeal.kinds.${kind}`), ref: ref || '—' });
    }
    setValues((v) => ({ ...v, topic: TOPICS.includes(topic as Values['topic']) ? (topic as Values['topic']) : v.topic, message: v.message || message || '' }));
  }, [sales, t]);

  const schema = React.useMemo(() => z.object({
    name: z.string().trim().min(2, { error: t('errors.name') }).max(80, { error: t('errors.name') }),
    email: z.string().trim().pipe(z.email({ error: t('errors.email') })),
    company: sales ? z.string().trim().min(2, { error: t('errors.company') }).max(120) : z.string().trim().max(120),
    topic: z.enum(TOPICS),
    teamSize: sales ? z.enum(TEAM, { error: t('errors.teamSize') }) : z.string(),
    volume: z.string(),
    message: z.string().trim().min(10, { error: t('errors.message') }).max(4000, { error: t('errors.messageLong') }),
  }), [t, sales]);

  const set = <K extends keyof Values>(k: K, v: Values[K]) => setValues((s) => ({ ...s, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error);
      setErrors(errs);
      const first = ['name', 'email', 'company', 'teamSize', 'message'].find((k) => errs[k]);
      document.getElementById(`${p}-${first}`)?.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const d = parsed.data;
      const res = await api<{ ticketId: string }>('/api/contact', {
        body: {
          source: variant, name: d.name, email: d.email, company: d.company || undefined, topic: d.topic, message: d.message,
          teamSize: d.teamSize || undefined, volume: d.volume || undefined,
        },
      });
      setTicket(res.ticketId);
    } catch {
      setFormError(t('errors.server'));
    } finally {
      setBusy(false);
    }
  };

  if (ticket) {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="show" className="flex flex-col items-start gap-4 rounded-lg border border-line bg-surface-1 p-6 md:p-8" data-testid={`${p}-success`}>
        <span className="grid size-12 place-items-center rounded-md bg-surface-2"><CircleCheck className="size-6 text-success" aria-hidden /></span>
        <h3 ref={doneRef} tabIndex={-1} className="t-display-m outline-none">{t(`${p}.successTitle`)}</h3>
        <p className="t-body-l text-text-muted">{t(`${p}.successBody`, { email: values.email })}</p>
        <p className="t-caption text-text-muted">{t('reference')} <span className="font-mono text-text" dir="ltr">{ticket}</span></p>
        <Button variant="secondary" onClick={() => { setTicket(null); set('message', ''); }}>{t('sendAnother')}</Button>
      </motion.div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border border-line bg-surface-1 p-5 md:p-8" aria-label={t(`${p}.formLabel`)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={`${p}-name`} label={t('name')} error={errors.name}>
          {(aria) => <Input {...aria} autoComplete="name" value={values.name} onChange={(e) => set('name', e.target.value)} />}
        </FormField>
        <FormField id={`${p}-email`} label={sales ? t('workEmail') : t('email')} error={errors.email}>
          {(aria) => <Input {...aria} type="email" inputMode="email" autoComplete="email" placeholder="you@company.com" value={values.email} onChange={(e) => set('email', e.target.value)} />}
        </FormField>
      </div>
      {sales ? (
        <>
          <FormField id={`${p}-company`} label={t('company')} error={errors.company}>
            {(aria) => <Input {...aria} autoComplete="organization" value={values.company} onChange={(e) => set('company', e.target.value)} />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id={`${p}-teamSize`} label={t('teamSize')} error={errors.teamSize}>
              {(aria) => (
                <div id={aria.id} tabIndex={-1} className="outline-none">
                  <Select ariaLabel={t('teamSize')} value={values.teamSize || undefined} onValueChange={(v) => { set('teamSize', v); setErrors((e) => ({ ...e, teamSize: '' })); }} placeholder={t('choose')}
                    className="h-11" options={TEAM.map((v) => ({ value: v, label: t(`team.${v}`) }))} />
                </div>
              )}
            </FormField>
            <FormField id={`${p}-volume`} label={t('volume')} hint={t('optional')}>
              {(aria) => (
                <div id={aria.id}>
                  <Select ariaLabel={t('volume')} value={values.volume || undefined} onValueChange={(v) => set('volume', v)} placeholder={t('choose')}
                    className="h-11" options={VOLUME.map((v) => ({ value: v, label: t(`volumes.${v}`) }))} />
                </div>
              )}
            </FormField>
          </div>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id={`${p}-topic`} label={t('topic')}>
            {(aria) => (
              <div id={aria.id}>
                <Select ariaLabel={t('topic')} value={values.topic} onValueChange={(v) => set('topic', v as Values['topic'])} className="h-11"
                  options={TOPICS.map((v) => ({ value: v, label: t(`topics.${v}`) }))} />
              </div>
            )}
          </FormField>
          <FormField id={`${p}-company`} label={t('company')} hint={t('optional')}>
            {(aria) => <Input {...aria} autoComplete="organization" value={values.company} onChange={(e) => set('company', e.target.value)} />}
          </FormField>
        </div>
      )}
      <FormField id={`${p}-message`} label={sales ? t('salesMessage') : t('message')} error={errors.message}>
        {(aria) => <Textarea {...aria} rows={5} placeholder={t(`${p}.placeholder`)} value={values.message} onChange={(e) => set('message', e.target.value)} />}
      </FormField>
      {formError ? <p role="alert" className="t-caption text-danger">{formError}</p> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="t-caption text-text-muted">{t('privacyNote')}</p>
        <Button type="submit" variant="primary" size="lg" disabled={busy} className="shrink-0" data-testid={`${p}-submit`}>
          {busy ? <Loader2 className="animate-spin" /> : <Send className="rtl:-scale-x-100" />}
          {busy ? t('sending') : t(`${p}.submit`)}
        </Button>
      </div>
    </form>
  );
}
