'use client';
import * as React from 'react';
import { useLocale } from 'next-intl';
import { BookOpen, Loader2, MessageCircle } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { api, ApiClientError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';

export interface AskCopy {
  label: string; placeholder: string; ask: string; asking: string; from: string; human: string; talk: string;
  notHelpful: string; again: string; error: string; limited: string; note: string;
}
type Reply = { answer: string; articles: { slug: string; title: string }[]; needsHuman: boolean };

/**
 * The support assistant's question box and answer (POST /api/support/ask): answers from the help articles and
 * hands off to the contact form with the question filled in. Used by the help centre and the support button.
 * `onUnavailable` runs when the assistant is switched off (coming_soon), so the caller can hide it.
 */
export function AskBox({ copy, compact = false, idPrefix = 'support', onUnavailable, onNavigate }: {
  copy: AskCopy; compact?: boolean; idPrefix?: string; onUnavailable?: () => void; onNavigate?: () => void;
}) {
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const [q, setQ] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [reply, setReply] = React.useState<Reply | null>(null);
  const [asked, setAsked] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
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
      if (err instanceof ApiClientError && err.code === 'coming_soon') onUnavailable?.();
      else setError(err instanceof ApiClientError && err.code === 'rate_limited' ? copy.limited : copy.error);
    } finally {
      setBusy(false);
    }
  };

  const contactHref = `/contact?topic=support&message=${encodeURIComponent(asked || q.trim())}`;
  const id = `${idPrefix}-q`;

  if (reply) {
    return (
      <div ref={answerRef} tabIndex={-1} className="flex flex-col gap-4 outline-none" aria-live="polite" data-testid="support-answer">
        <p className="rounded-md bg-surface-2 px-4 py-3 t-caption text-text-muted">{asked}</p>
        <div className={compact ? 'whitespace-pre-line t-body text-text' : 'whitespace-pre-line t-body-l text-text'}>{reply.answer}</div>
        {reply.articles.length ? (
          <div className="flex flex-col gap-2">
            <span className="t-label text-text-muted">{copy.from}</span>
            <ul className="flex flex-wrap gap-2">
              {reply.articles.map((a) => (
                <li key={a.slug}>
                  <Link href={`/help/${a.slug}`} onClick={onNavigate} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-3 t-caption text-text hover:bg-surface-2"><BookOpen className="size-3.5" aria-hidden />{a.title}</Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className={compact ? 'flex flex-col gap-3 border-t border-line pt-4' : 'flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between'}>
          <p className="t-body text-text-muted">{reply.needsHuman ? copy.human : copy.notHelpful}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => { setReply(null); setQ(''); }}>{copy.again}</Button>
            <Button asChild variant={reply.needsHuman ? 'primary' : 'secondary'}><Link href={contactHref} onClick={onNavigate} data-testid="support-talk"><MessageCircle />{copy.talk}</Link></Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor={id} className="sr-only">{copy.label}</label>
      <Textarea id={id} rows={3} maxLength={600} value={q} onChange={(e) => setQ(e.target.value)} placeholder={copy.placeholder}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
      {error ? <p className="t-caption text-danger" role="alert">{error}</p> : null}
      <div className={compact ? 'flex flex-col gap-2' : 'flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'}>
        <p className="t-caption text-text-muted">{copy.note}</p>
        <Button type="submit" disabled={busy || q.trim().length < 3} data-testid="support-ask-submit" className={compact ? 'w-full' : undefined}>
          {busy ? <><Loader2 className="animate-spin" />{copy.asking}</> : copy.ask}
        </Button>
      </div>
    </form>
  );
}
