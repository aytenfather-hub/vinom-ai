'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { BookOpen, Loader2, MessageCircle, Sparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { api, ApiClientError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';

type Reply = { answer: string; articles: { slug: string; title: string }[]; needsHuman: boolean };

/** Help center: the support assistant (POST /api/support/ask). Answers from the help articles; hands off to /contact. */
export function SupportAsk() {
  const t = useTranslations('help.assistant');
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const [q, setQ] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [reply, setReply] = React.useState<Reply | null>(null);
  const [asked, setAsked] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [hidden, setHidden] = React.useState(false);
  const answerRef = React.useRef<HTMLDivElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (question.length < 3 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<Reply>('/api/support/ask', { body: { question, locale } });
      setReply(r);
      setAsked(question);
      requestAnimationFrame(() => answerRef.current?.focus());
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'coming_soon') setHidden(true);
      else setError(err instanceof ApiClientError && err.code === 'rate_limited' ? t('limited') : t('error'));
    } finally {
      setBusy(false);
    }
  };

  if (hidden) return null;
  const contactHref = `/contact?topic=support&message=${encodeURIComponent(asked || q.trim())}`;

  return (
    <section className="container-page py-6" aria-labelledby="help-assistant">
      <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface-1 p-5 md:p-7" data-testid="support-ask">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2"><Sparkles className="size-5 text-ember-ink" aria-hidden /></span>
          <div className="flex flex-col gap-1">
            <h2 id="help-assistant" className="text-[19px] font-semibold text-text">{t('title')}</h2>
            <p className="t-body text-text-muted">{t('body')}</p>
          </div>
        </div>

        {reply ? (
          <div ref={answerRef} tabIndex={-1} className="flex flex-col gap-4 outline-none" aria-live="polite" data-testid="support-answer">
            <p className="rounded-md bg-surface-2 px-4 py-3 t-caption text-text-muted">{asked}</p>
            <div className="whitespace-pre-line t-body-l text-text">{reply.answer}</div>
            {reply.articles.length ? (
              <div className="flex flex-col gap-2">
                <span className="t-label text-text-muted">{t('from')}</span>
                <ul className="flex flex-wrap gap-2">
                  {reply.articles.map((a) => (
                    <li key={a.slug}>
                      <Link href={`/help/${a.slug}`} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-line px-3 t-caption text-text hover:bg-surface-2"><BookOpen className="size-3.5" aria-hidden />{a.title}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="t-body text-text-muted">{reply.needsHuman ? t('human') : t('notHelpful')}</p>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => { setReply(null); setQ(''); }}>{t('again')}</Button>
                <Button asChild variant={reply.needsHuman ? 'primary' : 'secondary'}><Link href={contactHref} data-testid="support-talk"><MessageCircle />{t('talk')}</Link></Button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-3">
            <label htmlFor="support-q" className="sr-only">{t('label')}</label>
            <Textarea id="support-q" rows={3} maxLength={600} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('placeholder')}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
            {error ? <p className="t-caption text-danger" role="alert">{error}</p> : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="t-caption text-text-muted">{t('note')}</p>
              <Button type="submit" disabled={busy || q.trim().length < 3} data-testid="support-ask-submit">
                {busy ? <><Loader2 className="animate-spin" />{t('asking')}</> : t('ask')}
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
