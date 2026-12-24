'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Sparkles } from 'lucide-react';
import { AskBox, type AskCopy } from '@/components/support/ask-box';

const ASK_KEYS = ['label', 'placeholder', 'ask', 'asking', 'from', 'human', 'talk', 'notHelpful', 'again', 'error', 'limited', 'note'] as const;

/** Help center: the support assistant (POST /api/support/ask). Answers from the help articles; hands off to /contact. */
export function SupportAsk() {
  const t = useTranslations('help.assistant');
  const [hidden, setHidden] = React.useState(false);
  const copy: AskCopy = Object.fromEntries(ASK_KEYS.map((k) => [k, t(k)])) as unknown as AskCopy;

  if (hidden) return null;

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

        <AskBox copy={copy} onUnavailable={() => setHidden(true)} />
      </div>
    </section>
  );
}
