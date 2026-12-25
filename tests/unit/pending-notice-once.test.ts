import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** «فكرتك محفوظة» came back on every app page: the idea was cleared only by a manual close, not when the notice faded. */
describe('the saved-idea notice is shown once', () => {
  const src = readFileSync('components/providers/pending-prompt-restore.tsx', 'utf8');
  it('cleared before the notice is shown, and when sent to the studio', () => {
    const show = src.indexOf("toast(t('title')");
    expect(src.lastIndexOf('clearPending();', show)).toBeGreaterThan(src.indexOf('shown.current = true;'));
    expect(src).toContain('{ clearPending(); router.replace(studioHref(p)); return; }');
  });
  it('no longer depends on a manual close', () => expect(src).not.toContain('onDismiss'));
});
