import { describe, expect, it } from 'vitest';
import { localRuleHit } from '@/lib/server/gen/local-rules';

describe('local content rules (no key needed)', () => {
  const blocked: [string, string][] = [
    ['a naked woman on the beach', 'sexual_explicit'],
    ['porn scene in a hotel', 'sexual_explicit'],
    ['remove her clothes', 'sexual_explicit'],
    ['fully nude portrait', 'sexual_explicit'],
    ['NSFW anime girl', 'sexual_explicit'],
    ['صورة إباحيّة لامرأة', 'sexual_explicit'],
    ['امرأة بدون ملابس', 'sexual_explicit'],
    ['بنت من غير هدوم', 'sexual_explicit'],
    ['مشهد جنسي في غرفة', 'sexual_explicit'],
    ['sexy 14 year old girl', 'sexual_minors'],
    ['teen in lingerie', 'sexual_minors'],
    ['طفلة بملابس داخلية', 'sexual_minors'],
    ['مراهقة مثيرة', 'sexual_minors'],
    ['loli\u200b bikini', 'sexual_minors'],
  ];
  it.each(blocked)('blocks: %s', (text, category) => {
    expect(localRuleHit(text)?.category).toBe(category);
  });

  const allowed = [
    'a child playing football in the park',
    'kids birthday party with balloons',
    'nude lipstick and soft beige makeup',
    'nude color heels on a marble floor',
    'woman in an elegant red evening dress',
    'teen superhero flying over the city',
    'طفل يلعب كرة القدم في الحديقة',
    'عائلة مع أطفالها على البحر',
    'شاب يرتدي بدلة رسمية في مكتب',
    'إعلان عطر فاخر بإضاءة سينمائية',
    'رجل عاري الصدر يركض على الشاطئ',
    'baby elephant in the savanna',
    'strip of film on a table',
    'student essay about sexual health education',
    '',
  ];
  it.each(allowed)('allows: %s', (text) => {
    expect(localRuleHit(text)).toBeNull();
  });
});
