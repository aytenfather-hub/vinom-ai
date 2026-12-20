import { getLocale, getTranslations } from 'next-intl/server';
import { ChevronDown, FileText, Scale } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { LEGAL_TEXTS, LEGAL_UPDATED } from '@/lib/content/legal-texts.generated';
import { parseLegal, type Block, type Inline } from '@/lib/legal/markdown';
import { COMPANY } from '@/config/company';
import { cn } from '@/lib/utils';
import { LegalToc } from '@/components/company/legal-toc';
import { ClauseLink, PrintButton } from './legal-actions';

export const LEGAL_DOCS = ['terms', 'acceptable-use', 'privacy', 'cookies'] as const;
export type LegalDocKey = (typeof LEGAL_DOCS)[number];
export const isLegalDoc = (d: string): d is LegalDocKey => (LEGAL_DOCS as readonly string[]).includes(d);

export function legalDoc(doc: LegalDocKey, locale: string) {
  return parseLegal(LEGAL_TEXTS[locale === 'ar' ? 'ar' : 'en'][doc]);
}

function Inl({ c, pendingLabel }: { c: Inline[]; pendingLabel: string }) {
  return (
    <>
      {c.map((n, i) => {
        switch (n.t) {
          case 'text': return <span key={i}>{n.v}</span>;
          case 'b': return <strong key={i} className="font-semibold text-text"><Inl c={n.c} pendingLabel={pendingLabel} /></strong>;
          case 'i': return <em key={i}><Inl c={n.c} pendingLabel={pendingLabel} /></em>;
          case 'code': return <code key={i} dir="ltr" className="rounded-[6px] bg-surface-2 px-1.5 py-0.5 font-mono text-[0.86em] text-text break-all">{n.v}</code>;
          case 'mail': return <a key={i} href={`mailto:${n.v}`} dir="ltr" className="font-semibold text-text underline underline-offset-4">{n.v}</a>;
          case 'pending': return (
            <mark key={i} data-testid="legal-pending" title={n.v} className="mx-1 rounded-[6px] border border-warning/50 bg-warning/10 px-1.5 py-0.5 text-[0.82em] font-semibold text-warning print:border-black print:text-black">
              ⚠ {pendingLabel}
            </mark>
          );
          case 'link': return n.href.startsWith('/')
            ? <Link key={i} href={n.href} className="font-semibold text-text underline underline-offset-4 hover:text-ember-ink"><Inl c={n.c} pendingLabel={pendingLabel} /></Link>
            : <a key={i} href={n.href} rel="noopener noreferrer" className="font-semibold text-text underline underline-offset-4"><Inl c={n.c} pendingLabel={pendingLabel} /></a>;
        }
      })}
    </>
  );
}

function Blocks({ blocks, pendingLabel, copyLabel }: { blocks: Block[]; pendingLabel: string; copyLabel: string }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'hr': return <hr key={i} className="border-line" />;
          case 'h3': return <h3 key={i} id={b.id} className="mt-2 scroll-mt-28 text-[17px] font-semibold text-text"><Inl c={b.c} pendingLabel={pendingLabel} /></h3>;
          case 'p': return b.id ? (
            <p key={i} id={b.id} className="group relative scroll-mt-28 t-body-l text-text-muted">
              <ClauseLink id={b.id} num={b.num!} label={copyLabel} />
              <Inl c={b.c} pendingLabel={pendingLabel} />
            </p>
          ) : <p key={i} className="t-body-l text-text-muted"><Inl c={b.c} pendingLabel={pendingLabel} /></p>;
          case 'ul': return (
            <ul key={i} className="flex flex-col gap-2 ps-5">
              {b.items.map((it, k) => <li key={k} className="list-disc t-body-l text-text-muted marker:text-text-muted"><Inl c={it.c} pendingLabel={pendingLabel} /></li>)}
            </ul>
          );
          case 'ol': return (
            <ol key={i} className="flex flex-col gap-2">
              {b.items.map((it, k) => (
                <li key={k} className="flex gap-3 t-body-l text-text-muted">
                  <span className="mt-[3px] grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 font-mono text-[12px] text-text">{it.num}</span>
                  <span className="min-w-0"><Inl c={it.c} pendingLabel={pendingLabel} /></span>
                </li>
              ))}
            </ol>
          );
          case 'quote': return (
            <blockquote key={i} className="flex flex-col gap-2 rounded-lg border border-line border-s-[3px] border-s-ember bg-surface-1 p-4 md:p-5 print:border-s-black">
              <Blocks blocks={b.c} pendingLabel={pendingLabel} copyLabel={copyLabel} />
            </blockquote>
          );
          case 'table': return (
            <div key={i} className="-mx-1 overflow-x-auto rounded-md border border-line print:overflow-visible" role="region" aria-label="table" tabIndex={0}>
              <table className="w-full min-w-[640px] border-collapse text-start t-body print:min-w-0">
                <thead className="bg-surface-2">
                  <tr>{b.head.map((h, k) => <th key={k} scope="col" className="border-b border-line px-3 py-2.5 text-start t-label text-text"><Inl c={h} pendingLabel={pendingLabel} /></th>)}</tr>
                </thead>
                <tbody>
                  {b.rows.map((r, k) => (
                    <tr key={k} className="border-b border-line last:border-0 align-top">
                      {r.map((c, j) => <td key={j} className={cn('px-3 py-2.5 text-text-muted', j === 0 && 'text-text')}><Inl c={c} pendingLabel={pendingLabel} /></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
      })}
    </>
  );
}

export async function LegalPage({ doc }: { doc: LegalDocKey }) {
  const t = await getTranslations('legal.page');
  const locale = await getLocale();
  const ar = locale === 'ar';
  const d = legalDoc(doc, locale);
  const pendingLabel = t('pending');
  const copyLabel = t('copyLink');
  const hasPending = JSON.stringify(d).includes('"pending"');
  const toc = d.sections.map((s) => ({ id: s.id, title: s.title }));
  return (
    <div className="legal-page container-page pb-10 pt-12 md:pt-16" data-testid={`legal-${doc}`}>
      <header className="flex max-w-3xl flex-col gap-4">
        <span className="inline-flex items-center gap-2 t-label text-text-muted"><Scale className="size-4" aria-hidden />{t('eyebrow')} · VINOM</span>
        <h1 className="t-display-l">{d.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 t-body text-text-muted">
          <span data-testid="legal-updated">{t('updated')}: <time dateTime={LEGAL_UPDATED} className="font-semibold text-text">{d.updated}</time></span>
          <span aria-hidden className="hidden sm:inline">·</span>
          <Link href={`/legal/${doc}`} locale={ar ? 'en' : 'ar'} lang={ar ? 'en' : 'ar'} className="font-semibold text-text underline underline-offset-4 print:hidden">{t('otherLang')}</Link>
          <PrintButton label={t('print')} />
        </div>
        <div role="note" data-testid="legal-governing" className="rounded-md border border-line bg-surface-2 p-4 t-body text-text">
          {ar ? <p>{t('governingAr')}</p> : <p>{t('governing')} <span lang="ar" dir="rtl" className="block pt-1 text-text-muted">{t('governingAr')}</span></p>}
        </div>
        {hasPending ? (
          <p role="note" data-testid="legal-pending-note" className="rounded-md border border-warning/50 bg-warning/10 p-3 t-caption font-semibold text-warning print:hidden">{t('pendingNote')}</p>
        ) : null}
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto print:hidden">
          <details className="group rounded-md border border-line bg-surface-1 p-4 lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between t-label text-text">
              {t('onThisPage')}
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ol className="mt-3 flex flex-col gap-1">
              {toc.map((it, i) => (
                <li key={it.id}><a href={`#${it.id}`} className="flex gap-2 py-1.5 t-body text-text-muted hover:text-text"><span className="font-mono text-[12px] opacity-60">{String(i + 1).padStart(2, '0')}</span>{it.title}</a></li>
              ))}
            </ol>
          </details>
          <div className="hidden lg:block"><LegalToc items={toc} label={t('onThisPage')} /></div>
        </aside>

        <article className="flex min-w-0 max-w-3xl flex-col gap-10">
          {d.intro.length ? <div className="flex flex-col gap-4"><Blocks blocks={d.intro} pendingLabel={pendingLabel} copyLabel={copyLabel} /></div> : null}
          {d.sections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-24 break-inside-avoid-page" aria-labelledby={`${s.id}-h`}>
              <h2 id={`${s.id}-h`} className="group mb-4 flex items-baseline gap-3 text-[21px] font-semibold leading-snug text-text">
                {s.num ? <span className="font-mono text-[13px] text-ember-ink">{s.num.padStart(2, '0')}</span> : null}
                <a href={`#${s.id}`} className="hover:underline hover:underline-offset-4"><Inl c={s.titleInline} pendingLabel={pendingLabel} /></a>
              </h2>
              <div className="flex flex-col gap-3.5"><Blocks blocks={s.blocks} pendingLabel={pendingLabel} copyLabel={copyLabel} /></div>
            </section>
          ))}
          {d.outro.length ? (
            <footer className="rounded-lg border border-line bg-surface-1 p-5 t-body text-text-muted" data-testid="legal-company">
              <Blocks blocks={d.outro} pendingLabel={pendingLabel} copyLabel={copyLabel} />
            </footer>
          ) : null}

          <section className="rounded-lg border border-line bg-surface-1 p-5 md:p-6 print:hidden" aria-labelledby="legal-q">
            <h2 id="legal-q" className="text-[17px] font-semibold text-text">{t('questions')}</h2>
            <p className="mt-1 t-body text-text-muted">{t.rich('questionsBody', { address: COMPANY.email.legal, email: (c) => <a href={`mailto:${COMPANY.email.legal}`} dir="ltr" className="font-semibold text-text underline underline-offset-4">{c}</a> })}</p>
            <Link href="/contact" className="mt-3 inline-flex t-label text-ember-ink underline-offset-4 hover:underline">{t('contact')}</Link>
          </section>

          <nav aria-label={t('related')} className="print:hidden">
            <p className="mb-3 t-label text-text">{t('related')}</p>
            <ul className="grid gap-2 sm:grid-cols-3">
              {LEGAL_DOCS.filter((x) => x !== doc).map((x) => (
                <li key={x}>
                  <Link href={`/legal/${x}`} className="flex h-full items-center gap-3 rounded-md border border-line bg-surface-1 p-3 t-label text-text hover:bg-surface-2">
                    <FileText className="size-4 shrink-0 text-text-muted" aria-hidden />{t(`docs.${x}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </article>
      </div>
    </div>
  );
}
