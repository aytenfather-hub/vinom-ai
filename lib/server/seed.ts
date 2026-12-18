import 'server-only';
import type { DB } from './db';
import type {
  Asset, Generation, LedgerEntry, Notification, NotificationKind, PlanId, Preferences, Profile, User, Wallet,
} from '@/lib/types';
import { getPlan } from '@/config/plans';
import { pickAudio, pickImage, pickVideo } from '@/lib/samples';

/** Deterministic PRNG so the demo looks the same on every boot. */
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEMO_USERS = {
  free: 'u_free',
  pro: 'u_pro',
  admin: 'u_admin',
} as const;

const PROMPTS = [
  'A lone rider crossing golden dunes at sunset, cinematic wide shot, dust in the air',
  'Macro shot of perfume bottle on black glass, ember rim light, luxury commercial',
  'Futuristic Riyadh skyline at night, rain reflections, slow dolly in',
  'Cozy coffee shop interior, morning light, steam rising from a cup, 35mm film',
  'Astronaut floating above a glowing planet, stars, epic orbit shot',
  'Traditional Arabic calligraphy dissolving into golden particles',
  'Product hero: white sneakers levitating, studio softbox, slow spin',
  'Foggy pine forest at dawn, volumetric light rays, drone reveal',
  'Portrait of a falconer in the desert, golden hour, shallow depth of field',
  'Neon street food market, handheld tracking shot, vibrant colors',
  'Ocean waves crashing on black rocks, slow motion, moody sky',
  'Minimal claymation character waving hello, pastel background',
  'Smartphone unboxing on marble table, top-down, satisfying reveal',
  'Old Jeddah balcony with wooden mashrabiya, warm afternoon light',
  'Abstract liquid metal morphing into a logo, chrome reflections',
  'Snowy mountain lake, mirror reflection, aerial establishing shot',
  'Chef plating a dish, close-up, steam and sauce drizzle, commercial',
  'Vintage car driving along coastal road, golden hour, tracking shot',
  'Anime girl on rooftop at dusk, city lights below, wind in hair',
  'Watercolor painting of a camel caravan under a full moon',
  'صحراء ذهبية وقت الغروب مع قافلة جمال، لقطة سينمائية واسعة',
  'فنجان قهوة عربية مع تمر على طاولة خشبية، إضاءة دافئة',
  'مدينة مستقبلية في الليل مع انعكاسات المطر، حركة كاميرا بطيئة',
  'خط عربي ذهبي يتحول إلى شرارات متطايرة',
];

const COMMUNITY = [
  ['noura.frames', 'Noura Frames'], ['khalid.vfx', 'Khalid VFX'], ['mira.studio', 'Mira Studio'], ['ziad.makes', 'Ziad Makes'],
  ['lina.motion', 'Lina Motion'], ['omar.cuts', 'Omar Cuts'], ['hala.art', 'Hala Art'], ['yousef.ads', 'Yousef Ads'],
  ['reem.creates', 'Reem Creates'], ['faisal.film', 'Faisal Film'], ['dana.draws', 'Dana Draws'], ['sami.sound', 'Sami Sound'],
  ['aya.light', 'Aya Light'], ['tariq.drone', 'Tariq Drone'], ['jude.pixels', 'Jude Pixels'], ['majed.reels', 'Majed Reels'],
  ['sara.lens', 'Sara Lens'], ['basil.cgi', 'Basil CGI'], ['rana.story', 'Rana Story'], ['adam.loop', 'Adam Loop'],
] as const;

const IMAGE_MODELS = ['ember-image-2', 'lumen-xl', 'inkline', 'ember-edit'];
const VIDEO_MODELS = ['ember-motion-2', 'drift-cinema', 'pulse-fast', 'atlas-4k'];
const RATIOS_IMG = ['1:1', '4:5', '9:16', '16:9', '21:9'];
const RATIOS_VID = ['16:9', '9:16', '1:1'];

function defaultPrefs(userId: string, locale: 'en' | 'ar' = 'en'): Preferences {
  const kinds: NotificationKind[] = ['generation_done', 'generation_failed', 'low_credits', 'invoice', 'comment_reply', 'product_update', 'follow'];
  return {
    userId,
    locale,
    theme: 'dark',
    reduceMotion: false,
    timeZone: 'Asia/Riyadh',
    currency: 'USD',
    defaults: {
      imageModel: 'ember-image-2',
      videoModel: 'ember-motion-2',
      resolution: '720p',
      aspectRatio: '16:9',
      autoEnhance: false,
      soundOn: true,
      autoPublish: false,
      watermark: false,
    },
    notifications: Object.fromEntries(kinds.map((k) => [k, { email: k === 'invoice' || k === 'low_credits', inApp: true }])) as Preferences['notifications'],
    lowCreditThreshold: 50,
  };
}

export function seed(): DB {
  const rnd = mulberry32(20261218);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
  const now = Date.now();
  const ago = (mins: number) => new Date(now - mins * 60_000).toISOString();
  const db: DB = {
    users: new Map(), profiles: new Map(), preferences: new Map(), wallets: new Map(), subscriptions: new Map(),
    ledger: [], holds: new Map(), generations: new Map(), assets: new Map(), folders: new Map(), projects: new Map(),
    projectMembers: [], characters: new Map(), characterImages: [], notifications: [], invoices: [], paymentMethods: [],
    apiKeys: new Map(), referrals: [], coupons: new Map(), sessions: [], tickets: new Map(), flags: new Map(), audit: [],
    reports: new Map(), comments: [], likes: new Set(), follows: new Set(), blocks: new Set(),
    bannedWords: ['gore', 'nsfw-example', 'deepfake-of-public-figure'],
    modelOverrides: new Map(), presetOverrides: new Map(),
    content: {
      banners: [
        { id: 'bn_1', title: 'Ember Motion 2 is live — native sound', href: '/models/ember-motion-2', seed: 'banner-motion', active: true },
        { id: 'bn_2', title: 'Marketing Studio: product → ad in one click', href: '/app/marketing', seed: 'banner-ads', active: true },
        { id: 'bn_3', title: '50% off yearly plans this week', href: '/pricing', seed: 'banner-sale', active: true },
      ],
      announcements: [{ id: 'an_1', text: 'New: Arabic Gulf voices in Voxa', active: true }],
    },
    bootedAt: now,
  };

  // ------------------------------------------------------------------ users
  const addUser = (id: string, email: string, role: User['role'], planId: PlanId, profile: Partial<Profile>, balance: number, locale: 'en' | 'ar' = 'en') => {
    db.users.set(id, {
      id, email, role, status: 'active', createdAt: ago(60 * 24 * (30 + rnd() * 300)), lastSeenAt: ago(rnd() * 600),
      emailVerified: true, identities: role === 'admin' ? ['google'] : ['google', 'apple'].slice(0, 1 + Math.floor(rnd() * 2)) as User['identities'],
      twoFactorEnabled: role === 'admin', demo: true,
    });
    db.profiles.set(id, {
      userId: id, username: profile.username!, displayName: profile.displayName!, avatarSeed: profile.username!,
      bio: profile.bio ?? '', links: profile.links ?? [], interests: profile.interests ?? ['social'],
      followers: Math.floor(rnd() * 5000), following: Math.floor(rnd() * 300), likes: Math.floor(rnd() * 20000), onboarded: true,
    });
    db.preferences.set(id, defaultPrefs(id, locale));
    const wallet: Wallet = { userId: id, balance, held: 0, lifetimeSpent: Math.floor(rnd() * 8000) };
    db.wallets.set(id, wallet);
    const plan = getPlan(planId);
    db.subscriptions.set(id, {
      id: `sub_${id}`, userId: id, planId, interval: planId === 'free' ? 'monthly' : rnd() > 0.5 ? 'yearly' : 'monthly',
      status: 'active', currentPeriodEnd: new Date(now + 1000 * 60 * 60 * 24 * (5 + rnd() * 25)).toISOString(),
      cancelAtPeriodEnd: false, createdAt: ago(60 * 24 * 90),
    });
    if (plan.monthlyCredits) {
      db.ledger.push({ id: `led_${id}_sub`, userId: id, kind: 'subscription', amount: plan.monthlyCredits, balanceAfter: plan.monthlyCredits, status: 'settled', description: `${plan.name.en} plan — monthly credits`, createdAt: ago(60 * 24 * 12) });
    }
  };

  addUser(DEMO_USERS.free, 'free.demo@vinomai.com', 'user', 'free', { username: 'sara.demo', displayName: 'Sara (Free demo)', bio: 'Trying VINOM on the free plan.', interests: ['social'] }, 24);
  addUser(DEMO_USERS.pro, 'pro.demo@vinomai.com', 'user', 'pro', {
    username: 'layla.creates', displayName: 'Layla Haddad', bio: 'Content creator · Riyadh. Ads, reels and short films made with VINOM.',
    links: [{ label: 'Instagram', url: 'https://instagram.com/' }, { label: 'Website', url: 'https://example.com' }], interests: ['ads', 'social', 'film'],
  }, 229, 'en');
  addUser(DEMO_USERS.admin, 'admin.demo@vinomai.com', 'admin', 'ultimate', { username: 'vinom.admin', displayName: 'Omar (Admin demo)', bio: 'VINOM operations.', interests: ['ads'] }, 3800);
  COMMUNITY.forEach(([username, displayName], i) => {
    addUser(`u_c${i}`, `${username}@example.com`, 'user', pick(['free', 'basic', 'pro', 'ultimate'] as const), { username, displayName, bio: 'VINOM community creator (demo).' }, Math.floor(rnd() * 900));
  });

  // ------------------------------------------------------------------ generations
  const mkGen = (userId: string, i: number, opts: Partial<Generation> = {}): Generation => {
    const isVideo = opts.tool ? opts.tool.startsWith('video') || opts.tool.startsWith('mstudio') : rnd() > 0.45;
    const isAudio = opts.tool?.startsWith('audio');
    const model = opts.model ?? (isAudio ? 'voxa' : isVideo ? pick(VIDEO_MODELS) : pick(IMAGE_MODELS));
    const ratio = isVideo ? pick(RATIOS_VID) : pick(RATIOS_IMG);
    const id = opts.id ?? `gen_${userId}_${i}`;
    const prompt = opts.prompt ?? pick(PROMPTS);
    const created = opts.createdAt ?? ago(i * 47 + rnd() * 30);
    const tool = opts.tool ?? (isVideo ? 'video.create' : 'image.create');
    const status = opts.status ?? 'succeeded';
    const outputs: Generation['outputs'] = [];
    if (status === 'succeeded') {
      if (isAudio) {
        const a = pickAudio(model === 'score' ? 'music' : model === 'foley' ? 'sfx' : 'voice', id);
        outputs.push({ id: `${id}_o0`, kind: 'audio', url: a.file, durationSec: a.duration });
      } else if (isVideo) {
        const v = pickVideo(ratio, id);
        outputs.push({ id: `${id}_o0`, kind: 'video', url: v.file, thumbUrl: v.poster, width: v.width, height: v.height, durationSec: v.duration, hasAudio: rnd() > 0.5 });
      } else {
        const n = opts.params?.numImages ? Number(opts.params.numImages) : 1 + Math.floor(rnd() * 2);
        for (let k = 0; k < n; k++) {
          const im = pickImage(ratio, `${id}_${k}`);
          outputs.push({ id: `${id}_o${k}`, kind: 'image', url: im.file, thumbUrl: im.file, width: im.width, height: im.height });
        }
      }
    }
    const duration = isVideo ? pick([5, 8, 10]) : undefined;
    const cost = isAudio ? 3 : isVideo ? (duration ?? 5) * 6 : 2 * Math.max(1, outputs.length);
    return {
      id, userId, model, prompt,
      params: { aspectRatio: ratio, resolution: isVideo ? pick(['720p', '1080p']) : pick(['1K', '2K']), duration, sound: isVideo ? rnd() > 0.5 : undefined, ...(opts.params ?? {}) },
      cost, status, progress: status === 'succeeded' ? 100 : status === 'failed' ? 60 : 0, provider: 'mock', externalId: `mock_${id}`,
      outputs, error: status === 'failed' ? 'Provider timeout (demo failure)' : undefined, refunded: status === 'failed',
      favorite: rnd() > 0.8, published: opts.published ?? false, createdAt: created, startedAt: created, finishedAt: created, demo: true,
      ...opts,
      tool, // opts.tool may be undefined — keep the derived tool
      ...(opts.outputs ? {} : { outputs }),
    } as Generation;
  };

  // Pro demo user: 60 varied generations
  let bal = 1200;
  for (let i = 0; i < 60; i++) {
    const status = i % 17 === 5 ? 'failed' : i % 23 === 7 ? 'canceled' : 'succeeded';
    const tool = i % 11 === 3 ? 'audio.tts' : i % 13 === 4 ? 'mstudio.ad' : undefined;
    const gen = mkGen(DEMO_USERS.pro, i, { status, tool, published: i % 6 === 0 });
    db.generations.set(gen.id, gen);
    const entry: LedgerEntry = { id: `led_${gen.id}`, userId: DEMO_USERS.pro, kind: 'spend', amount: -gen.cost, balanceAfter: (bal -= gen.cost), status: status === 'succeeded' ? 'settled' : 'reversed', description: `Generation · ${gen.model}`, ref: gen.id, createdAt: gen.createdAt };
    db.ledger.push(entry);
    if (status !== 'succeeded') {
      db.ledger.push({ id: `led_${gen.id}_rf`, userId: DEMO_USERS.pro, kind: 'refund', amount: gen.cost, balanceAfter: (bal += gen.cost), status: 'settled', description: `Refunded · ${status === 'failed' ? 'generation failed' : 'canceled'}`, ref: gen.id, createdAt: gen.createdAt });
    }
  }
  // purchases / bonus for the pro user
  db.ledger.push({ id: 'led_pro_topup', userId: DEMO_USERS.pro, kind: 'purchase', amount: 500, balanceAfter: 729, status: 'settled', description: 'Top-up · 500 credits', ref: 'inv_pro_2', createdAt: ago(60 * 24 * 6) });
  db.ledger.push({ id: 'led_pro_ref', userId: DEMO_USERS.pro, kind: 'referral', amount: 50, balanceAfter: 779, status: 'settled', description: 'Referral bonus · reem.creates joined', createdAt: ago(60 * 24 * 4) });
  db.ledger.push({ id: 'led_pro_bonus', userId: DEMO_USERS.pro, kind: 'bonus', amount: 25, balanceAfter: 804, status: 'settled', description: 'Welcome gift', createdAt: ago(60 * 24 * 40) });

  // Free + admin a few generations
  for (let i = 0; i < 6; i++) { const gen = mkGen(DEMO_USERS.free, i, { tool: 'image.create' }); db.generations.set(gen.id, gen); }
  for (let i = 0; i < 8; i++) { const gen = mkGen(DEMO_USERS.admin, i); db.generations.set(gen.id, gen); }
  db.ledger.push({ id: 'led_free_daily', userId: DEMO_USERS.free, kind: 'daily_grant', amount: 10, balanceAfter: 24, status: 'settled', description: 'Daily free credits', createdAt: ago(60 * 3) });
  db.ledger.push({ id: 'led_admin_adj', userId: DEMO_USERS.admin, kind: 'admin_adjust', amount: 500, balanceAfter: 3800, status: 'settled', description: 'Admin adjustment · testing budget', createdAt: ago(60 * 24 * 2) });

  // Community published work for Explore (≈ 90 items)
  COMMUNITY.forEach((_, ci) => {
    for (let k = 0; k < 5; k++) {
      const gen = mkGen(`u_c${ci}`, k, { published: true, createdAt: ago(ci * 90 + k * 400 + rnd() * 200) });
      db.generations.set(gen.id, gen);
      if (rnd() > 0.6) db.likes.add(`${DEMO_USERS.pro}:${gen.id}`);
    }
    if (ci % 2 === 0) db.follows.add(`${DEMO_USERS.pro}:u_c${ci}`);
  });

  // ------------------------------------------------------------------ assets (pro user): generation outputs + 20 uploads
  const folderIds = ['fld_campaign', 'fld_refs', 'fld_reels'];
  ['Summer campaign', 'References', 'Reels'].forEach((name, i) =>
    db.folders.set(folderIds[i], { id: folderIds[i], userId: DEMO_USERS.pro, name, createdAt: ago(60 * 24 * (10 + i)) }));
  for (const gen of db.generations.values()) {
    if (gen.userId !== DEMO_USERS.pro || gen.status !== 'succeeded') continue;
    for (const o of gen.outputs) {
      const a: Asset = {
        id: `ast_${o.id}`, userId: gen.userId, kind: o.kind, source: 'generation', generationId: gen.id, name: gen.prompt.slice(0, 40),
        url: o.url, thumbUrl: o.thumbUrl, width: o.width, height: o.height, durationSec: o.durationSec,
        sizeBytes: o.kind === 'video' ? 2_400_000 : o.kind === 'audio' ? 300_000 : 450_000, favorite: gen.favorite,
        folderId: rnd() > 0.75 ? pick(folderIds) : undefined, createdAt: gen.createdAt, demo: true,
      };
      db.assets.set(a.id, a);
    }
  }
  for (let i = 0; i < 20; i++) {
    const isVid = i % 5 === 0;
    const media = isVid ? pickVideo('9:16', `up${i}`) : pickImage(pick(RATIOS_IMG), `up${i}`);
    const a: Asset = {
      id: `ast_up_${i}`, userId: DEMO_USERS.pro, kind: isVid ? 'video' : 'image', source: 'upload',
      name: isVid ? `clip_${i + 1}.mp4` : `reference_${i + 1}.jpg`, url: media.file, thumbUrl: 'poster' in media ? media.poster : media.file,
      width: media.width, height: media.height, durationSec: isVid ? 4 : undefined, sizeBytes: isVid ? 3_100_000 : 820_000,
      favorite: i % 7 === 0, folderId: i < 6 ? 'fld_refs' : undefined, trashedAt: i === 19 ? ago(60 * 24 * 3) : undefined,
      createdAt: ago(60 * 24 * (i + 1)), demo: true,
    };
    db.assets.set(a.id, a);
  }

  // ------------------------------------------------------------------ projects
  const projects = [
    { id: 'prj_1', name: 'Ramadan coffee campaign', kind: 'marketing' as const, cover: pickImage('16:9', 'p1').file },
    { id: 'prj_2', name: 'Desert short film', kind: 'film' as const, cover: pickImage('21:9', 'p2').file },
    { id: 'prj_3', name: 'Brand moodboard', kind: 'general' as const, cover: pickImage('1:1', 'p3').file },
  ];
  projects.forEach((p, i) => {
    db.projects.set(p.id, { id: p.id, userId: DEMO_USERS.pro, name: p.name, kind: p.kind, coverUrl: p.cover, description: 'Demo project', updatedAt: ago(60 * (i * 30 + 5)), createdAt: ago(60 * 24 * (i + 3)), demo: true });
    db.projectMembers.push({ projectId: p.id, userId: DEMO_USERS.pro, email: 'pro.demo@vinomai.com', role: 'owner', status: 'active' });
  });
  db.projectMembers.push({ projectId: 'prj_1', email: 'designer@example.com', role: 'editor', status: 'invited' });
  db.projectMembers.push({ projectId: 'prj_1', userId: 'u_c2', email: 'mira.studio@example.com', role: 'viewer', status: 'active' });

  // ------------------------------------------------------------------ characters
  [
    { id: 'chr_1', name: 'Nora', handle: 'nora', description: 'Brand ambassador — warm smile, curly hair, 20s.' },
    { id: 'chr_2', name: 'Captain Rami', handle: 'rami', description: 'Desert explorer hero for the short film.' },
  ].forEach((c, i) => {
    db.characters.set(c.id, { ...c, userId: DEMO_USERS.pro, status: 'ready', trainingProgress: 100, coverUrl: pickImage('4:5', c.id).file, imageCount: 12 + i * 4, consentAt: ago(60 * 24 * 9), createdAt: ago(60 * 24 * 9), demo: true });
    for (let k = 0; k < 6; k++) db.characterImages.push({ id: `${c.id}_img${k}`, characterId: c.id, url: pickImage('1:1', `${c.id}${k}`).file });
  });

  // ------------------------------------------------------------------ notifications
  const notes: [NotificationKind, string, string, string?][] = [
    ['generation_done', 'Your video is ready', 'Ember Motion 2 · 8s · 16:9', '/app/history'],
    ['low_credits', 'Credits running low', 'You have 229 credits left. Top up to keep creating.', '/app/settings/credits'],
    ['invoice', 'Invoice paid', 'Pro plan — $29.00', '/app/settings/billing'],
    ['comment_reply', 'Noura replied to your post', '“The lighting on this is unreal 🔥”', '/explore'],
    ['product_update', 'New: Motion Control', 'Transfer moves from any clip to your character.', '/changelog'],
    ['generation_failed', 'Generation failed — refunded', '✦ 30 returned to your balance.', '/app/history'],
    ['follow', 'Khalid VFX followed you', 'Say hi and check their work.', '/u/khalid.vfx'],
  ];
  for (const uid of [DEMO_USERS.pro, DEMO_USERS.free, DEMO_USERS.admin]) {
    notes.forEach(([kind, title, body, href], i) => {
      db.notifications.push({ id: `ntf_${uid}_${i}`, userId: uid, kind, title, body, href, read: i > 2, createdAt: ago(i * 180 + 10) } satisfies Notification);
    });
  }

  // ------------------------------------------------------------------ billing
  for (const uid of [DEMO_USERS.pro, DEMO_USERS.admin]) {
    for (let m = 0; m < 6; m++) {
      db.invoices.push({ id: `inv_${uid}_${m}`, userId: uid, number: `VN-2026-${(1200 + m).toString()}`, amountUsd: uid === DEMO_USERS.pro ? 29 : 79, description: uid === DEMO_USERS.pro ? 'Pro plan · monthly' : 'Ultimate plan · monthly', status: 'paid', createdAt: ago(60 * 24 * 30 * m + 60) });
    }
    db.paymentMethods.push({ id: `pm_${uid}_1`, userId: uid, brand: 'visa', last4: '4242', expMonth: 8, expYear: 2028, isDefault: true });
    db.paymentMethods.push({ id: `pm_${uid}_2`, userId: uid, brand: 'mada', last4: '1881', expMonth: 3, expYear: 2027, isDefault: false });
  }
  db.invoices.push({ id: 'inv_pro_2', userId: DEMO_USERS.pro, number: 'VN-2026-1299', amountUsd: 22, description: 'Top-up · 500 credits', status: 'paid', createdAt: ago(60 * 24 * 6) });
  db.invoices.push({ id: 'inv_c3_1', userId: 'u_c3', number: 'VN-2026-1301', amountUsd: 29, description: 'Pro plan · monthly', status: 'disputed', createdAt: ago(60 * 24 * 2) });
  db.invoices.push({ id: 'inv_c5_1', userId: 'u_c5', number: 'VN-2026-1302', amountUsd: 9, description: 'Basic plan · monthly', status: 'refunded', createdAt: ago(60 * 24 * 8) });

  // ------------------------------------------------------------------ misc
  db.apiKeys.set('key_1', { id: 'key_1', userId: DEMO_USERS.pro, name: 'Zapier automation', prefix: 'vnm_live_7f3a', createdAt: ago(60 * 24 * 20), lastUsedAt: ago(90), monthlyLimit: 2000, usedThisMonth: 412 });
  db.referrals.push(
    { id: 'ref_1', referrerId: DEMO_USERS.pro, email: 'reem.creates@example.com', status: 'paid', creditsEarned: 50, createdAt: ago(60 * 24 * 4) },
    { id: 'ref_2', referrerId: DEMO_USERS.pro, email: 'friend@example.com', status: 'joined', creditsEarned: 0, createdAt: ago(60 * 24 * 2) },
    { id: 'ref_3', referrerId: DEMO_USERS.pro, email: 'colleague@example.com', status: 'invited', creditsEarned: 0, createdAt: ago(60 * 10) },
  );
  db.coupons.set('cpn_1', { id: 'cpn_1', code: 'YEARLY50', percentOff: 50, appliesTo: 'all', expiresAt: new Date(now + 7 * 864e5).toISOString(), redemptions: 312, active: true, banner: true });
  db.coupons.set('cpn_2', { id: 'cpn_2', code: 'WELCOME20', percentOff: 20, appliesTo: ['basic', 'pro'], redemptions: 1840, active: true });
  db.coupons.set('cpn_3', { id: 'cpn_3', code: 'RAMADAN30', percentOff: 30, appliesTo: 'all', expiresAt: ago(60 * 24 * 200), redemptions: 920, active: false });
  for (const uid of [DEMO_USERS.free, DEMO_USERS.pro, DEMO_USERS.admin]) {
    db.sessions.push(
      { id: `ses_${uid}_1`, userId: uid, device: 'iPhone 16 · Safari', location: 'Riyadh, SA', ip: '188.48.x.x', current: true, lastActiveAt: ago(1) },
      { id: `ses_${uid}_2`, userId: uid, device: 'MacBook Pro · Chrome', location: 'Riyadh, SA', ip: '188.48.x.x', current: false, lastActiveAt: ago(60 * 20) },
      { id: `ses_${uid}_3`, userId: uid, device: 'Windows · Edge', location: 'Dubai, AE', ip: '94.200.x.x', current: false, lastActiveAt: ago(60 * 24 * 5) },
    );
  }
  db.tickets.set('tkt_1', { id: 'tkt_1', userId: DEMO_USERS.pro, subject: 'Video stuck at 90%', status: 'open', priority: 'high', createdAt: ago(120), messages: [{ from: 'user', author: 'Layla Haddad', body: 'My 8s video has been at 90% for a while.', at: ago(120) }] });
  db.tickets.set('tkt_2', { id: 'tkt_2', userId: 'u_c4', subject: 'Invoice with VAT number', status: 'pending', priority: 'normal', createdAt: ago(60 * 26), messages: [{ from: 'user', author: 'Lina Motion', body: 'Can you add my VAT number to last invoice?', at: ago(60 * 26) }, { from: 'staff', author: 'Omar', body: 'Sure — please add it in Billing and we will reissue.', at: ago(60 * 20) }] });
  db.tickets.set('tkt_3', { id: 'tkt_3', userId: 'u_c8', subject: 'How to clone my voice?', status: 'closed', priority: 'low', createdAt: ago(60 * 24 * 3), messages: [{ from: 'user', author: 'Reem Creates', body: 'Where is voice clone?', at: ago(60 * 24 * 3) }] });
  [
    ['canvas_v2', 'New node editor for Canvas', true, 25],
    ['agent_director', 'AI Director agent', true, 100],
    ['arabic_voices', 'Gulf Arabic voices', true, 100],
    ['film_timeline_export', 'Film timeline export', false, 0],
    ['new_pricing_page', 'Pricing page experiment B', true, 50],
  ].forEach(([key, description, enabled, rolloutPercent]) =>
    db.flags.set(key as string, { key: key as string, description: description as string, enabled: enabled as boolean, rolloutPercent: rolloutPercent as number, updatedAt: ago(60 * 24) }));
  db.audit.push(
    { id: 'aud_1', adminId: DEMO_USERS.admin, action: 'credits.adjust', target: 'u_admin', details: '+500 · testing budget', createdAt: ago(60 * 24 * 2) },
    { id: 'aud_2', adminId: DEMO_USERS.admin, action: 'model.update', target: 'atlas-4k', details: 'perUnit 12 → 14', createdAt: ago(60 * 24 * 3) },
    { id: 'aud_3', adminId: DEMO_USERS.admin, action: 'coupon.create', target: 'YEARLY50', createdAt: ago(60 * 24 * 4) },
  );
  const communityGens = [...db.generations.values()].filter((x) => x.published && x.userId.startsWith('u_c'));
  communityGens.slice(0, 6).forEach((gen, i) => {
    db.reports.set(`rpt_${i}`, { id: `rpt_${i}`, generationId: gen.id, reporterId: i % 2 ? DEMO_USERS.pro : undefined, reason: (['nsfw', 'copyright', 'spam', 'auto_flag', 'violence', 'other'] as const)[i], note: i === 3 ? 'Prompt matched watch-list term' : undefined, status: 'pending', createdAt: ago(i * 60 + 30) });
  });
  communityGens.slice(0, 12).forEach((gen, i) => {
    db.comments.push({ id: `cmt_${i}`, generationId: gen.id, userId: `u_c${(i + 3) % COMMUNITY.length}`, body: ['Love the color grade!', 'What preset is this?', 'مذهل 🔥', 'The motion is so smooth', 'Prompt please 🙏', 'رائع جداً'][i % 6], createdAt: ago(i * 30 + 5) });
  });

  // wallets reflect seeded balances; recompute pro ledger "balanceAfter" chain to end at 229
  const proLedger = db.ledger.filter((l) => l.userId === DEMO_USERS.pro).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let run = 229 - proLedger.reduce((s, l) => s + l.amount, 0);
  for (const l of proLedger) { run += l.amount; l.balanceAfter = run; }

  return db;
}
