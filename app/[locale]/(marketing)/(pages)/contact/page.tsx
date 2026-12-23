import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowUpRight, Briefcase, Clock, LifeBuoy, Mail, Newspaper, ShieldAlert } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { PageHero } from '@/components/company/page-hero';
import { ContactForm } from '@/components/company/contact-form';
import { CompanyCard } from '@/components/company/company-card';
import { COMPANY } from '@/config/company';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'marketing.contact' });
  return { title: t('meta.title'), description: t('meta.description'), alternates: alternatesFor(locale, '/contact') };
}

const CHANNELS = [
  { key: 'help', Icon: LifeBuoy, href: '/help', internal: true },
  { key: 'support', Icon: Mail, href: `mailto:${COMPANY.email.support}`, value: COMPANY.email.support },
  { key: 'sales', Icon: Briefcase, href: '/enterprise#contact-sales', internal: true },
  { key: 'press', Icon: Newspaper, href: `mailto:${COMPANY.email.support}`, value: COMPANY.email.support },
  { key: 'safety', Icon: ShieldAlert, href: `mailto:${COMPANY.email.abuse}`, value: COMPANY.email.abuse },
] as const;

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('marketing.contact');
  return (
    <>
      <PageHero eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
      <div className="container-page grid gap-8 pb-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="contact-form-h">
          <h2 id="contact-form-h" className="sr-only">{t('formTitle')}</h2>
          <ContactForm variant="contact" />
        </section>
        <aside className="flex flex-col gap-3" aria-labelledby="contact-channels">
          <h2 id="contact-channels" className="t-label text-text">{t('channelsTitle')}</h2>
          <ul className="flex flex-col gap-2">
            {CHANNELS.map((c) => {
              const inner = (
                <>
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2"><c.Icon className="size-5 text-text" aria-hidden /></span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="t-label text-text">{t(`channels.${c.key}.title`)}</span>
                    <span className="t-caption text-text-muted">{'value' in c ? <span dir="ltr">{c.value}</span> : t(`channels.${c.key}.body`)}</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 text-text-muted transition-transform group-hover:-translate-y-0.5 rtl:-scale-x-100" aria-hidden />
                </>
              );
              const cls = 'group flex items-center gap-3 rounded-md border border-line bg-surface-1 p-3 transition-colors hover:bg-surface-2';
              return <li key={c.key}>{'internal' in c ? <Link href={c.href} className={cls}>{inner}</Link> : <a href={c.href} className={cls}>{inner}</a>}</li>;
            })}
          </ul>
          <div className="mt-2 flex gap-3 rounded-md bg-surface-1 p-4">
            <Clock className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden />
            <div>
              <p className="t-label text-text">{t('hours.title')}</p>
              <p className="t-body text-text-muted">{t('hours.body')}</p>
            </div>
          </div>
        </aside>
      </div>
      <CompanyCard className="container-page pb-10" />
    </>
  );
}
