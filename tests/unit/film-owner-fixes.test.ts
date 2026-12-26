import { describe, expect, it } from 'vitest';
import { assumedCulture, cleanTitle, neutralizeCulture, shortTitle } from '@/lib/film-storyboard';
import { unkeyedProviders } from '@/lib/server/gen/provider-health';
import { flagUsersFor } from '@/lib/server/flags';
import { capFor, overCap } from '@/lib/server/gen/user-cap';

// Owner test on staging (Dec 2026): 8 problems. These cover the pure rules behind the fixes.
describe('a provider without a key is under maintenance on that server (item 1)', () => {
  it('lists the providers whose key is missing', () => {
    expect(unkeyedProviders({ replicate: false, fal: false, elevenlabs: false })).toEqual(['replicate', 'fal', 'elevenlabs']);
    expect(unkeyedProviders({ replicate: true, fal: true, elevenlabs: true })).toEqual([]);
    expect(unkeyedProviders({ replicate: false, fal: true, elevenlabs: true })).toEqual(['replicate']);
  });
});

describe('the writer never assumes nationality or local dress (item 5)', () => {
  const idea = 'رجل عجوز يزرع شجرة صغيرة في حديقة بيته';
  it('flags kandura, ghutra and Emirati when the idea never said so', () => {
    const got = assumedCulture(idea, ['An old Emirati man in a white kandura and ghutra plants a sapling']);
    expect(got).toContain('Emirati');
    expect(got.some((t) => t.startsWith('robe'))).toBe(true);
    expect(got.some((t) => t.startsWith('headdress'))).toBe(true);
  });
  it('allows them when the idea says them (Arabic or English)', () => {
    expect(assumedCulture('رجل إماراتي بالكندورة والغترة يزرع نخلة', ['An Emirati man in a white kandura and ghutra plants a palm'])).toEqual([]);
    expect(assumedCulture('A Japanese grandmother in a kimono makes tea', ['A Japanese grandmother in a kimono pours tea'])).toEqual([]);
    expect(assumedCulture('جدة في دبي تحضّر القهوة', ['An Emirati grandmother pours coffee'])).toEqual([]);
  });
  it('the Arabic language of the idea alone is not a reason', () => {
    expect(assumedCulture('امرأة تقرأ كتاباً على الشاطئ', ['An Arab woman in a hijab reads on the beach']).length).toBe(2);
  });
  it('neutral scripts pass', () => {
    expect(assumedCulture(idea, ['An old man in a grey cardigan and flat cap kneels in his garden, planting a small tree'])).toEqual([]);
  });
  it('a last-resort clean-up makes the words neutral', () => {
    const out = neutralizeCulture(idea, 'An old Emirati man in a white kandura plants a sapling');
    expect(out).not.toMatch(/emirati|kandura/i);
    expect(assumedCulture(idea, [out])).toEqual([]);
  });
});

describe('a short, complete film title (item 6)', () => {
  it('never ends on a cut preposition', () => {
    expect(shortTitle('رجل عجوز يزرع شجرة صغيرة في حديقة بيته وقت الغروب')).toBe('رجل عجوز يزرع شجرة صغيرة');
    expect(shortTitle('An old man plants a small tree in his garden at sunset')).toBe('An old man plants');
    expect(shortTitle('قهوة عربية تتحضّر في بيت قديم وقت الغروب، وجدّة بتصبّها لحفيدها')).toBe('قهوة عربية تتحضّر في بيت');
    // the title the owner saw cut: never ends on «في»
    expect(shortTitle('رجل عجوز يزرع شجرة صغيرة في')).toBe('رجل عجوز يزرع شجرة صغيرة');
  });
  it('stops at the first clause and stays short', () => {
    expect(shortTitle('Rain on a city, a girl runs home at night')).toBe('Rain on a city');
    expect(shortTitle('x'.repeat(80)).length).toBeLessThanOrEqual(40);
  });
  it('accepts a writer title only when short and complete', () => {
    expect(cleanTitle('شجرة الجدّ')).toBe('شجرة الجدّ');
    expect(cleanTitle('«The Last Tree»')).toBe('The Last Tree');
    expect(cleanTitle('رجل عجوز يزرع شجرة صغيرة في')).toBeNull();
    expect(cleanTitle('one two three four five six seven')).toBeNull();
    expect(cleanTitle('')).toBeNull();
  });
});

describe('a switch for one account on one site (item 7)', () => {
  const rows = [
    { flag_key: 'film.live', user_id: 'qa', site: 'open-deepskyblue-dolphin-04.hostingersite.com' },
    { flag_key: 'film.cast', user_id: 'qa', site: null },
  ];
  it('applies the staging row on staging only', () => {
    expect(flagUsersFor(rows, 'open-deepskyblue-dolphin-04.hostingersite.com').get('film.live')?.has('qa')).toBe(true);
    expect(flagUsersFor(rows, 'vinomai.com').get('film.live')).toBeUndefined();
    expect(flagUsersFor(rows, 'vinomai.com').get('film.cast')?.has('qa')).toBe(true);
  });
  it('the cap for this site, then the cap for every site; and the limit itself', () => {
    const caps = [{ cap_credits: 300, since: '2026-12-26', site: 'open-deepskyblue-dolphin-04.hostingersite.com' }];
    expect(capFor(caps, 'open-deepskyblue-dolphin-04.hostingersite.com')?.cap_credits).toBe(300);
    expect(capFor(caps, 'vinomai.com')).toBeNull();
    expect(overCap(300, 285, 15)).toBe(false);
    expect(overCap(300, 290, 15)).toBe(true);
  });
});
