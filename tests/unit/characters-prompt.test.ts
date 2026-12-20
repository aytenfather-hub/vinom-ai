import { describe, expect, it } from 'vitest';
import { characterPrompt, hasMention, MENTION_RE, planCharacterRefs } from '@/lib/characters/prompt';

const noor = { handle: 'noor', name: 'Noor', description: '', assetIds: ['a1', 'a2', 'a3', 'a4', 'a5'] };
const omar = { handle: 'omar_1', name: 'Omar', description: 'tall, short beard', assetIds: ['b1', 'b2'] };

describe('character mentions', () => {
  it('finds @handles but not e-mails or @@', () => {
    expect(hasMention('a portrait of @noor at sunset')).toBe(true);
    expect(hasMention('mail me at hi@noor.com')).toBe(false);
    expect([...'@noor and @omar_1, @x'.matchAll(MENTION_RE)].map((m) => m[1])).toEqual(['noor', 'omar_1']);
  });

  it('refuses models that take no reference photos', () => {
    const r = planCharacterRefs('flux-1-1-pro', [noor], 0);
    expect(r).toMatchObject({ ok: false, code: 'character_model' });
  });

  it('fits the photos to the model and the user’s own references', () => {
    expect(planCharacterRefs('nano-banana', [noor], 0)).toEqual({ ok: true, picks: [['a1', 'a2', 'a3']] });
    expect(planCharacterRefs('nano-banana', [noor, omar], 1)).toEqual({ ok: true, picks: [['a1'], ['b1']] });
    expect(planCharacterRefs('nano-banana-3', [noor, omar], 0)).toEqual({ ok: true, picks: [['a1', 'a2', 'a3', 'a4'], ['b1', 'b2']] });
    expect(planCharacterRefs('nano-banana', [noor, omar], 2)).toMatchObject({ ok: false, code: 'too_many_refs' });
  });

  it('names who is in which reference image', () => {
    const out = characterPrompt('@noor and @omar_1 drinking coffee', [noor, omar], [3, 2], 1);
    expect(out.startsWith('Noor and Omar drinking coffee')).toBe(true);
    expect(out).toContain('Reference images 1–3 show Noor:');
    expect(out).toContain('Reference images 4–5 show Omar (tall, short beard):');
    expect(out).toContain('Reference image 6 is another reference');
  });
});
