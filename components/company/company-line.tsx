import { companyLine } from '@/config/company';
import { cn } from '@/lib/utils';

/**
 * The registration line under «© 2026 VINOM AI». Pure text, so it works in server, client and the
 * last-resort error page alike. text-text-muted passes AA on every surface it sits on (dark ≈ 7.5:1, light ≈ 6.4:1).
 */
export function CompanyLine({ locale, className }: { locale: string; className?: string }) {
  const ar = locale === 'ar';
  return (
    <p data-testid="company-line" lang={ar ? 'ar' : 'en'} dir={ar ? 'rtl' : 'ltr'} className={cn('t-caption text-text-muted', className)}>
      {ar ? <LtrIslands text={companyLine(locale)} /> : companyLine(locale)}
    </p>
  );
}

/** Latin runs inside the Arabic line ("Rival Shop Ltd", a Latin street address) are isolated as LTR,
 *  so the browser never reorders them (without this "71-75" shows as "75-71"). The visible text is unchanged. */
const LATIN_RUN = /([A-Za-z0-9][A-Za-z0-9 .,\-]*[A-Za-z0-9])/g;
function LtrIslands({ text }: { text: string }) {
  const parts = text.split(LATIN_RUN);
  // translate="no": the legal name and the Companies House address stay exactly as registered (no browser translation)
  return <>{parts.map((p, i) => (i % 2 === 1 && /[A-Za-z]/.test(p) ? <bdi key={i} dir="ltr" lang="en" translate="no">{p}</bdi> : p))}</>;
}
