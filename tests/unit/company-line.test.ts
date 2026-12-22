import { describe, expect, it } from 'vitest';
import { COMPANY, COMPANY_LINE } from '@/config/company';

describe('company line (footer + contact)', () => {
  it('is exactly the owner-approved text', () => {
    expect(COMPANY_LINE.ar).toBe('فينوم (VINOM) اسم تجاري لشركة Rival Shop Ltd، شركة مسجّلة في إنجلترا وويلز برقم 16752484. العنوان المسجّل: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ، المملكة المتحدة.');
    expect(COMPANY_LINE.en).toBe('VINOM is a trading name of Rival Shop Ltd, a company registered in England and Wales (Company No. 16752484). Registered office: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom.');
    expect(COMPANY.email.support).toBe('info@vinomai.com');
  });
});
