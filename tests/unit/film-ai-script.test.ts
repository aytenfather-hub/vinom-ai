import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildStoryboard, dropRepeatedLook, scriptProblem, storyboardFromScript, storyPlan, styleLead, type ScriptShotIn } from '@/lib/film-storyboard';

// ---- no network, no money: Claude, the database and the switches are stand-ins
const calls: { system: string; content: string; model: string }[] = [];
const usage: { feature: string; usd: number }[] = [];
let replies: unknown[] = [];
let flagOn = true;
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      parse: async (req: { system: string; model: string; messages: { content: string }[] }) => {
        calls.push({ system: req.system, content: req.messages[0].content, model: req.model });
        const r = replies.shift();
        if (r instanceof Error) throw r;
        return { stop_reason: 'end_turn', parsed_output: r, usage: { input_tokens: 900, output_tokens: 650 } };
      },
    };
  },
}));
vi.mock('@/lib/supabase/admin', () => ({
  createServiceClient: () => ({
    rpc: async () => ({ data: true }),
    from: () => ({ insert: async (row: { feature: string; usd: number }) => { usage.push(row); return {}; } }),
  }),
}));
vi.mock('@/lib/server/flags', () => ({ flagMap: async () => new Map([['film.ai_script', { enabled: flagOn }]]) }));

const shot = (place: string, action: string, moment: string, camera: ScriptShotIn['camera'] = 'static'): ScriptShotIn => ({
  title_ar: 'لقطة', title_en: 'Shot', place, action, moment, camera,
  prompt: `A young Emirati falconer in a white kandura, ${action}, ${place}, ${moment}, warm cinematic light`,
});
const VARIED = [
  shot('a quiet desert camp before dawn', 'wakes up and pours Arabic coffee from a brass dallah', 'blue hour before sunrise', 'crane'),
  shot('the open dunes at sunrise', 'releases the falcon from his gloved hand into the sky', 'first golden light', 'tracking'),
  shot('high above a rocky canyon', 'the falcon dives fast towards a lure swinging on a rope', 'mid-morning, bright and tense', 'fpv'),
  shot('beside his old pickup truck on a gravel track', 'catches the returning falcon and smiles proudly', 'late afternoon calm', 'dolly-in'),
  shot('a crowded falcon market in the city', 'shows the falcon to his young son among the stalls', 'busy evening with lamps on', 'handheld'),
  shot('the rooftop of his house at night', 'sits with the hooded falcon looking at the city lights', 'night, peaceful ending', 'dolly-out'),
];
const SAME = Array.from({ length: 6 }, () => shot('the desert', 'stands with his falcon', 'sunset'));

beforeEach(() => { calls.length = 0; usage.length = 0; replies = []; flagOn = true; process.env.ANTHROPIC_API_KEY = 'test-key-not-real'; });

describe('the owner\'s rule: every shot is a different place, action and moment', () => {
  it('a varied script passes', () => expect(scriptProblem(VARIED, 6)).toBeNull());
  it('the same description six times fails, with the reason', () => expect(scriptProblem(SAME, 6)).toMatch(/same place/));
  it('same action in two places fails', () => {
    const s = [...VARIED]; s[3] = shot('a mountain village', s[1].action, 'noon');
    expect(scriptProblem(s, 6)).toMatch(/same action/);
  });
  it('the wrong number of shots fails', () => expect(scriptProblem(VARIED.slice(0, 3), 6)).toMatch(/exactly 6/));
  it('the old template repeated the idea in every shot (why this was needed)', () => {
    const t = buildStoryboard({ idea: 'صقّار إماراتي يدرّب صقره في الصحراء', length: 30, style: 'cinematic', aspect: '16:9', locale: 'ar' }, (p) => `${p}-${Math.random()}`);
    expect(t.scenes.every((sc) => sc.shots[0].prompt.includes('صقّار إماراتي يدرّب صقره في الصحراء'))).toBe(true);
  });
});

describe('storyboard from the script', () => {
  it('keeps the template settings, durations and character; one varied shot per scene', () => {
    let n = 0;
    const input = { idea: 'x', length: 60 as const, style: 'anime' as const, aspect: '9:16' as const, characterId: 'chr_1', locale: 'ar' as const };
    const d = storyboardFromScript(input, VARIED, (p) => `${p}${n++}`);
    const base = buildStoryboard(input, (p) => `${p}${n++}`);
    expect(d.settings).toEqual(base.settings);
    expect(d.scenes).toHaveLength(storyPlan(60).shots);
    expect(d.scenes.map((s) => s.shots[0].duration)).toEqual(base.scenes.map((s) => s.shots[0].duration));
    expect(d.scenes[1].shots[0].camera).toEqual(['tracking']);
    expect(d.scenes[0].shots[0].characters).toEqual(['chr_1']);
    expect(d.scenes[0].shots[0].prompt.startsWith('Hand-drawn anime style')).toBe(true);
    expect(d.scenes[0].title).toBe('1. لقطة');
    expect(new Set(d.scenes.map((s) => s.shots[0].prompt)).size).toBe(6);
  });
});

describe('aiStoryboard (switch film.ai_script)', () => {
  const body = { idea: 'صقّار إماراتي يدرّب صقره في الصحراء', length: 30 as const, style: 'cinematic' as const, aspect: '16:9' as const };
  it('one cheap call, varied shots', async () => {
    replies = [{ subject: 'A young Emirati falconer in a white kandura', shots: VARIED }];
    const { aiStoryboard } = await import('@/lib/server/film-script');
    const d = await aiStoryboard('u1', body, 'ar');
    expect(d?.scenes).toHaveLength(6);
    expect(calls).toHaveLength(1);
    expect(calls[0].model).toBe('claude-haiku-5-5');
    expect(calls[0].content).toContain('Shots: 6');
    expect(calls[0].content).toContain('<idea>');
    expect(usage[0].feature).toBe('film_script');
    expect(usage[0].usd).toBeLessThan(0.001); // 900 in + 650 out on Haiku 5.5 = $0.000415
  });
  it('a repeating script gets one retry with the reason', async () => {
    replies = [{ subject: 's', shots: SAME }, { subject: 's', shots: VARIED }];
    const { aiStoryboard } = await import('@/lib/server/film-script');
    const d = await aiStoryboard('u1', body, 'en');
    expect(d?.scenes).toHaveLength(6);
    expect(calls).toHaveLength(2);
    expect(calls[1].content).toMatch(/previous script was rejected: .*same place/);
  });
  it('two misses, an outage, or the switch off → null (the free template is used)', async () => {
    const { aiStoryboard } = await import('@/lib/server/film-script');
    replies = [{ subject: 's', shots: SAME }, { subject: 's', shots: SAME }];
    expect(await aiStoryboard('u1', body, 'ar')).toBeNull();
    expect(calls).toHaveLength(2); // never more than two calls per film
    replies = [new Error('overloaded')];
    expect(await aiStoryboard('u1', body, 'ar')).toBeNull();
    flagOn = false; calls.length = 0;
    expect(await aiStoryboard('u1', body, 'ar')).toBeNull();
    expect(calls).toHaveLength(0);
  });
  it('wired: a new film from an idea asks the screenwriter first; the button says it is writing', () => {
    const real = readFileSync('lib/server/film-real.ts', 'utf8');
    expect(real).toContain('await aiStoryboard(user, b.storyboard, locale) : null');
    expect(real).toContain('else data = initialFilm(b, locale)');
    expect(readFileSync('components/film/film-list.tsx', 'utf8')).toContain("'story.writing'");
    expect(readFileSync('app/api/catalog/route.ts', 'utf8')).toContain("'film.ai_script'");
  });
});

describe('the look sentence appears once (owner\'s note on the girl-and-robot film, staging)', () => {
  const lead = styleLead('cinematic');
  // the writer's three real descriptions from that film, before this fix
  const REAL = [
    'A small girl with short black hair in a yellow raincoat and red rubber boots kneels in a rainy forest clearing, lifting a small broken white robot with a dented copper head and one dim blue eye from wet ferns. Cinematic anamorphic look, shallow depth of field, rich moody contrast, cool blue dusk light, rain streaking through the trees.',
    'A small girl in a yellow raincoat sits inside a hollow tree trunk, carefully fitting tiny screws into the chest of a white robot with a copper head. Warm lantern light contrasts with the dark rainy forest outside. Its blue eye flickers and brightens. Cinematic anamorphic look, shallow depth of field, rich moody contrast.',
    'A small girl in a yellow raincoat and red boots floats beside a repaired white robot with a copper head and glowing blue eye, flying above rooftops of a sleeping city at dawn. Pink and gold sunrise light breaks through clearing clouds. Cinematic anamorphic look, shallow depth of field, rich moody contrast.',
  ];
  it('drops only the repeated look, keeps every real detail', () => {
    expect(dropRepeatedLook(REAL[0], lead)).toBe('A small girl with short black hair in a yellow raincoat and red rubber boots kneels in a rainy forest clearing, lifting a small broken white robot with a dented copper head and one dim blue eye from wet ferns. Cool blue dusk light, rain streaking through the trees.');
    expect(dropRepeatedLook(REAL[1], lead)).toBe('A small girl in a yellow raincoat sits inside a hollow tree trunk, carefully fitting tiny screws into the chest of a white robot with a copper head. Warm lantern light contrasts with the dark rainy forest outside. Its blue eye flickers and brightens.');
    expect(dropRepeatedLook(REAL[2], lead)).toBe('A small girl in a yellow raincoat and red boots floats beside a repaired white robot with a copper head and glowing blue eye, flying above rooftops of a sleeping city at dawn. Pink and gold sunrise light breaks through clearing clouds.');
  });
  it('a shot prompt has the look exactly once, at the start', () => {
    const shots = REAL.map((prompt, i) => ({ ...VARIED[i], prompt }));
    const d = storyboardFromScript({ idea: 'x', length: 15, style: 'cinematic', aspect: '16:9', locale: 'ar' }, shots, (p) => `${p}-${Math.random()}`);
    for (const sc of d.scenes) {
      const p = sc.shots[0].prompt;
      expect(p.startsWith(lead + '. ')).toBe(true);
      expect(p.match(/anamorphic/gi)).toHaveLength(1);
      expect(p.match(/depth of field/gi)).toHaveLength(1);
    }
  });
  it('a prompt without the look is unchanged; other looks too', () => {
    expect(dropRepeatedLook(VARIED[0].prompt, lead)).toBe(VARIED[0].prompt + '.');
    expect(dropRepeatedLook('A fox runs through snow. Hand-drawn anime style, vibrant cel shading.', styleLead('anime'))).toBe('A fox runs through snow.');
  });
  it('the writer is told the look is added by the server', () => {
    expect(readFileSync('lib/server/gen/agents.ts', 'utf8')).toContain('Look (added by the server, do not write it)');
  });
});
