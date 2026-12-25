# Kling, Runway, LTX Studio and long/multi-shot video on fal: research notes

Researched 2026-12-25 (UTC). Read-only. Nothing was signed up for, bought or posted.

## How this was researched (read this first)

- **fal.ai: confirmed (official).** I read it directly: the model catalogue API (`https://fal.ai/api/models?keywords=…`), the per-endpoint OpenAPI schemas (`https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=…`) and the per-model `llms.txt` pages. Every fal parameter, enum and price below is copied from those, not from memory. Pages were fetched on 2026-12-25. fal changes prices often, and several Wan endpoints carry a "50% off until 2027-01-14" promo.
- **Kling, Runway and LTX: blocked here.** The sites `klingai.com`, `kling.ai`, `runwayml.com`, `ltx.studio`, `ltx.io` and `help.runwayml.com` are **not reachable from this session**: the network policy refuses them. I did **not** read those pages myself. What follows for those three comes from web-search result summaries. Each fact is labelled:
  - **[official, via search]**: the search engine attributes it to the vendor's own page (URL given). I did not open the page.
  - **[third-party]**: review, aggregator or press-release sites.
  - **[unknown / not published]**: nothing reliable found.
  - Before you rely on any Kling, Runway or LTX number, allow those hosts in the session network settings and re-check them.
- **Derived numbers** (marked "≈ derived") are my own arithmetic from fal's published token formula, assuming 16:9 at 1280×720 / 1920×1080 / 3840×2160. fal's real output sizes can differ a little.

---

## A. Kling (Kuaishou), consumer app (kling.ai) and API

| Topic | Finding | Status / source |
|---|---|---|
| Current versions | Kling 3.0 (and 3.0 Turbo, Omni "O1/O3"), **Kling 4.0** (launched Sep/Oct 2026; sources disagree on the date), **Kling 4.5 Preview** (launched 2026-12-14 for subscribers; full 4.5 not dated) | official blog via search: https://kling.ai/blog/kling45preview-is-now-live-subscribers-get-early-access ; date conflict per third-party (https://unifically.com/models/kling-4.0, https://aiidelist.com/blog/kling-4) |
| Max clip length | 3.0: up to **15 s**. 4.0: **3–30 s**. 4.0 Flash: 3–20 s at 720p. 4.5 Preview: **3–45 s** in one pass, in 1 s steps | 3.0: official https://kling.ai/feature/kling-video-3 ; 4.0/4.5: official blog plus fal schemas (section D) |
| Multi-shot (app) | 4.0: "multi-shot is on by default, the model splits shots and paces them from the content". Audio-visual sync and **"Smart Storyboard"** are always on, with no toggles. 3.0: user-defined multi-shot. Replicate says **up to 6 shots, min 1 s each**, total ≤ 15 s. Third parties say 4.0 multi-shot = 2–6 scenes inside the 3–30 s budget | 4.0 guide [official, via search]: https://kling.ai/quickstart/kling-4-model-user-guide ; 6 shots: https://replicate.com/kwaivgi/kling-v3-video ; 2–6: third-party |
| Multi-shot (API, confirmed on fal) | 3.0/O3: `multi_prompt` array of `{prompt ≤512 chars, duration 1–15}`, **total ≤ 15 s**, `shot_type` = `customize` \| `intelligent` (the model picks the shots from one prompt). Cannot be combined with `end_image_url`. 4.0: `multi_prompt` of `{prompt ≤512 chars, duration 1–30}`, total = sum, up to 30 s. Can be combined with start/end/middle frames | official fal schema (section D) |
| Start + end frame | Yes (3.0, 4.0, 4.5). **4.0 adds "Multiple Keyframes": up to 10 images** (first + up to 8 middle + last). fal: `middle_image_urls` max 8. Keyframes mode and Omni Reference cannot be mixed in one task (third-party, citing Kling's guide) | official blog via search: https://kling.ai/blog/kling-4-vs-3 ; fal schema ; mixing rule third-party: https://www.dreamdrive.ai/learn/kling/kling-4-guide/ |
| Elements / reference consistency | "Elements" = saved character or object: a frontal image plus 1–3 extra angle images, **or** a 3–8 s video, and an optional bound **voice_id**. 3.0/O3 (fal): elements plus `image_urls` (style refs), at most 4 in total when a video is used, and only 1 video element. **4.0 (fal): up to 7 elements** (≤3 with voice, ≤3 video elements), up to 10 reference images, up to 5 reference videos (≤30 s combined), up to 3 voices, referenced in the prompt as `@Element1`, `@Image1`, `@Video1`, `@Voice1`. App "Omni Reference" reportedly combines up to 15 assets | fal schemas (official) ; the 15-asset figure is third-party: https://www.dreamdrive.ai/learn/kling/kling-4-guide/ |
| Camera control | App guide: 6 basic moves (**horizontal, vertical, zoom, pan, tilt, roll**) plus 4 "Master Shots" (move left + zoom in, move right + zoom in, move forward + zoom up, move down + zoom out). Intensity range reported as −10…10. In 3.x/4.x, camera direction is mostly given in the prompt or per shot. fal's Kling 3/4 endpoints have **no camera-control parameter**. 3.0 has a separate "Motion Control" (copies motion from a reference video; fal `…/v3/pro/motion-control`) | official guide via search: https://kling.ai/quickstart/ai-camera-control-guide ; −10…10: third-party |
| Audio / lip sync | 3.0: native audio, multi-character dialogue with per-voice lip sync. Five dialogue languages (EN, ZH, JA, KO, ES) per third parties. **Note: fal's Kling 3.0 schema says "Supports Chinese and English voice output. Other languages are automatically translated to English."** 4.0: native **stereo** audio, stronger lip sync. 4.5 Preview: **+18 dialogue languages, Arabic included** (26 in total per one wiki: the earlier set was ZH, EN, JA, KO, ES, DE, PT, HI) | 3.0 page official via search ; fal schema (official) ; 4.0: https://kling.ai/blog/kling-4-vs-3 ; 4.5 languages: official press release via search https://www.zawya.com/en/press-release/asia-press-releases/kling-ai-launches-kling-4.5-preview-bringing-45-second-video-generation-and-cost-effective-draft-mode-to-creators-2942062 ; the full list is unconfirmed |
| Standalone Lip Sync tool | API (fal): input video 2–10 s, audio 2–60 s. Web app reportedly up to 60 s (older guides: 10 s). fal price $0.014 per input-video second, billed in 5 s blocks | fal: https://fal.ai/docs/model-api-reference/video-generation-api/kling-video-lipsync ; app limit third-party: https://www.atlascloud.ai/blog/tips/kling-ai-lip-sync |
| Draft mode | 4.5 Preview: **480p Draft Mode** to test cheaply, then convert the draft to 1080p (fal: `draft_id`, valid **14 days**) | official blog via search ; fal schema |
| Resolution | 4.0: 720p / 1080p / **native 4K**, optional **10-bit HDR** at 1080p and 4K (fal). 4.5 Preview: 480p draft or 1080p | fal (official) |
| Aspect ratios | 4.0: 16:9, 9:16, 1:1, 4:3, 3:4, 21:9 (+ `auto` for reference mode). 3.0 on fal: 16:9, 9:16, 1:1 | fal (official) |
| Prompt length | 4.0 app: up to ~8,000 tokens. fal 4.0: 26,000 chars. 4.5: 52,000 English chars | official blog via search ; fal |
| App pricing (credits) | **Not reliably published in what I could reach.** Third-party figures conflict: Standard ≈ $6.99–10/mo for 660 credits, Pro ≈ $25.99–37/mo for 3,000 credits, Premier ≈ $92+/mo for 8,000 credits. 4K reportedly about 30 credits per second. No official credit cost for a 5 s Kling 4.0 clip was found | third-party: https://www.eesel.ai/en/blog/kling-ai-pricing , https://magichour.ai/blog/kling-ai-pricing ; Kling's own credit guide exists: https://home.kling.ai/blog/kling-video-3-0-credit-cost-guide (not read) |
| Storyboard UI | "Smart Storyboard" (4.0, automatic). 3.0 is described as "AI Director platform, multi-shot storyboarding" (press release). No details on a manual storyboard canvas found | official guide via search ; press release: https://www.financialcontent.com/article/abnewswire-2026-9-12-kling-ai-launches-kling-30-kuaishous-ai-director-platform-delivers-native-4k-60fps-video-with-multi-shot-storyboarding-motion-control-and-5-language-lip-sync |

---

## B. Runway (runwayml.com / runway.com)

| Topic | Finding | Status / source |
|---|---|---|
| Current flagship | **Gen-4.5** (released ~Dec 2025). Image-to-Video was added Jan 2026, native audio reportedly from Dec 2025. **No Gen-5 announced** as of the sources (Aug–Dec 2026). 2026 releases around it: **Aleph 2.0** (edit), Ruby (SDR→HDR), frame-rate conversion, a DaVinci Resolve plugin, GWM Worlds 2 (world model, Sep 2026) | official research page via search: https://runwayml.com/research/introducing-runway-gen-4.5 ; X post: https://x.com/runwayml/status/2014090404769976744 ; rest third-party: https://thursdai.news/companies/runway |
| Gen-4.5 specs (app) | **2–10 s** per generation, **720p**, 24 or 25 fps, aspect **16:9, 9:16, 1:1, 4:3, 3:4, 21:9** (one guide: text-to-video is 16:9 only), **12 credits per second**, Standard plan and up, web only | official help article via search: https://help.runwayml.com/hc/en-us/articles/46974685288467-Creating-with-Gen-4-5 |
| Keyframes / start–end frame | Runway said Keyframes and Video-to-Video modes would come to Gen-4.5. Whether Gen-4.5 keyframes are live now is **unconfirmed** (one guide says first/last frame lives in an "Animate Frames" app) | official announcement via search ; the rest third-party |
| References (consistency) | **Gen-4 References**: up to **3 reference images** per generation, each given an `@tag` used in the prompt (tag 3–15/16 chars, alphanumeric). Keeps characters, objects and locations consistent across scenes. Runway markets Gen-4.5 as "characters that stay consistent". Reference rules specific to Gen-4.5 were not found | official academy via search: https://academy.runwayml.com/gen4/gen4-references ; tag rules: https://replicate.com/runwayml/gen4-image |
| Camera control | Runway glossary and resources describe direction plus intensity on axes: **pan, tilt, zoom, roll** (older Gen-3 Turbo UI also had horizontal/vertical/static, **unconfirmed** here). Gen-4.5 is marketed as following sequenced camera direction written in the prompt | official resources via search: https://runway.com/resources/ai-camera-control ; https://runway.com/resources/ai-camera-prompts |
| Act-Two (performance capture) | Driving performance video of one person, **3–30 s**, plus a character as an image or a video. **5 credits per second**, minimum 3 s (15 credits). One character per generation. Face visible, waist-up at most | official help via search: https://help.runwayml.com/hc/en-us/articles/42311337895827-Performance-Capture-with-Act-Two ; framing third-party |
| Aleph 2.0 (video editing) | Instruction-based editing of existing footage (swap objects, relight, change background, apply one edit across all shots of a multi-shot sequence, cuts included). Clips **2–30 s**, up to **1080p**. API **28 credits per second, 56-credit minimum** (app ≈ 140 credits per 5 s) | API pricing official via search: https://docs.dev.runwayml.com/guides/pricing/ ; the rest third-party: https://laptop251.com/ai-video-tools-for-precise-shot-level-revisions/ |
| How shots chain / story tools | **Changelog (2026-07-09): the Studio timeline editor now sits inside "Agent"**: generate, assemble, refine and export in one conversation; the Agent can do multi-shot assembly, or the user builds the timeline by hand. Third parties describe "Multi-Shot Video": **up to 5 connected shots from one prompt**, 10 s default, 16:9, 720p, no audio by default. Per-shot prompts and durations must add up to the total (dev "recipe") | changelog official via search: https://runway.com/changelog ; multi-shot third-party: https://www.itechguides.com/best-ai-video-models-for-multi-shot-scenes/ |
| Editor | Edit Studio: timeline, frame preview, prompt field, multi-shot export (third-party). No official track count found | third-party |
| API prices | **$0.01 per credit** (API credits are separate from app credits). gen4.5 = **12 cr/s ($0.12/s)**, gen4_turbo = 5 cr/s, act_two = 5 cr/s, aleph2 = 28 cr/s (min 56). gen4_image 5 cr (720p) / 8 cr (1080p), gen4_image_turbo 2 cr | official via search: https://docs.dev.runwayml.com/guides/pricing/ |
| On fal / Replicate | No Runway **video** models on fal (catalogue search "runway" = 0). Replicate lists `runwayml/gen4-image` and `gen4-image-turbo` | fal API (official) ; https://replicate.com/runwayml/gen4-image |

---

## C. LTX Studio (Lightricks; product pages now at ltx.io/studio)

| Topic | Finding | Status / source |
|---|---|---|
| Script → scenes → shots | Upload a script (long, or a short promo text). LTX splits it into **scenes and shots** and shows a **shot breakdown before generating**. The user can edit the structure: merge scenes, split a shot, add a beat | official pages via search: https://ltx.io/studio/platform/script-to-video , https://ltx.io/blog/ltx-storyboard-generator-update |
| Storyboard | The rebuilt Storyboard Generator is reportedly 5× faster. It extracts Elements automatically, lets you choose the image model (**FLUX or Nano Banana**) and set the aspect ratio before generating | official blog via search: https://ltx.io/blog/ltx-storyboard-generator-update |
| Characters / consistency ("Elements") | Recurring characters, objects and locations are **auto-extracted from the script as reusable Elements**. Each Element is a saved reference reused in every shot where it appears (a name in scene 1 and in scene 7 binds to the same Element). Users design characters ("casting") or upload references | official via search (same pages) |
| Style / era | Choose a style per project: cinematic presets, anime, or uploaded style references. **No explicit "era/decade" control found** | official via search ; era: not published |
| Shot type / camera | Set **shot type and camera angle** at generation time and change them later in the Shot Editor. Angles: overhead, eye level, low angle, bird's eye. Types: close-up, medium, wide establishing (LTX's guide also defines EWS/WS/MS/CU/ECU). Camera-movement presets per one review: dolly, pan, tilt, handheld, static. A per-shot Motion Editor overrides scene-level location, lighting and weather | official via search: https://ltx.io/studio/platform/shot-video-editor , https://ltx.io/blog/ltx-studio-tutorial , https://ltx.io/blog/setting-location-lighting-and-weather ; presets third-party |
| Models used inside | LTX-2.3 / LTX-2.5 (own models), plus **Kling and Seedance from the Standard plan, Veo 3.1 only on Pro** | third-party: https://freakyjolly.com/ltx-studio-review/ |
| Timeline editor | Timeline with **2 video channels and up to 5 audio channels** (one review). Clips can be sent back for re-prompting, and approved changes replace the clip in place | third-party: https://yespress.io/products/ltx-studio ; https://www.cined.com/ltx-studio-takes-its-next-big-step-editing/ |
| Audio | Audio-to-video, rebuilt audio with LTX-2.3. Voiceover and soundtrack workflow details: **not found** | partial |
| Export | MP4 storyboards and videos; **PDF pitch deck** (Standard and up); ZIP of all assets. Resolution: LTX-2.3 brings native **4K** (incl. portrait). XML/EDL export to Premiere/Resolve: **not found** | official/third-party mix: https://ltx.io/studio/platform/script-to-video |
| Pricing (credits) | Free: 800 one-time credits (personal use). **Lite $15/mo, 8,000 cr** ($12/mo yearly). **Standard $35/mo, 28,000 cr** ($28 yearly). **Pro $125/mo, 110,000 cr** ($100 yearly). Enterprise custom. Commercial licence from Standard up (Lite disputed). Credits per action vary. One help article says one image costs < 15 credits. **Per-second video credit cost: not published** in what I found | third-party (checked Aug–Dec 2026): https://freakyjolly.com/ltx-studio-review/ , https://omidsaffari.com/blog/ltx-studio-pricing ; help: https://lightricks.zendesk.com/hc/en-us/articles/29077539369490 |
| LTX API (separate from Studio) | LTX-2.5 1080p: Fast **$0.13/s**, Pro **$0.17/s**. 4K: Fast $0.30/s, Pro $0.39/s. Portrait and landscape are priced the same | official via search: https://ltx.io/model/api/pricing (matches the fal prices below) |

---

## D. fal.ai: long and multi-shot video models (all **confirmed from fal's own API/schema**, 2026-12-25)

Columns: **Dur** = allowed output duration. **AR** = aspect ratios. **Start/End** = start-frame / end-frame input. **Refs** = reference inputs. **MS** = multi-shot in one call.

### D1. Models that do ≥ 20 s in one call, or explicit multi-shot

| Model (fal endpoint id) | Dur | Resolutions | AR | Start / End | Refs | MS in one call | Audio | Price (published) |
|---|---|---|---|---|---|---|---|---|
| **Seedance 2.6** `bytedance/seedance-2.6/text-to-video`, `/image-to-video`, `/reference-to-video` (released 2026-12-18) | **4–30 s** or `auto` | 720p, 1080p, 4k | auto, 21:9, 16:9, 4:3, 1:1, 3:4, 9:16 (i2v always auto) | i2v: `image_url` + optional `end_image_url` | r2v: up to **30 images**, **10 videos**, **10 audio** (≤ 30.2 s combined), ≤ 50 files in total, `@Image1/@Video1/@Audio1`. `task` = reference \| editing \| extension | **Prompt-driven only** (no shot parameter). fal markets Seedance as "multi-shot" | native, same price on/off | $0.0234 / $0.0256 / $0.0104 per 1k tokens (720p/1080p/4K). Tokens = h·w·dur·24/1024. **≈ derived $0.51/s 720p, $1.24/s 1080p, $2.02/s 4K.** Video-input rates are lower. `return_last_frame` option |
| **Seedance 2.6 Flash** `bytedance/seedance-2.6/flash/{text,image,reference}-to-video` | 4–30 s | 720p, 1080p | same | same | same family | prompt | native | $0.0094 (720p) / $0.0084 (1080p) per 1k tokens, **≈ derived $0.20/s 720p, $0.41/s 1080p** |
| **Seedance 2.5** `bytedance/seedance-2.5/{image,reference}-to-video` (+ `/us/…` variants) | 4–30 s | 480p, 720p, 1080p, 4k | as above | i2v start + end | r2v: up to 30 images / 10 videos / 10 audio, ≤ 50 files. `draft` = 480p preview with `draft_id` → complete at 1080p/4K within 14 days (`…/us/draft/complete`) | prompt | native | published ≈ **$0.2205/s 480p, $0.473/s 720p, $1.164/s 1080p, $1.84/s 4K** |
| **Seedance 2.5 Flash** `bytedance/seedance-2.5/flash/{text,image,reference}-to-video` | 4–30 s | 480p, 720p | as above | yes | yes | prompt | native | ≈ $0.1345/s 480p, $0.3024/s 720p |
| **Kling 4.0** `kling/v4/text-to-video`, `kling/v4/image-to-video`, `kling/v4/reference-to-video` (2026-10-16) | **3–30 s** | 720p, 1080p, 4k, + `hdr` (10-bit, 1080p/4K) | 16:9, 9:16, 1:1, 4:3, 3:4, 21:9 (+ auto in r2v) | i2v: `start_image_url` (required), `end_image_url`, **`middle_image_urls` ≤ 8** | r2v: `elements` ≤ 7 (frontal + 1–3 angles, or a 3–8 s video, + voice_id), `image_urls` ≤ 10, `video_urls` ≤ 5 (3–30 s, 30 s combined), `voice_ids` ≤ 3, `keep_audio` | **Yes: `multi_prompt` = [{prompt ≤ 512 chars, duration 1–30}]**, total = sum | generated (no on/off parameter on t2v/i2v; r2v has voices / keep_audio) | **$0.157/s 720p, $0.235/s 1080p, $0.549/s 4K**. HDR +$0.047/s (1080p), +$0.078/s (4K). With video refs: $0.094 / $0.141 / $0.329 per billable s (input + output, min 2× output) |
| **Kling 4.0 Flash** `kling/v4/flash/{text,image,reference}-to-video` | 3–20 s | 720p only | 16:9, 9:16, 1:1, 4:3, 3:4, 21:9 | first frame only (no start + end) | omni reference | not exposed in the t2v schema | — | **$0.094/s** |
| **Kling 4.5 Preview** `kling/v4.5-preview/{text,image,reference}-to-video`, `kling/v4.5-preview/draft-to-video` (2026-12-14/21) | **3–45 s** (or null = from prompt; default 30 s if none recognised) | **480p draft** or 1080p | t2v/r2v: auto, 16:9, 9:16, 1:1, 4:3, 3:4, 21:9 | i2v: start and/or end (`@image_1`, `@image_2`) | r2v: **1–9 images** combined into a composite first frame | **No `multi_prompt` parameter**: shots must be described in the prompt (up to 52k English chars) | (not in schema) | **$0.066/s draft 480p, $0.246/s 1080p**. Draft → 1080p conversion $0.246/s, within 14 days |
| **Kling 3.0 Pro/Std** `fal-ai/kling-video/v3/{pro,standard}/{text,image}-to-video`, **O3** `fal-ai/kling-video/o3/{pro,standard}/reference-to-video`, **4K** `fal-ai/kling-video/v3/4k/…`, **Turbo** `…/v3/turbo/…` | 3–15 s | (4K endpoint = native 4K) | 16:9, 9:16, 1:1 | start + end (end not allowed with multi_prompt) | elements (frontal + 1–3 refs or one video, + voice_id), image_urls (≤ 4 total with a video) | **Yes: `multi_prompt` [{prompt ≤ 512, duration 1–15}], total ≤ 15 s; `shot_type` customize \| intelligent** | `generate_audio`; **voice only ZH/EN, other languages auto-translated to English** | v3 Pro **$0.112/s (no audio), $0.168/s (audio), $0.196/s (voice control)**. O3 Pro r2v $0.112 / $0.14. v3 4K **$0.42/s** |
| **Happy Wan** `alibaba/happy-wan/{text,image,reference}-to-video`, `/extend-video` (+ `prime/…` with 4K/HDR) (2026-12-06) | **2–45 s** (or null = auto) | 480p, 720p, 1080p (Prime adds 4k, 4K HDR) | adaptive, 21:9, 16:9, 4:3, 1:1, 3:4, 9:16 | i2v: start and/or end | r2v: ≤ **50 images**, ≤ 10 videos (≤ 45 s total), ≤ 10 audio (≤ 45 s) | prompt only | `audio` on/off | **$0.05/s 480p, $0.10/s 720p, $0.20/s 1080p** (Prime $0.068–0.59/s). **50% promo until 2027-01-14.** Extend bills the source + new segment |
| **Wan 3.0** `alibaba/wan-3.0/{text,image,reference}-to-video` (+ `wan-3.0-prime`) | 2–30 s | 480p, 720p, 1080p | adaptive, 16:9, 4:3, 1:1, 3:4, 9:16 | start + end | ≤ 10 images, ≤ 5 videos (≤ 15 s), ≤ 5 audio. `enable_thinking`, `web_url`/`file_url` input | prompt | `audio` | $0.05 / $0.10 / $0.20 per s |
| **Wan 2.6** `wan/v2.6/text-to-video`, `wan/v2.6/image-to-video` | 5, 10, 15 s | 720p, 1080p | 16:9, 9:16, 1:1, 4:3, 3:4 | start | — | **`multi_shots` boolean** (t2v default true; needs prompt expansion). Prompt format "First shot [0-3s] … Second shot [3-5s] …" | optional `audio_url` | $0.10/s 720p, $0.15/s 1080p |
| **Wan 2.7 R2V** `fal-ai/wan/v2.7/reference-to-video` | 2–10 s | 720p, 1080p | 16:9, 9:16, 1:1, 4:3, 3:4 | — | ref images and videos (multi-subject) | **`multi_shots` boolean** | — | $0.10/s (input video seconds billed too) |
| **PixVerse V7** `pixverse/v7/{text,image,reference}-to-video` (2026-12-14) | **3–60 s** | 480p, 720p, 1080p, 2k | 16:9, 4:3, 3:2, 21:9, 1:1, 9:16, 3:4, 2:3 | i2v | r2v: image, video and audio refs | prompt | `generate_audio_switch` (free) | $0.0355/s 480p, **$0.071/s 720p**, $0.142/s 1080p, $0.266/s 2K |
| **Veo 3.1 extend** `fal-ai/veo3.1/extend-video` (+ `fast/extend-video`) | extends Veo clips (input ≤ 8 s, default +7 s) **up to 30 s in total** | 720p/1080p input | auto, 16:9, 9:16 | — | — | no | yes | $0.20/s (no audio) / $0.40/s (audio) |
| **LTX-2.3 extend** `fal-ai/ltx-2.3/extend-video` | +2–20 s at the start or end, with 1–20 s of context | — | — | — | — | no | — | $0.10/s |
| **LTX-2.5 Fast** `lightricks/ltx-2.5/text-to-video/fast` | 6–**20 s** (20 s only at 720p/1080p, 24/25 fps) | 720p, 1080p, 1440p, 2160p | 16:9, 9:16 | (i2v/fast exists) | — | no | native, included | $0.09 / $0.13 / $0.19 / $0.30 per s |

### D2. Short-clip models (≤ 15 s), useful for start/end-frame chaining and references

| Model | Dur | Res | AR | Start / End | Refs | Price |
|---|---|---|---|---|---|---|
| **Veo 3.1** `fal-ai/veo3.1`, `/image-to-video`, `/first-last-frame-to-video`, `/reference-to-video` | 4, 6, 8 s | 720p, 1080p, 4k | 16:9, 9:16 (+ auto for i2v/flf) | yes (`first_frame_url` + `last_frame_url`) | r2v `image_urls` (subject consistency) | $0.20/s (no audio), **$0.40/s (audio)**. 4K $0.40 / $0.60 |
| **Veo 3.1 Fast** `fal-ai/veo3.1/fast…` | 4/6/8 s | 720p–4k | 16:9, 9:16 | yes | yes | $0.10 / **$0.15** (audio). 4K $0.30 / $0.35 |
| **Veo 3.1 Lite** `fal-ai/veo3.1/lite…` | 4/6/8 s | 720p, 1080p | 16:9, 9:16 | i2v + first-last | — | 720p $0.03 / **$0.05** (audio). 1080p $0.05 / $0.08 |
| **Gemini Omni Flash 1.2** `google/gemini-omni-flash/v1.2/{text,image,reference}-to-video` (+ `/extend`, `/edit`) | 3–15 s (≤ 10 s with an end frame) | 360p, 720p, 1080p, 4k | 16:9, 9:16 | start + optional end | ≤ 10 images + ≤ 3 videos (≤ 15 s each) | $0.0273 / **$0.0819** / $0.1229 / $0.2457 per s, plus input tokens $1.50/M |
| **Seedance 2.0** `bytedance/seedance-2.0/{text,image,reference}-to-video` (+ fast, mini) | 4–15 s | 480p–4k (fast: 480/720p) | auto, 21:9, 16:9, 4:3, 1:1, 3:4, 9:16 | i2v start + end | ≤ 9 images, ≤ 3 videos, ≤ 3 audio (≤ 12 files) | 720p $0.3034/s, 1080p $0.682/s ($0.014/1k tok; 4K $0.008/1k). Fast $0.2419/s 720p. Mini $0.0721 (480p) / $0.1547 (720p) |
| **MiniMax H3 Max** `minimax/h3-max/{text,image,reference}-to-video` | 0.92–15 s | 480P, 768P, 1080P | 21:9, 16:9, 4:3, 1:1, 3:4, 9:16 | start, **middle** (at a set time), end | ≤ 9 images, ≤ 3 videos, ≤ 3 audio, `target_audio_url` | $0.05 / $0.08 / $0.16 per s |
| **Vidu Q4** `fal-ai/vidu/q4/{image,reference}-to-video` | 3–16 s | 540p, 720p, 1080p, 2K, 4K | 16:9, 9:16, 4:3, 3:4, 1:1 | start | ≤ 12 images + ≤ 3 voice clips | $0.045 / $0.095 / $0.12 / $0.19 / $0.39 per s |
| **LTX-2.5 Pro** `lightricks/ltx-2.5/{text,image}-to-video/pro` | 6, 8, 10 s, auto | 720p, 1080p | 16:9, 9:16 (auto for i2v) | start + end | — | $0.12 / $0.17 per s. **Built-in `camera_motion` enum: dolly_in, dolly_out, dolly_left, dolly_right, jib_up, jib_down, static, focus_shift** |
| **LTX-2.3** `fal-ai/ltx-2.3/{text,image}-to-video` (+ fast) | 6, 8, 10 s | 1080p, 1440p, 2160p | 16:9, 9:16 | start + end | — | $0.08 / $0.16 / $0.32 per s (fast $0.06 / $0.12 / $0.24) |
| **LTX-2.3 Ingredient** `fal-ai/ltx-2.3-quality/ingredient` | 9–481 frames at 1–60 fps (~20 s at 24 fps) | sizes up to 1536×896 default | presets | — | **one "reference sheet" image (characters, props, location panels)**, i.e. storyboard/character-sheet driven | $0.0024075 per megapixel of output (121 frames at 720p ≈ $0.27) |
| **LTX-2.5 Shot Edit** `lightricks/ltx-2.5/shot-edit` | input ≤ 241 frames | ≤ 1080p | — | — | ≤ 10 edited keyframes spread over the clip | $0.12 / $0.17 per input s |
| **Luma Ray 3.2** `luma/agent/ray/v3.2/…` | 5 s, 10 s | 540p, 720p, 1080p (+ HDR/EXR) | 3:4, 4:3, 1:1, 9:16, 16:9, 21:9 | yes | ref images | 5 s: $0.15 (540p) / $0.30 (720p) / $1.20 (1080p) |
| **Grok Imagine 1.5 R2V** `xai/grok-imagine-video/v1.5/reference-to-video` | 1–15 s | 480p, 720p | 9 ratios incl. 21:9, 5:2 | — | 1–7 images | $0.08 / $0.14 per s, + $0.01 per ref image |

### D3. Audio, lip sync and voice on fal (relevant to "sound per scene")

- `fal-ai/kling-video/lipsync/audio-to-video`: $0.014 per input-video second (billed in 5 s blocks). Video 2–10 s, audio 2–60 s.
- `fal-ai/kling-video/create-voice`: makes a `voice_id` for Kling 3/4 elements. Price not listed in the catalogue.
- `minimax/h3-max/lip-sync/image-to-video`: image + audio → talking video, $0.05–$0.32/s (480p–2K), ×1.2 over 15 s.
- Native audio (dialogue + SFX + lip sync) is built into Seedance 2.x, Veo 3.1, Kling 3/4, Wan 3/Happy Wan, Gemini Omni, LTX-2.x, Vidu Q4 (on r2v), PixVerse V7.

### D4. Worked cost examples (≈ derived from the published fal prices)

| Clip | Model | ≈ USD |
|---|---|---|
| 30 s, 1080p | Kling 4.0 (`kling/v4/*`) | 30 × 0.235 = **$7.05** |
| 30 s, 720p | Kling 4.0 | 30 × 0.157 = **$4.71** |
| 45 s draft → final | Kling 4.5 Preview | draft 45 × 0.066 = **$2.97**, convert 45 × 0.246 = $11.07 |
| 30 s, 720p | Seedance 2.6 / 2.6 Flash | **≈ $15.2** / **≈ $6.1** |
| 30 s, 720p | Seedance 2.5 / 2.5 Flash | 30 × 0.473 = $14.19 / 30 × 0.3024 = $9.07 |
| 45 s, 1080p | Happy Wan (list price, before promo) | 45 × 0.20 = **$9.00** |
| 60 s, 720p | PixVerse V7 | 60 × 0.071 = **$4.26** |
| 15 s, 720p multi-shot (≤ 6 shots) | Kling 3.0 Pro, audio on | 15 × 0.168 = $2.52 |
| 8 s, 720p, audio | Veo 3.1 Lite / Fast / full | $0.40 / $1.20 / $3.20 |

### D5. What "multi-shot in one call" means on fal (summary)

- **Explicit per-shot API:** Kling 3.0/O3 (`multi_prompt`, ≤ 15 s, plus `shot_type: intelligent`) and **Kling 4.0** (`multi_prompt`, ≤ 30 s, can be combined with start/middle/end frames, elements and voices). These are the only fal endpoints found with a structured per-shot list and per-shot durations.
- **Boolean "auto multi-shot":** Wan 2.6 (t2v/i2v, ≤ 15 s) and Wan 2.7 R2V (≤ 10 s): `multi_shots: true`.
- **Prompt-only multi-shot (long single take):** Seedance 2.x (marketed as multi-shot, up to 30 s on 2.5/2.6), Kling 4.5 Preview (≤ 45 s; the app's 4.0+ auto multi-shot behaviour is "on by default" per Kling), Happy Wan (≤ 45 s), PixVerse V7 (≤ 60 s).
- **Last-frame chaining helper:** Seedance 2.x has `return_last_frame: true`, which returns the final frame as an image. Useful for VINOM's planned `film.chain_frames` without an extra ffmpeg step.

---

## Gaps / not verified

- I could not open kling.ai, runwayml.com/runway.com, help.runwayml.com, ltx.studio or ltx.io directly (session network policy). Allow them to verify the [official, via search] rows.
- Kling app credit prices, LTX Studio per-second credit costs, Runway Gen-4.5 keyframe availability, Runway timeline track count, and LTX export formats (XML/EDL) are **not confirmed**.
- No Veo 4 and no Sora endpoint exists on fal (catalogue search returned 0, `/models/google/veo-4` = 404).
- Seedance 2.6 per-second figures are my own arithmetic from the token formula. fal does not list per-second values for 2.6.
