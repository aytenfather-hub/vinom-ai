'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { ArrowUp, Clapperboard, History, MessageSquarePlus, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DemoTag } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { Skeleton } from '@/components/ui/card';
import { SideSheet } from '@/components/ui/sheet';
import { ConfirmDialog } from '@/components/ui/dialog';
import { ApiClientError } from '@/lib/api/client';
import { cn, fmtRelative } from '@/lib/utils';
import { PlanCard, RunCard } from './plan-card';
import { useAgentMutations, useConversation, useConversations, useGreeting, type AgentMessage, type Conversation, type Greeting, type Group } from './use-agent';

const EXAMPLES = ['perfume', 'coffee', 'app'] as const;

export function AgentShell({ initialId }: { initialId?: string }) {
  const t = useTranslations('agent');
  const locale = useLocale();
  const [activeId, setActiveId] = React.useState<string | null>(initialId ?? null);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [delId, setDelId] = React.useState<string | null>(null);
  const list = useConversations();
  const conv = useConversation(activeId);
  const greeting = useGreeting(locale);
  const { send, remove } = useAgentMutations();
  const [pendingText, setPendingText] = React.useState<string | null>(null);

  const select = (id: string | null) => {
    setActiveId(id);
    setHistoryOpen(false);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('c', id); else url.searchParams.delete('c');
    window.history.replaceState(window.history.state, '', url);
    // "New" on an empty conversation: put the cursor in the composer
    if (!id) requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[data-testid=agent-input]')?.focus());
  };

  React.useEffect(() => {
    if (conv.error && activeId) { toast.error(t('errors.notFound')); select(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv.error]);

  const submit = async (payload: { text?: string; choice?: { group: Group; value: string } }, display?: string) => {
    setPendingText(display ?? payload.text ?? null);
    try {
      const c = await send.mutateAsync({ conversationId: activeId ?? undefined, ...payload, hour: new Date().getHours() });
      if (c.id !== activeId) select(c.id);
    } catch (e) {
      toast.error(e instanceof ApiClientError && e.code === 'idea_required' ? t('errors.idea') : t('errors.send'));
    } finally {
      setPendingText(null);
    }
  };

  const history = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 p-3">
        <span className="t-label text-text">{t('history.title')}</span>
        <Button size="sm" variant="secondary" onClick={() => select(null)} data-testid="agent-new"><MessageSquarePlus />{t('history.new')}</Button>
      </div>
      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-3" data-testid="agent-history">
        {list.isLoading ? Array.from({ length: 3 }, (_, i) => <li key={i}><Skeleton className="h-14" /></li>) : null}
        {list.data?.length === 0 ? <li className="px-2 py-6 text-center t-caption text-text-muted">{t('history.empty')}</li> : null}
        {list.data?.map((c) => (
          <li key={c.id} className="group relative">
            <button
              type="button"
              onClick={() => select(c.id)}
              className={cn('flex w-full flex-col gap-1 rounded-md px-3 py-2.5 pe-11 text-start transition-colors', c.id === activeId ? 'bg-surface-3' : 'hover:bg-surface-2')}
              aria-current={c.id === activeId ? 'true' : undefined}
            >
              <span className="line-clamp-2 t-label text-text">{c.title}</span>
              <span className="flex flex-wrap items-center gap-2 t-caption text-text-muted">
                <span>{fmtRelative(c.updatedAt, locale)}</span>
                {c.stage === 'plan' ? <><span>·</span><span>{t('history.shots', { n: c.shotCount })}</span><Credits value={c.totalCost} /></> : <><span>·</span><span>{t('history.draft')}</span></>}
                {c.demo ? <DemoTag label={t('demo')} /> : null}
              </span>
            </button>
            <button type="button" onClick={() => setDelId(c.id)} aria-label={t('history.delete')} className="absolute end-1 top-1.5 grid size-9 place-items-center rounded-md text-text-muted opacity-100 hover:bg-surface-3 hover:text-danger md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100">
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  const c = activeId ? conv.data : undefined;

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-0" data-testid="agent-shell">
      <aside className="hidden w-72 shrink-0 border-e border-line bg-surface-1 md:block">{history}</aside>
      <SideSheet open={historyOpen} onOpenChange={setHistoryOpen} title={t('history.title')} side="start">{history}</SideSheet>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3 md:px-5">
          <button type="button" className="grid size-10 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text md:hidden" onClick={() => setHistoryOpen(true)} aria-label={t('history.open')}>
            <History className="size-5" />
          </button>
          <span className="inline-flex min-w-0 items-center gap-2 t-label text-text">
            <Clapperboard className="size-4 shrink-0 text-text-muted" />
            <span className="truncate">{c?.title ?? t('title')}</span>
          </span>
          {c?.demo ? <DemoTag label={t('demo')} /> : null}
          <Button size="sm" variant="ghost" className="ms-auto md:hidden" onClick={() => select(null)} aria-label={t('history.new')}><MessageSquarePlus /></Button>
        </div>

        <Thread c={c} loading={!!activeId && conv.isLoading} pendingText={pendingText} thinking={send.isPending} greeting={greeting.data ?? null} onOpen={select} onChoice={(group, value) => submit({ choice: { group, value } }, t(`chips.${group}.${value}`))} onExample={(text) => submit({ text })} />

        <Composer stage={c?.stage} disabled={send.isPending} onSend={(text) => submit({ text })} />
      </section>

      <ConfirmDialog
        open={!!delId}
        onOpenChange={(v) => !v && setDelId(null)}
        title={t('history.deleteTitle')}
        description={t('history.deleteBody')}
        confirmLabel={t('history.delete')}
        cancelLabel={t('plan.cancel')}
        danger
        pending={remove.isPending}
        onConfirm={async () => {
          const id = delId!;
          try { await remove.mutateAsync(id); if (id === activeId) select(null); setDelId(null); } catch { toast.error(t('errors.send')); }
        }}
      />
    </div>
  );
}

function Thread({ c, loading, pendingText, thinking, greeting, onOpen, onChoice, onExample }: {
  c?: Conversation; loading: boolean; pendingText: string | null; thinking: boolean; greeting: Greeting | null; onOpen: (id: string) => void; onChoice: (g: Group, v: string) => void; onExample: (text: string) => void;
}) {
  const t = useTranslations('agent');
  const ref = React.useRef<HTMLDivElement>(null);
  const count = c?.messages.length ?? 0;
  React.useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [count, pendingText, thinking]);

  const lastPlan = c ? c.messages.map((m) => m.card).lastIndexOf('plan') : -1;
  const lastRun = c ? c.messages.map((m) => m.card).lastIndexOf('run') : -1;

  return (
    <div ref={ref} className="min-h-0 flex-1 overflow-y-auto" data-testid="agent-thread">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 py-6 md:px-5">
        {!c && !loading ? (
          <div className="flex flex-col items-center gap-5 py-6 text-center md:py-12">
            <span className="grid size-14 place-items-center rounded-full bg-surface-3"><Sparkles className="size-7 text-text" /></span>
            <h1 className="t-display-l">{t('hero.title')}</h1>
            {greeting ? <GreetingText g={greeting} /> : <p className="max-w-lg t-body text-text-muted">{t('hero.body')}</p>}
            <div className="flex w-full max-w-xl flex-col gap-2">
              {greeting?.last ? (
                <button type="button" disabled={thinking} onClick={() => onOpen(greeting.last!.id)} className="rounded-md border border-ember/40 bg-surface-1 px-4 py-3 text-start t-body text-text transition-colors hover:bg-surface-2 disabled:opacity-50" data-testid="agent-continue">
                  {t('greet.continue', { title: greeting.last.title })}
                </button>
              ) : null}
              {greeting?.ideas.length
                ? greeting.ideas.map((idea, i) => (
                  <button key={idea} type="button" disabled={thinking} onClick={() => onExample(idea)} className="rounded-md border border-line bg-surface-1 px-4 py-3 text-start t-body text-text transition-colors hover:bg-surface-2 disabled:opacity-50" data-testid={`agent-idea-${i}`}>
                    {idea}
                  </button>
                ))
                : EXAMPLES.map((k) => (
                  <button key={k} type="button" disabled={thinking} onClick={() => onExample(t(`hero.examples.${k}`))} className="rounded-md border border-line bg-surface-1 px-4 py-3 text-start t-body text-text transition-colors hover:bg-surface-2 disabled:opacity-50" data-testid={`agent-example-${k}`}>
                    {t(`hero.examples.${k}`)}
                  </button>
                ))}
            </div>
          </div>
        ) : null}
        {loading ? <><Skeleton className="ms-auto h-12 w-2/3" /><Skeleton className="h-20 w-3/4" /></> : null}
        {c?.messages.map((m, i) => (
          <Message key={m.id} m={m} c={c} isLast={i === c.messages.length - 1} onChoice={onChoice} onSuggest={onExample} disabled={thinking}>
            {m.card === 'plan' ? (i === lastPlan ? <PlanCard c={c} editable /> : <p className="t-caption text-text-muted">{t('plan.superseded')}</p>) : null}
            {m.card === 'run' && i === lastRun ? <RunCard c={c} /> : null}
          </Message>
        ))}
        {pendingText ? <Bubble role="user">{pendingText}</Bubble> : null}
        {thinking ? <Typing /> : null}
      </div>
    </div>
  );
}

/** The director's words: its own (smart director) or the scripted line; a lead line goes before a short question. */
function directorText(m: AgentMessage, t: ReturnType<typeof useTranslations>) {
  if (m.key === 'say') return m.say ?? '';
  const q = m.say && m.chips ? t(`director.q.${m.chips.group}`) : null;
  const line = q ?? t(`director.${m.key ?? 'clarify'}`, (m.vars ?? {}) as Record<string, string | number>);
  return m.say ? `${m.say}\n${line}` : line;
}

function GreetingText({ g }: { g: Greeting }) {
  const t = useTranslations('agent');
  const [hour, setHour] = React.useState<number | null>(null);
  React.useEffect(() => setHour(new Date().getHours()), []); // the creator's own clock (not the server's)
  const salute = hour === null ? '' : t(hour >= 4 && hour < 12 ? 'greet.morning' : 'greet.evening');
  return (
    <div className="flex max-w-lg flex-col gap-1.5 t-body text-text" data-testid="agent-greeting">
      {salute ? <p className="t-body-l">{g.name ? t('greet.withName', { salute, name: g.name }) : t('greet.noName', { salute })}</p> : null}
      <p className="text-text-muted">{t('greet.intro')} {g.brand ? t('greet.brand', { brand: g.brand }) : t('greet.noBrand')}</p>
      {g.last ? <p className="text-text-muted">{t('greet.last', { title: g.last.title })}</p> : null}
    </div>
  );
}

function Message({ m, c, isLast, onChoice, onSuggest, disabled, children }: { m: AgentMessage; c: Conversation; isLast: boolean; onChoice: (g: Group, v: string) => void; onSuggest: (text: string) => void; disabled: boolean; children?: React.ReactNode }) {
  const t = useTranslations('agent');
  if (m.role === 'user') {
    return <Bubble role="user">{m.choice ? t(`chips.${m.choice.group}.${m.choice.value}`) : m.text}</Bubble>;
  }
  const showChips = isLast && m.chips && c.stage === m.chips.group;
  const showSuggestions = isLast && !!m.suggestions?.length;
  return (
    <div className="flex flex-col gap-3">
      <Bubble role="director">{directorText(m, t)}</Bubble>
      {showSuggestions ? (
        <div className="flex flex-wrap gap-2 ps-11" role="group" data-testid="agent-suggestions">
          {m.suggestions!.map((s) => (
            <button key={s} type="button" disabled={disabled} onClick={() => onSuggest(s)} className="h-10 rounded-sm border border-line bg-surface-2 px-3.5 t-label text-text transition-colors hover:bg-surface-3 disabled:opacity-50" data-testid="agent-suggestion">
              {s}
            </button>
          ))}
        </div>
      ) : null}
      {showChips ? (
        <div className="flex flex-wrap gap-2 ps-11" role="group" aria-label={t(`chips.${m.chips!.group}.label`)} data-testid={`agent-chips-${m.chips!.group}`}>
          {m.chips!.options.map((o) => (
            <button key={o} type="button" disabled={disabled} onClick={() => onChoice(m.chips!.group, o)} className="h-10 rounded-sm border border-line bg-surface-2 px-3.5 t-label text-text transition-colors hover:bg-surface-3 disabled:opacity-50" data-testid={`agent-chip-${o}`}>
              {t(`chips.${m.chips!.group}.${o}`)}
            </button>
          ))}
        </div>
      ) : null}
      {children ? <div className="md:ps-11">{children}</div> : null}
    </div>
  );
}

function Bubble({ role, children }: { role: 'user' | 'director'; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  if (role === 'user') {
    return (
      <motion.div initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="ms-auto max-w-[85%] whitespace-pre-wrap break-words rounded-lg rounded-ee-sm bg-surface-3 px-4 py-2.5 t-body text-text" data-role="user">
        {children}
      </motion.div>
    );
  }
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex max-w-[92%] items-start gap-3" data-role="director">
      <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-surface-2"><Clapperboard className="size-4 text-text" /></span>
      <div className="whitespace-pre-wrap break-words pt-1 t-body text-text">{children}</div>
    </motion.div>
  );
}

function Typing() {
  const t = useTranslations('agent');
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-surface-2"><Clapperboard className="size-4 text-text" /></span>
      <span className="inline-flex items-center gap-1" aria-label={t('thinking')}>
        {[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-pulse rounded-full bg-text-muted motion-reduce:animate-none" style={{ animationDelay: `${i * 160}ms` }} />)}
      </span>
    </div>
  );
}

function Composer({ stage, disabled, onSend }: { stage?: Conversation['stage']; disabled: boolean; onSend: (text: string) => void }) {
  const t = useTranslations('agent');
  const [text, setText] = React.useState('');
  const send = () => {
    const v = text.trim();
    if (!v || disabled) return;
    onSend(v);
    setText('');
  };
  return (
    <div className="shrink-0 border-t border-line bg-ink px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-5">
      <div className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-lg border border-line bg-surface-1 p-2 focus-within:border-ultra">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
          rows={1}
          maxLength={1000}
          placeholder={t(`composer.${stage ?? 'idea'}`)}
          aria-label={t('composer.label')}
          className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 t-body text-text outline-none placeholder:text-text-muted/70 [field-sizing:content]"
          data-testid="agent-input"
        />
        <button
            type="button"
            onClick={send}
            disabled={!text.trim() || disabled}
            className="grid size-10 shrink-0 place-items-center rounded-md bg-text text-ink transition-opacity disabled:opacity-40"
            aria-label={t('composer.send')}
            data-testid="agent-send"
          >
          <ArrowUp className="size-5" />
        </button>
      </div>
      <p className="mx-auto mt-1.5 max-w-3xl px-1 t-caption text-text-muted">{t('composer.hint')}</p>
    </div>
  );
}
