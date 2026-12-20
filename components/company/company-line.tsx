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
      {companyLine(locale)}
    </p>
  );
}
