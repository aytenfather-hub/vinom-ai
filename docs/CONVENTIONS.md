# VINOM AI — Engineering conventions (Phase 1)

Read this before writing any page. It is the contract every part of the app follows.

## Stack
Next.js 16 App Router (Turbopack, `proxy.ts` instead of middleware — read `node_modules/next/dist/docs/` when unsure),
React 19, TypeScript, Tailwind v4, next-intl 4, Radix (`import { Dialog } from 'radix-ui'`), lucide-react, `motion/react`,
Zustand, TanStack Query, zod 4, sonner (toasts), vaul (bottom sheets), cmdk, recharts, @xyflow/react, gsap + lenis (marketing only).

## Brand (non-negotiable)
- Colors come ONLY from `brand/tokens.json` → `styles/tokens.css` → Tailwind classes: `bg-ink`, `bg-surface-1/2/3`, `border-line`,
  `text-text`, `text-text-muted`, `bg-ember`, `text-ember-ink`, `bg-ember-soft`, `text-on-ember`, `text-ultra`, `bg-ultra-soft`,
  `text-bone`, `text-success|warning|danger`, `bg-scrim`. **Never** write hex/rgb/hsl, never use Tailwind default palette
  (it is disabled), no blue→purple gradients, no lime, no neon glow. `color-mix()` of token vars is OK for transparency.
- Ember (`#FF4A1C`) is for ACTION only: Generate button, active tab underline, logo, credit cost. Text on ember is always ink (`text-on-ember`).
- Only primary buttons are pills (`<Button variant="primary">`). Secondary/ghost/outline use radius md.
- ✦ spark = credit symbol everywhere: `<Credits value={30} />` or `<Spark />` from `@/components/ui/spark`.
- Type classes: `t-display-xl`, `t-display-l`, `t-display-m` (Latin headings are uppercase Unbounded; Arabic automatically uses Alexandria),
  `t-body-l`, `t-body`, `t-label`, `t-caption`, `t-credits` (JetBrains Mono). Numbers/credits: `font-mono`.
- Radius: `rounded-sm` 8, `rounded-md` 14, `rounded-lg` 24, `rounded-full` pill. Shadows: `shadow-ember`, `shadow-pop`.
- Layout container: `container-page`. Dark is default; light theme works via the same tokens (don't special-case colors).

## i18n (no hard-coded text)
- Locales `en` (default, no prefix) and `ar` (`/ar/...`, RTL). Messages: `messages/{en,ar}/<namespace>.json`, one file per namespace
  (list in `i18n/namespaces.ts`). Every key must exist in BOTH languages with real Arabic (Modern Standard, natural, not machine-literal).
- Client: `const t = useTranslations('ns')`. Server: `const t = await getTranslations('ns')` (+ `setRequestLocale(locale)` in pages).
- Navigation: import `Link`, `useRouter`, `usePathname`, `redirect` from `@/i18n/navigation` (never from `next/link` for internal pages).
- Bilingual catalog data (models, tools, presets) uses `L10n` objects `{ en, ar }` → `l10n(obj, locale)` from `@/lib/utils`.
- RTL: use logical utilities only: `ms-/me-/ps-/pe-/start-/end-/text-start/text-end/border-s/border-e/rounded-s/e`. Never `ml-/mr-/pl-/pr-/left-/right-`
  unless intentionally physical. Directional icons (arrows/chevrons) get `rtl:-scale-x-100`. Directional motion: use `slideX(dir)` from `@/lib/motion`
  or flip the x sign when `document.dir === 'rtl'` (`useLocale() === 'ar'`).
- Brand/product names (VINOM, model names) stay Latin in Arabic UI. Numbers: Western digits everywhere (fmtNumber already does this).
- Allowed untranslated: brand names, model names, units like 4K/1080p/16:9, code samples.

## Data & API
- Everything goes through API routes under `app/api/**` with fake latency (`latency()` from `@/lib/server/http`) — pages never import `lib/server/*`
  from client components. Server components MAY import `lib/server/*` directly for initial data when convenient.
- In-memory DB: `getDb()` from `@/lib/server/db` (tables listed in the `DB` interface; seeded by `lib/server/seed.ts`).
- Route helpers (`@/lib/server/http`): `withUser(async (user, req) => ...)`, `withAdmin(...)`, `ok(data)`, `fail(status, code, message)`,
  `readJson(req, zodSchema)`, `owned(row, user)` → 404 if not owner. **Every user-owned row is checked for ownership on every read/write.**
- Admin-only routes use `withAdmin` and write an `AuditEntry` (`db.audit.unshift({...})`) for every mutation.
- Client fetch: `api<T>(url, { method, body })` from `@/lib/api/client`; hooks in `@/lib/api/hooks` (`useMe`, `useGenerations`, `useAssets`,
  `useCreateGeneration`, `useCostPreview`, `useTopUp`, `useSubscribe`, `useExplore`, ...). Add area-specific hooks in your own file
  (e.g. `lib/api/settings.ts`), not in hooks.ts.

## Credits (security-critical)
- Cost is computed ONLY on the server by `serverQuote()` / `quote()` from `config/pricing.ts`. The browser may show a preview
  (`useCostPreview`) but NEVER sends cost/credits/amount/price/total/charge. `createGeneration` rejects such keys with 400.
- To run anything that costs credits, call `POST /api/generations` with `{ tool, model?, prompt, params, inputs?, projectId? }` (via
  `useStudioGenerate` in studios). If your tool has no schema yet in `config/pricing.ts` `toolSchemas`, use an existing compatible tool
  key (e.g. `edit.image` with `{ op }`, `apps.run` with `{ app }`, `film.shot`, `mstudio.ad`, `characters.train`) — do not invent prices client-side.
- Reserve → capture on success → automatic refund on failure (ledger shows "Refunded"). Mutations of balances only via `lib/server/credits.ts`.

## Studio kit (`components/studio/*`)
`StudioLayout` (settings panel left / results right; bottom sheet on mobile), `SettingGroup`, `SettingRow`, `PromptBox` (Enhance, @mentions),
`ModelPicker`, `ModelTags`, `AspectRatioPicker`, `OptionChips` (locked options), `ReferenceUploader`, `FrameSlot`, `MediaPickerPopover`,
`GenerateButton` (via `useStudioGenerate(...).buttonProps`), `ResultsPanel` (History / How it works / Community, grid/list, zoom),
`ResultActions`, `Lightbox`, `HowItWorks`, `PendingTile`, `FailedTile`. Reuse these; don't rebuild them.

## UI kit (`components/ui/*`)
Button, Input/Textarea/Label/Field, Badge/DemoTag, Card/CardTitle/CardDescription/Group/Separator/Kbd/Skeleton, Dialog*/ConfirmDialog
(typeToConfirm), Menu*/Popover*/Tooltip, Switch/Slider/Checkbox/RadioGroup/RadioItem/Select/Segmented/Progress, Tabs/PillTabs, BottomSheet/SideSheet,
NumberRoll, EmptyState, LottieIcon, Avatar, Icon (+ brand SVG icons GoogleIcon, AppleIcon, XIcon, InstagramIcon, YoutubeIcon, TiktokIcon).
Media: `MediaTile` (image/video/audio with hover/in-view play, reveal), `GenArt` (deterministic art from a seed). Samples: `pickImage/pickVideo/pickAudio`
from `@/lib/samples`. Global modals: `useUi().openModal('topup' | 'upgrade' | 'search' | 'concurrency' | 'boost')`.

## Motion
Tokens in `@/lib/motion` (durations 120/160/240/400ms, ease `cubic-bezier(.2,.8,.2,1)`, `spring`). Animate transform/opacity only.
Respect reduced motion (MotionConfig handles `motion/react`; for GSAP/CSS check `useReducedMotion()` or `[data-reduce-motion]`).
One signature motion at a time per view. GSAP/Lenis/WebGL only on marketing pages and loaded lazily.

## Quality bar for every page
- Works at 390px wide without horizontal overflow, and at 1440px. Touch targets ≥ 40px.
- No dead buttons: every control does something (mock is fine — toast + state change in the mock store).
- No console errors/warnings. No `any` unless unavoidable. `npx tsc --noEmit` must pass.
- Accessible: labels on icon buttons (`aria-label` from translations), focus-visible states, semantic headings.
- Mark demo/sample data with `<DemoTag />` where shown as content (community posts, testimonials, etc.).
- Add `data-testid` on key interactive elements (generate buttons, tabs, form submits) for Playwright.

## Ownership while building in parallel
Each workstream owns its route folders, its `components/<area>/` folder, its `app/api/<area>/` routes, its `lib/server/<area>.ts`,
and its message namespaces. **Do not rewrite shared files** (`components/ui/*`, `components/studio/*`, `components/layout/*`, `lib/types.ts`,
`lib/server/db.ts`, `lib/server/seed.ts`, `lib/api/hooks.ts`, `config/*`, `app/globals.css`, `messages/*/common.json|nav.json|credits.json`).
If you truly need a change there, make the smallest additive `Edit` (never overwrite the file) and list it in your final report.
Do not run `next build`, do not start another dev server (use the one on http://localhost:3000), do not commit — the lead commits.
