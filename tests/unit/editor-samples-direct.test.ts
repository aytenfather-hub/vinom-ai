import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isUnsavedSample } from '@/components/edit/media-utils';

/**
 * «جرّب عيّنة» in the video editor copied our sample into the customer's library first, through the safety scan;
 * with the scan down (staging has no key) it failed with 503 and the editor could not be tried at all.
 * Trim, text and export happen in the browser, so a sample is used as it is; the copy waits for subtitles.
 */
describe('video editor uses samples as they are', () => {
  const picker = readFileSync('components/edit/source-picker.tsx', 'utf8');
  const editor = readFileSync('components/editor/video-editor.tsx', 'utf8');
  it('the picker skips the copy only when asked', () => {
    expect(picker).toContain('const pendingUrl = !keepSamples && isUnsavedSample(value) ? value.url : null;');
    expect(picker).toMatch(/keepSamples = false/);
  });
  it('the editor asks for it behind editor.samples_direct', () => {
    expect(editor).toContain("useFeature('editor.samples_direct')");
    expect(editor).toContain('keepSamples={samplesDirect}');
    expect(readFileSync('app/api/catalog/route.ts', 'utf8')).toContain("'editor.samples_direct'");
  });
  it('subtitles copy the sample first (the server takes only own files)', () => {
    const subs = editor.slice(editor.indexOf('const autoSubs'), editor.indexOf("tool: 'edit.subtitles'"));
    expect(subs).toContain('isUnsavedSample(ref)');
    expect(subs).toContain('upload.mutateAsync(await sampleFile(ref))');
  });
  it('only our own samples skip the copy, never a customer link', () => {
    expect(isUnsavedSample({ id: 's', kind: 'video', url: 'https://jbtlawklmzmdbatrnxlw.supabase.co/storage/v1/object/public/site-media/v1/vid-03-s.mp4' })).toBe(true);
    expect(isUnsavedSample({ id: 'x', kind: 'video', url: 'https://evil.example/v.mp4' })).toBe(false);
    expect(isUnsavedSample({ id: 'a', kind: 'video', url: '/samples/videos/vid-01.mp4', assetId: 'a1' })).toBe(false);
  });
});
