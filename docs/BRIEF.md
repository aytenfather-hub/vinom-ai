# VINOM AI — Phase 1 product brief (what every page must contain)

Owner's request (summarised from the Arabic brief). VINOM is a public AI image / video / audio generation platform with the same
scope and functions as the category leader (Higgsfield), but with VINOM's own identity. Take from the leader: page structure, tool types,
flows, panel layout (settings left, results right), credit logic, settings. **Never copy** their logo, lime colour, images/videos,
marketing copy, or product names (Soul, DOP, Supercomputer, Higgsfield Canvas, Cinema Studio, Nano Banana, etc.). Write our own names and copy.
If a feature is unclear, build the best logical version and mention it in your report.

Phase 1 = fully clickable demo with mock data + mock generator. No real APIs/auth/payments. Every button must do something.

## A) Public / marketing
- `/` Home: hero with logo intro + quick prompt box (Image / Video tabs → goes to the studio with the prompt), models strip,
  top tools, community gallery (masonry, videos autoplay on hover / in view on mobile), how it works (3 steps), short pricing,
  testimonials labelled "Example" (مثال), FAQ, full footer. Infinite marquee. Hero: ember particle field reacting to the mouse
  (lazy, light; off on weak mobile / reduced motion), cursor ember glow (desktop), 3D tilt on tool/model cards, GSAP ScrollTrigger + SplitText.
- `/pricing`: monthly/yearly toggle, plan cards (Free, Basic, Pro, Ultimate, Business — from `config/plans.ts`), full comparison table,
  top-up packs, billing FAQ.
- `/models` + `/models/[slug]`: "Try now" opens the right studio with the model preselected (`/app/image?model=...`).
- `/tools` + `/tools/video|image|audio|edit`: tool cards with cost "from ✦ 20".
- `/explore` masonry with filters (kind, model, sort) + `/explore/[id]` detail with **Recreate** (opens studio with prompt + settings), like, share.
- `/presets` (354 presets, categories, search) — previews generated locally (GenArt/sample media), never the leader's images.
- `/blog`, `/blog/[slug]`, `/changelog`.
- `/creators` (creator program), `/referral`, `/enterprise` (contact form), `/developers` (intro + mock API docs).
- `/about`, `/contact`, `/help` + articles, `/terms`, `/privacy`, `/acceptable-use`, `/refunds`, designed 404 and 500.
- `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email` (email + Google + Apple mock buttons).
  Onboarding after signup: choose interests + welcome credit gift.

## B) App (signed in) — header: logo | Explore | Image | Video | Audio | Edit | Marketing Studio | Film Studio | Characters | Canvas | Apps | More ▾ — ⌘K search — Upgrade (with discount badge) — Assets — credits — bell — avatar (already built)
- `/app` explore feed for signed-in users (featured tools, trending community, continue where you left off).
- `/app/image`: model picker modal (cards with image, cost, tags New/Fast/4K), prompt + Enhance, up to 4 references (drag/drop/paste),
  styles, aspect ratios, 1K/2K/4K, 1–4 results, seed, negative prompt, Generate with cost. Right: tabs History / How it works / Community,
  List/Grid, zoom slider; per result: zoom, favourite, copy prompt, download, Rerun, Upscale, Edit, Animate, share to community, delete, details.
- `/app/video` tabs **Create / Edit / Motion Control**. Create: preset card + "Change" opens preset gallery with model tabs, start/end frames,
  Multi-shot, @ mentions, Enhance, Sound, Elements, model, 3–15 s, Auto/16:9/9:16/1:1, 480p/720p/1080p/4K, bitrate.
  Edit: upload 1–10 s clip; extend, replace object, background, lip-sync, voice, frame/FPS, resolution.
  Motion Control: character image + motion reference video. Upload-media popover (Uploads / Image generations + "Check eligibility").
  Results with video actions: play, favourite, copy, download, Rerun, Change voice, Extend, Upscale, delete, meta caption
  ("Ember Motion 2 · 8s · 16:9 · 1080p"). Empty state: "How it works" 3 steps.
- `/app/audio`: TTS (incl. Arabic voices), voice clone (explicit consent checkbox required), music, SFX, dubbing.
- `/app/edit`: upscale image, upscale video to 4K, remove background, inpaint (brush), outpaint, relight, stabilise, colour grade,
  reframe to 9:16, compress — each with a before/after slider.
- `/app/marketing` (Marketing Studio): sidebar Home / All generations / My favourites / Tools (URL to Ad, Ad Reference) / Projects + New project.
  Hero + editor: Product/App toggle, product image, ad description, ad type (TV Spot, UGC, Unboxing, Hyper Motion, Commercial), Hook, Setting,
  settings, PRODUCT & AVATAR slots, Generate with strikethrough price (promo). "Generate across formats" gallery with filters All/TikTok/UGC/Commercial
  + Try. URL-to-Ad flow (paste URL → mock scrape → product card → generate). Project workspace: director chat left, preview centre with player,
  Details right for text elements, Export, Render queue.
- `/app/film` (Film Studio): storyboard of scenes/shots, keyframes, consistent characters, camera moves, timeline, export a single film.
- `/app/characters`: create from 5–20 images + consent, mock training progress, use via @handle, page per character.
- `/app/canvas`: node canvas text → image → video → upscale; connect nodes; run the chain (each node costs credits via the server).
- `/app/agent`: full-screen AI director chat: asks questions → shot breakdown with prompts + total cost → "Run all".
- `/app/apps`: mini-apps store (one-click effects), each app opens a simple runner.
- `/app/assets`: tabs All/Images/Videos/Audio/Uploads/Favourites/Trash, folders, search/filters, multi-select, bulk download/move/share/delete,
  30-day trash.
- `/app/projects` (+ `/app/projects/[id]`): thumbnails, invite member (mock), view/edit permissions.
- `/app/history`: filters tool/model/status/date; states queued / running % / succeeded / failed "Refunded ✦ X".
- `/u/[username]` public profile; notifications bell + `/app/notifications`; ⌘K search; Upgrade/paywall modal; Top-up modal (built).

## C) `/app/settings/*` — all sections work and save to the mock store
Profile (username availability), Account (email, password, linked Google/Apple, delete account with typed confirm), Security (TOTP setup UI,
sessions/devices, sign out all), Billing (change/cancel plan, payment methods, invoices PDF mock, billing address/VAT), Credits & Usage
(balance, ledger, usage chart by tool/model, low-credit alert), Generation defaults, Notifications, Language & Region, Appearance
(dark/light/system + reduce motion), API keys (shown once), Referrals, Privacy & Data, Team (Business).

## D) `/admin/*` — admin role only (server-checked)
Dashboard (revenue, provider cost, margin, new users, today's generations, failure rate, top models charts), Users (search, details, adjust
credits with written reason → ledger, change plan, suspend/ban, impersonate with audit log), Generations (retry, manual refund), Moderation
(queue, approve/delete/ban, banned words), Models & Pricing (enable/disable, provider, provider $/unit, our credit price, auto margin, tags, order),
Presets, Plans & Coupons (limited offers e.g. "50% OFF" header badge), Payments (refunds, disputes), Content (blog, changelog, Explore banners,
in-app announcements), Feature flags (% rollout), Support tickets, Audit log.

## Credits rules (security-critical)
cost = basePerUnit(model, mode) × units × multipliers — computed on the server from `config/pricing.ts`. Generate button shows the cost before
clicking ("Generate ✦ 30") and updates live; insufficient → "Get credits" opens top-up. Reserve on submit → capture on success → automatic
refund on failure ("Refunded" in the ledger). Browser never sends a cost.

## Demo data
3 demo users: Free (Sara), Pro (Layla, @layla.creates, ✦ 229), Admin (Omar). Dev-only "switch demo user" pill bottom corner (built).
60 generations of varied states, assets, 3 projects, 2 characters (@nora, @rami), notifications, invoices. Small "Demo" tag on demo content.
