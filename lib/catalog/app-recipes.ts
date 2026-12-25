import { miniApps } from '@/components/apps/catalog';

/**
 * What each mini-app really runs: the model, its settings and the prompt built from the chosen style and the
 * user's text. The server builds the job from this (the browser sends only app, style and text) and prices it as
 * the underlying model, so the ✦ shown in the runner and the ✦ charged are the same number.
 * Apps not listed here stay «soon».
 */
export interface AppRecipe {
  tool: 'image.create' | 'video.create';
  model: string;
  params: Record<string, unknown>;
  /** video apps: the user's image is also the last frame, so the video ends on it exactly (a logo keeps its letters) */
  endOnInput?: boolean;
  /** prompt for style index `s` and the user's text `t` (may be empty) */
  prompt: (s: number, t: string) => string;
}

const KEEP = 'Keep the main subject exactly as in the photo: same shape, colours, face and identity.';
const q = (t: string) => t.replace(/["«»]/g, '').trim();
const pick = <T,>(arr: T[], i: number) => arr[Math.min(Math.max(0, i), arr.length - 1)];

/** photo apps never add captions of their own (a real run wrote "Greetings from …" on a postcard) */
const NO_TEXT = 'Do not add any text, captions, titles or watermarks.';

/** image → image apps: Nano Banana (identity-keeping edits, $0.039) */
const edit = (styles: string[], tail = ''): AppRecipe => ({
  tool: 'image.create', model: 'nano-banana', params: { numImages: 1, resolution: '1K' },
  prompt: (s, t) => [pick(styles, s), t ? `Context from the user: ${q(t)}.` : '', tail, NO_TEXT].filter(Boolean).join(' '),
});

/** image → video effects: the photo is the first frame; no sound (effects are watched muted) */
const vfx = (styles: string[], model = 'seedance-1-lite', params: Record<string, unknown> = { duration: 5, resolution: '720p' }): AppRecipe => ({
  tool: 'video.create', model, params: { ...params, sound: false },
  prompt: (s) => `${pick(styles, s)} Keep the main subject recognisable: same face, shape and colours. No on-screen text.`,
});

export const APP_RECIPES: Record<string, AppRecipe> = {
  'ramadan-lantern': edit([
    'Relight this photo with the warm golden glow of brass Ramadan lanterns (fanoos) hanging nearby, soft crescent-shaped bokeh in the background, evening mood.',
    'Place this photo’s subject in a lively night souk during Ramadan: hanging lanterns, warm string lights, gentle bokeh.',
    'Add a deep blue Ramadan night sky with a thin crescent moon and stars behind the subject, warm lantern light on the subject.',
  ], KEEP),
  'product-shot': edit([
    'Professional studio product photo: put this exact product on a white marble podium, soft key light, clean seamless background, crisp reflections.',
    'Professional product photo: this exact product standing on a smooth golden sand dune at sunset, soft long shadows.',
    'Luxury product photo: this exact product on deep burgundy velvet, dramatic soft spotlight, dark elegant background.',
    'Product photo: this exact product standing in shallow clear water with gentle ripples and caustic light, fresh bright mood.',
  ], 'Keep the product, its label and its text exactly the same. No added text.'),
  headshot: edit([
    'Turn this into a professional corporate headshot: neutral mid-grey studio backdrop, soft flattering key light, business attire, sharp focus on the eyes.',
    'Turn this into a professional headshot in a modern office with a softly blurred background, natural window light, business attire.',
    'Turn this into a professional outdoor headshot in warm golden-hour light, softly blurred greenery behind.',
  ], `${KEEP} Natural skin texture, no beautifying distortion.`),
  'sketch-render': edit([
    'Turn this rough sketch into a finished photorealistic render with realistic materials, lighting and shadows, following the sketch’s shapes and perspective exactly.',
    'Turn this sketch into a handmade clay model photographed on a table, soft studio light, following the sketch’s shapes.',
    'Turn this sketch into a finished watercolour illustration on textured paper, following the sketch’s lines.',
  ]),
  'photo-revive': edit([
    'Restore this old photograph: remove scratches, dust and tears, sharpen faces naturally, and add realistic natural colour.',
    'Restore this old photograph: remove scratches, dust and tears and sharpen faces naturally; keep it black and white.',
  ], 'Keep every person’s face, pose and clothing exactly the same.'),
  'pet-hero': edit([
    'Make this pet the hero of a cinematic sci-fi movie poster: space captain uniform, starship bridge, dramatic rim light. No text.',
    'Make this pet the hero of an epic desert adventure poster: knight armour, golden dunes, dramatic sunset. No text.',
    'Make this pet the hero of a superhero movie poster: cape, city skyline at night, dramatic lighting. No text.',
  ], 'Keep the pet’s face, fur colour and markings exactly the same.'),
  'clay-figure': edit([
    'Turn the person in this photo into a handmade matte clay figurine standing on a tiny wooden stage, soft studio light, shallow depth of field.',
    'Turn the person in this photo into a glossy collectible toy figure on a small display base, soft studio light.',
  ], 'Keep the face recognisable, the hairstyle and the clothing colours.'),
  'dune-postcard': edit([
    'Place the person from this photo in vast golden sand dunes at sunset, warm light, travel postcard look.',
    'Place the person from this photo in the desert under a clear starry night sky with the Milky Way, soft moonlight.',
    'Place the person from this photo in desert dunes on a misty early morning, soft pastel light.',
  ], KEEP),
  'perfume-splash': edit([
    'Luxury fragrance advertisement photo of this exact bottle with swirling oud smoke around it, dark background, golden rim light.',
    'Luxury fragrance advertisement photo of this exact bottle with a dynamic crystal-clear water splash frozen in motion, bright background.',
    'Luxury fragrance advertisement photo of this exact bottle surrounded by falling rose petals, soft pink light.',
  ], 'Keep the bottle, its cap, label and text exactly the same. No added text.'),
  'majlis-restyle': edit([
    'Redesign this room as a modern Arabic majlis: low sofas, neutral tones, brass accents, soft indirect lighting.',
    'Redesign this room as a traditional Najdi heritage majlis: carved wooden doors, floor cushions with red patterns, warm lamp light.',
    'Redesign this room in a calm minimal style: clean lines, light wood, white walls, a few plants.',
  ], 'Keep the room’s layout, walls, windows and camera angle exactly the same.'),
  // Nano Banana 3: the speech bubble is often Arabic, which v1 misspelled in a real run
  'comic-panel': {
    tool: 'image.create', model: 'nano-banana-3', params: { numImages: 1, resolution: '1K' },
    prompt: (s, t) => [
      pick(['Turn this photo into a black-and-white manga panel with screentone shading and speed lines.', 'Turn this photo into a classic American comic book panel with bold ink lines and halftone colours.'], s),
      t ? `Add one speech bubble that says exactly: "${q(t)}". Spell every letter exactly as given; no other text.` : 'No text.',
      KEEP,
    ].join(' '),
  },
  // text → image (Arabic lettering): Nano Banana 3 renders Arabic text best of our models
  'neon-calligraphy': {
    tool: 'image.create', model: 'nano-banana-3', params: { numImages: 1, resolution: '1K' },
    prompt: (s, t) => `Glowing neon sign of Arabic calligraphy in ${pick(['Thuluth', 'Kufic', 'Diwani'], s)} style that reads exactly "${q(t)}", mounted on a dark textured night wall, soft glow reflections. Spell the Arabic letters exactly as given; no other text.`,
  },
  'seasonal-card': {
    tool: 'image.create', model: 'nano-banana-3', params: { numImages: 1, resolution: '1K' },
    prompt: (s, t) => `${pick([
      'Elegant Eid greeting card: crescent moon, lanterns and geometric gold patterns on deep green.',
      'Elegant National Day greeting card: green and white festive design with fireworks and geometric patterns.',
      'Elegant wedding invitation card: ivory paper, gold floral ornaments and soft blush tones.',
      'Elegant New Year greeting card: midnight blue with gold fireworks and sparkles.',
    ], s)} The card shows this greeting exactly as written: "${q(t)}". Spell every letter exactly; no other text.`,
  },
  // image → video
  // MiniMax H3 Lite takes a first and a last frame: both are the logo, so the reveal lands on the exact logo
  'logo-reveal': {
    tool: 'video.create', model: 'minimax-h3-lite', params: { duration: 5, resolution: '768p', sound: false }, endOnInput: true,
    prompt: (s) => `Cinematic logo animation: ${pick(['glowing ember sparks burst from the logo, swirl around it and settle back', 'a desert sand storm sweeps across the logo and clears', 'gold foil flakes fly around the logo and settle'], s)}, dark background, gentle camera push-in. The logo itself never changes shape or letters.`,
  },
  // portrait → speaking video (Veo 3.1 Fast makes the voice and the lip sync together)
  'talking-portrait': {
    tool: 'video.create', model: 'veo-3-1-fast', params: { duration: 6, resolution: '720p', sound: true },
    prompt: (s, t) => `The person in the photo looks into the camera and says, in a ${pick(['warm, friendly', 'excited, energetic', 'calm, gentle'], s)} voice: "${q(t)}". Natural lip movement and small head movements, static camera, keep the face and background the same.`,
  },
  // ── global templates (night 2026-12-25) ──
  // image → video effects: Seedance 1 Lite at 720p (every plan may run it, and it has a fal route while Replicate rests)
  'earth-zoom': vfx([
    'Starting exactly on this photo, the camera rises straight up and pulls back continuously: the street, then the city, the country, the clouds and finally the whole planet Earth seen from space. One smooth continuous aerial zoom-out.',
    'Starting exactly on this photo, the camera spirals upward and backward in one continuous move, revealing the city, the coastline and finally the whole planet Earth turning in space.',
    'Starting exactly on this photo, the camera pulls back up into the night sky until the whole planet Earth is visible from space, its night side glowing with city lights.',
  ]),
  'photo-alive': vfx([
    'This old photograph gently comes to life: the people smile softly, blink and breathe naturally, tiny natural head movements, static camera. Keep the photo’s age, grain and colours.',
    'This old photograph gently comes to life: one person raises a hand and waves hello warmly, the others smile, static camera. Keep the photo’s age, grain and colours.',
    'This old photograph gently comes to life: the people look around slowly and smile at each other, static camera. Keep the photo’s age, grain and colours.',
  ]),
  'rotate-360': vfx([
    'The product stands on a slowly turning turntable while the camera stays still, a full 360-degree rotation, clean studio light, the product and its label never change.',
    'The camera orbits a full 360 degrees around the person, smooth and steady, the person stays still and keeps the same face, clothing and pose.',
  ]),
  'bullet-time': vfx([
    'Bullet time: the moment freezes completely mid-action, hair, dust and objects hang still in the air, while the camera sweeps smoothly in an arc around the subject.',
    'Bullet time in slow motion: time almost stops and the camera glides slowly around the subject in a half circle, particles suspended in the air.',
  ]),
  'crash-zoom': vfx([
    'A fast, punchy crash zoom straight into the subject’s face, slight motion blur, then the frame settles, energetic music-video style.',
    'A fast, punchy crash zoom out from the subject to a wide shot, slight motion blur, energetic music-video style.',
  ]),
  'fx-explosion': vfx([
    'A huge cinematic fireball explosion bursts behind the subject, debris and sparks fly, warm light on the subject, who stays calm and walks forward, action-movie style.',
    'A burst of bright colour powder explodes all around the subject in slow motion, joyful festival mood.',
  ]),
  'fx-inflate': vfx([
    'The subject puffs up like a shiny balloon, getting rounder and rounder, then gently floats up and away, playful and funny, soft physics.',
    'The subject squishes and inflates like a soft squishy toy, bouncing gently, playful and funny.',
  ]),
  'fx-anime': vfx([
    'The real scene smoothly transforms into a hand-drawn anime film style, soft painted backgrounds and expressive eyes, the subject turns toward the camera, gentle wind.',
    'The real scene smoothly transforms into a dynamic shonen anime style with bold lines and speed lines, the subject takes a heroic pose.',
  ]),
  // talking person (voice + lip sync in one model)
  'ugc-ad': {
    tool: 'video.create', model: 'veo-3-1-fast', params: { duration: 8, resolution: '720p', sound: true },
    prompt: (s, t) => `Vertical selfie-style creator video: the person in the photo holds the phone camera and talks straight to it in a ${pick(['excited, enthusiastic', 'honest, relaxed', 'quick, friendly'], s)} voice, saying: "${q(t)}". Natural lip movement and hand gestures, natural daylight, keep the face and clothing the same. No on-screen text.`,
  },
  // photo → photo (identity-keeping edits)
  'action-figure': {
    tool: 'image.create', model: 'nano-banana', params: { numImages: 1, resolution: '1K' },
    prompt: (s, t) => [
      pick([
        'Turn the person in this photo into a collectible action figure sealed inside a toy blister box with a clear plastic window, the figure standing in the moulded tray, product-photo lighting.',
        'Turn the person in this photo into a retro 1980s action figure inside a colourful vintage toy box with a clear window, slightly worn cardboard, nostalgic product photo.',
        'Turn the person in this photo into a premium collector’s edition figure inside a sleek black display box with a clear window and soft spotlight.',
      ], s),
      t ? `Small accessories next to the figure in the tray: ${q(t)}.` : 'A few small everyday accessories next to the figure in the tray.',
      'The figure keeps the person’s face, hairstyle and clothing. The box has no writing, logos or text.',
    ].join(' '),
  },
  'outfit-try-on': {
    tool: 'image.create', model: 'nano-banana', params: { numImages: 1, resolution: '1K' },
    prompt: (s, t) => [
      `Dress the person in this photo in: ${q(t)}.`,
      pick(['Clean light-grey studio background, fashion lookbook lighting.', 'A stylish city street background, natural daylight, fashion street-style photo.', 'Keep the original background.'], s),
      'Keep the face, hair, body shape and pose exactly the same; the clothes fit naturally.', NO_TEXT,
    ].join(' '),
  },
  'season-christmas': edit([
    'Place this photo’s subject in a cozy living room at Christmas: decorated tree with warm fairy lights, wrapped gifts, fireplace glow.',
    'Place this photo’s subject on a snowy evening street decorated for Christmas, warm shop lights and gentle falling snow.',
    'Place this photo’s subject in a festive Christmas market at night: wooden stalls, string lights, warm drinks, soft bokeh.',
  ], KEEP),
  'season-new-year': edit([
    'Place this photo’s subject in front of a city skyline at midnight with big colourful New Year fireworks, festive mood.',
    'Add falling gold confetti and sparkling New Year celebration lights around this photo’s subject.',
    'Place this photo’s subject at a glamorous New Year’s Eve party with balloons, sparklers and warm lights.',
  ], KEEP),
  'season-eid': edit([
    'Place this photo’s subject in front of a beautiful mosque at dusk on Eid, warm lanterns and a thin crescent moon in the sky.',
    'Place this photo’s subject in a warm family Eid gathering at home: festive decorations, lanterns, sweets on the table, soft light.',
    'Add festive Eid string lights, glowing lanterns and a crescent-moon night sky around this photo’s subject.',
  ], KEEP),
  'season-valentines': edit([
    'Add red roses and warm candlelight around this photo’s subject, romantic soft glow.',
    'Give this photo a dreamy pink Valentine’s mood: soft pink light, heart-shaped bokeh, petals in the air.',
    'Place this photo’s subject at an elegant candlelit dinner table for two with roses, romantic evening light.',
  ], KEEP),
  'season-halloween': edit([
    'Place this photo’s subject in a pumpkin patch at dusk with carved glowing jack-o’-lanterns, autumn leaves, a friendly spooky mood.',
    'Place this photo’s subject in front of a charming haunted house under a full moon, mist and bats, playful not scary.',
    'Add a fun Halloween costume-party setting around this photo’s subject: orange and purple lights, decorations, pumpkins.',
  ], KEEP),
  'season-lunar-new-year': edit([
    'Place this photo’s subject on a street hung with many red paper lanterns for Chinese New Year, warm festive light.',
    'Add a colourful Chinese dragon dance and red lanterns behind this photo’s subject, festive celebration.',
    'Give this photo a festive Chinese New Year look: red and gold decorations, plum blossoms, warm lantern light.',
  ], KEEP),
};

export const appRecipe = (slug: string) => APP_RECIPES[slug];
export const appStyleIndex = (slug: string, style: unknown) => {
  const app = miniApps.find((a) => a.slug === slug);
  const i = app ? app.styles.findIndex((s) => s.en === style) : -1;
  return Math.max(0, i);
};
/** The settings the server sends for an app run (also used by the runner to show the same price). */
export function appJob(slug: string, style: unknown, text: string) {
  const r = APP_RECIPES[slug];
  const app = miniApps.find((a) => a.slug === slug);
  if (!r || !app) return null;
  // photo apps keep the photo's own shape (no ratio → the model follows the input); text and video apps use the app's
  const ratio = r.tool === 'video.create' ? (app.ratio === '9:16' ? '9:16' : '16:9') : app.input === 'text' ? app.ratio : undefined;
  return {
    tool: r.tool, model: r.model, kind: app.kind, needsImage: app.input !== 'text', textRequired: !!app.textRequired, endOnInput: !!r.endOnInput,
    params: { model: r.model, ...(ratio ? { aspectRatio: ratio } : {}), ...r.params },
    prompt: r.prompt(appStyleIndex(slug, style), text),
  };
}
