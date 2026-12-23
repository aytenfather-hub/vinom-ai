import { getLocale, getTranslations } from 'next-intl/server';
import { Archive, ChevronDown, FileText, History, Scale } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { LEGAL_TEXTS, LEGAL_UPDATED } from '@/lib/content/legal-texts.generated';
import { parseLegal, type Block, type Inline } from '@/lib/legal/markdown';
import { COMPANY, LEGAL_VERSION_LIST, TERMS_VERSION, legalDateOf, legalVersionPath } from '@/config/company';
import { cn } from '@/lib/utils';
import { LegalToc } from '@/components/company/legal-toc';
import { ClauseLink, PrintButton } from './legal-actions';

export const LEGAL_DOCS = ['terms', 'acceptable-use', 'privacy', 'cookies', 'refunds'] as const;
export type LegalDocKey = (typeof LEGAL_DOCS)[number];
export const isLegalDoc = (d: string): d is LegalDocKey => (LEGAL_DOCS as readonly string[]).includes(d);

export function legalDoc(doc: LegalDocKey, locale: string) {
  return parseLegal(LEGAL_TEXTS[locale === 'ar' ? 'ar' : 'en'][doc]);
}

/** Versions (newest first) that contain this document. */
export const versionsOf = (doc: LegalDocKey) => LEGAL_VERSION_LIST.filter((v) => v.docs.includes(doc)).map((v) => v.version);

/** '2026-12-20' → '20 December 2026' / '20 ديسمبر 2026' (same format as the texts' "Last updated"). */
export function formatLegalDate(version: string, locale: string) {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${legalDateOf(version)}T00:00:00Z`));
}

/** In an archived text, links to other legal documents point to the same version (when that version has them). */
export function pinLinksToVersion(md: string, version: string) {
  const docs = LEGAL_VERSION_LIST.find((v) => v.version === version)?.docs ?? [];
  return md.replace(/\]\(\/legal\/([a-z-]+)\)/g, (m, d: string) => (docs.includes(d) ? `](${legalVersionPath(d, version)})` : m));
}

/** An archived version of a document: its frozen text (content/legal/versions). */
export interface LegalVersionSource { version: string; md: string }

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

export async function LegalPage({ doc, source }: { doc: LegalDocKey; source?: LegalVersionSource }) {
  const t = await getTranslations('legal.page');
  const locale = await getLocale();
  const ar = locale === 'ar';
  const d = source ? parseLegal(pinLinksToVersion(source.md, source.version)) : legalDoc(doc, locale);
  const version = source?.version ?? TERMS_VERSION;
  const versions = versionsOf(doc);
  const isCurrent = version === TERMS_VERSION;
  const replacedOn = versions[versions.indexOf(version) - 1];
  const selfHref = source ? legalVersionPath(doc, version) : `/legal/${doc}`;
  const docHref = (x: LegalDocKey) => (source && LEGAL_VERSION_LIST.find((v) => v.version === version)?.docs.includes(x) ? legalVersionPath(x, version) : `/legal/${x}`);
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
          <span data-testid="legal-updated">{t('updated')}: <time dateTime={legalDateOf(version)} className="font-semibold text-text">{formatLegalDate(version, locale)}</time></span>
          <span aria-hidden className="hidden sm:inline">·</span>
          <Link href={selfHref} locale={ar ? 'en' : 'ar'} lang={ar ? 'en' : 'ar'} className="font-semibold text-text underline underline-offset-4 print:hidden">{t('otherLang')}</Link>
          <PrintButton label={t('print')} />
        </div>
        <div role="note" data-testid="legal-governing" className="rounded-md border border-line bg-surface-2 p-4 t-body text-text">
          {ar ? <p>{t('governingAr')}</p> : <p>{t('governing')} <span lang="ar" dir="rtl" className="block pt-1 text-text-muted">{t('governingAr')}</span></p>}
        </div>
        {source ? (
          <div role="note" data-testid="legal-archived" data-version={version} className={cn('flex flex-col gap-2 rounded-md border p-4 t-body print:border-black print:text-black', isCurrent ? 'border-line bg-surface-2 text-text' : 'border-warning/50 bg-warning/10 text-text')}>
            <p className="inline-flex items-center gap-2 font-semibold"><Archive className="size-4 shrink-0" aria-hidden />{isCurrent ? t('archive.currentTitle') : t('archive.title')}</p>
            <p className="text-text-muted print:text-black">
              {isCurrent
                ? t('archive.currentBody', { date: formatLegalDate(version, locale) })
                : t('archive.body', { date: formatLegalDate(version, locale), replaced: formatLegalDate(replacedOn ?? TERMS_VERSION, locale) })}
            </p>
            <Link href={`/legal/${doc}`} data-testid="legal-archived-current" className="w-fit font-semibold text-text underline underline-offset-4 print:hidden">{t('archive.readCurrent')}</Link>
          </div>
        ) : null}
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

          <section aria-labelledby="legal-versions" data-testid="legal-versions" className="print:hidden">
            <h2 id="legal-versions" className="mb-1 inline-flex items-center gap-2 t-label text-text"><History className="size-4" aria-hidden />{t('versions.title')}</h2>
            <p className="mb-3 t-caption text-text-muted">{t('versions.note')}</p>
            <ul className="flex flex-col gap-1.5">
              {versions.map((v) => (
                <li key={v} className="flex flex-wrap items-center gap-x-3 gap-y-1 t-body">
                  <Link href={legalVersionPath(doc, v)} aria-current={v === version && source ? 'page' : undefined} className={cn('font-semibold underline underline-offset-4', v === version && source ? 'text-ember-ink' : 'text-text')}>
                    <time dateTime={legalDateOf(v)}>{formatLegalDate(v, locale)}</time>
                  </Link>
                  {v === TERMS_VERSION ? <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 t-caption text-text-muted">{t('versions.current')}</span> : null}
                </li>
              ))}
            </ul>
          </section>

          <nav aria-label={t('related')} className="print:hidden">
            <p className="mb-3 t-label text-text">{t('related')}</p>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {LEGAL_DOCS.filter((x) => x !== doc).map((x) => (
                <li key={x}>
                  <Link href={docHref(x)} className="flex h-full items-center gap-3 rounded-md border border-line bg-surface-1 p-3 t-label text-text hover:bg-surface-2">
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
