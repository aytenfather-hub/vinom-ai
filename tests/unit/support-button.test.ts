import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const launcher = readFileSync('components/support/support-launcher.tsx', 'utf8');
const mount = readFileSync('components/support/support-mount.tsx', 'utf8');
const hidden = new RegExp(/HIDDEN = \/(.*)\/;/.exec(launcher)![1]);
const ar = JSON.parse(readFileSync('messages/ar/help.json', 'utf8'));
const en = JSON.parse(readFileSync('messages/en/help.json', 'utf8'));

describe('support button', () => {
  it('stays off the help, contact and legal pages only', () => {
    for (const p of ['/ar/help', '/en/help/credits', '/ar/contact', '/en/legal/terms', '/help']) expect(hidden.test(p)).toBe(true);
    for (const p of ['/ar', '/en/pricing', '/ar/tools', '/en/helpful-thing', '/ar/models/flux']) expect(hidden.test(p)).toBe(false);
  });
  it('is behind its own switch and waits for the cookie choice', () => {
    expect(mount).toContain("featureOn('support.button')");
    expect(launcher).toContain('readConsent() !== null');
  });
  it('has every label in Arabic and English', () => {
    for (const k of ['button', 'title', 'body', 'helpTitle', 'helpBody', 'contactTitle', 'contactBody']) {
      expect(ar.launcher[k]).toBeTruthy();
      expect(en.launcher[k]).toBeTruthy();
    }
  });
});
