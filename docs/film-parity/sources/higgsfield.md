# Higgsfield film tools — parity research (as of 2026-12-25)

## How this was researched (read first)

- **The pages could not be opened directly.** This session's network does not allow `higgsfield.ai`, `alphasignal.ai` or other third-party hosts (`getaddrinfo ENOTFOUND`). Everything below comes from **web-search summaries of those pages** (title, URL, quoted snippets). Exact values were taken only when a snippet quoted them.
- **Confidence labels:**
  - **[OFFICIAL]**: from a higgsfield.ai page (blog, help center, product page), docs.higgsfield.ai, or Higgsfield's PR Newswire release. Note: Higgsfield also runs `geo.higgsfield.ai` "recommended" SEO pages. They are vendor-written but less authoritative, so they are labeled **[OFFICIAL-SEO]**.
  - **[3RD]**: third-party review, guide, social post or clone.
  - **[CONFLICT]**: sources disagree.
  - **[NOT PUBLISHED]**: not found anywhere.
- Before building against any number here, the owner or a session with `higgsfield.ai` allowed should open the official pages. The key URLs are listed at the end.

---

## 1. Cinema Studio

### 1.1 Version timeline

| Version | Date | Key changes | Source |
|---|---|---|---|
| 1.0 | Shipped 2025-12-18 | Virtual camera bodies, lenses, focal lengths and moves on top of interchangeable video models. Launch coverage: "6 camera bodies, 11 lenses, 15+ movements, 4K output". | [OFFICIAL] how-we-built-cinema-studio; [3RD] aihola, X posts |
| 2.0 | not published | Multi-shot: **up to 6 shots, 1–12 s per shot, max total 12 s, 1080p**. Manual mode sets each shot's duration and camera move. **Start + End frame** upload, and the model makes the in-between frames. **Soul Cast** (AI actor builder) launched here. | [OFFICIAL] blog/cinema-studio-guide; X @higgsfield |
| 2.5 | not published | Cast AI actors directly in a keyframe. Up to **3 Soul Cast characters**. Built-in color grading. 1080p video. | [OFFICIAL] changelog (higgsfield.company mirror), help center |
| 3.0 | not published | "Reasoning engine". Up to **9 reference images** (characters + locations). **Genre presets**: General, Action, Horror, Comedy, Noir, Drama, Epic. **Native audio** (SFX, speech, music). **21:9** added. Clips up to ~16 s. Video 720p (one source). | [OFFICIAL] blog/cinema-studio-3; [3RD] |
| 3.5 | not published | Project-level settings: genre, palette, camera, lens and light are set once per project. **Elements** system for asset management (it replaces Image mode). AI-assisted directing via Claude chat. Team collaboration. **8 color palettes**, **10 "Camera MoveSet" styles** inspired by real cinematographers, **6 lighting presets**. Focal length in mm. Clips **4–15 s**. Up to 9 references. | [OFFICIAL] blog/cinema-studio-3.5-full-tutorial; changelog; [3RD] OSideMedia skill. **[CONFLICT]** One changelog summary says audio, camera-move presets, speed ramp and the editor UI were *removed* in 3.5. Other sources disagree. |
| **4.0** (current default) | Press release **2026-10-28**. One 3rd-party source says it went live **2026-08-12**. **[CONFLICT]** | See 1.2. | [OFFICIAL] PR Newswire; blog/cinema-studio-4-0; blog/cinema-studio-4-0-complete-guide; help center |

### 1.2 Cinema Studio 4.0: every pre-generation control found

**Director's Panel** (project/scene level), per the [OFFICIAL] launch post, complete guide, help center and press release:

| Control | Values | Confidence |
|---|---|---|
| **Genre** | General, Action, Epic, Drama, Comedy, Horror, Noir. The press release says "seven genres". The launch post's text did not show Noir. | [OFFICIAL], minor [CONFLICT] on Noir |
| **Era** | Auto, 60s, 80s, 90s, 2000s, 2020s. Press release: "a decade from the 1960s through the 2020s". Changes grain, color grading and lens style. One Higgsfield example uses "2010s", which is not in the list. | [OFFICIAL] |
| **Tempo** (editing pace) | Auto, Chaotic, Dynamic, Calm, Single Shot. Auto: the model picks pacing from scene context and genre. Single Shot: one continuous take with no cuts. | [OFFICIAL] |
| **Camera body** | 4 bodies: **Modern, 35mm Film, 8mm Film, DV Camcorder** (some guides add Auto). | [OFFICIAL] complete guide |
| **Lens** | 5 lenses: **Clean Sharp, Anamorphic, Vintage Anamorphic, Warm Vintage, Halation Vintage** (+ Auto in some listings). In 4.0 they are "optically modelled at generation time". In 3.5 they were filters. | [OFFICIAL] |
| **Aperture** | 3 stops: **f/1.4 Wide Open, f/4 Moderate, f/11 Deep Focus**. The API enum is `f14-wide-open`, `f4-moderate`, `f11-deep-focus`. | [OFFICIAL] docs.higgsfield.ai |
| **Focal length (mm)** | **Not in 4.0.** Guides say you must use 3.5 for a specific mm value. 3.5 / 2.5 values: **8, 14, 35, 50, 75 mm** (3rd-party skill). Other ranges seen: 8–50 mm (Higgsfield blog) and 12–135 mm (help center, NemoVideo). | [CONFLICT] |
| **Shutter / ISO** | Not exposed in any version. | [OFFICIAL] comparison page |
| **Lighting** | Presets: **Silhouette, Practicals, Window, Overhead Fall, Contre Jour, Soft Cross** (6), or manual control of color, brightness, diffusion and angle. | [OFFICIAL] complete guide + [3RD] |
| **Color palette / grade** | **50+ templates** (e.g. Film Colors, Black Gloss, Candy Pink, Lime Jam, Nostalgic Blue) or a custom palette. Black Gloss ≈ 3.5's "Classic B&W". | [OFFICIAL] |
| **Emotion Wheel** (per character) | Type `@character_name` + an emotion in the prompt. **8 emotions**: joy, trust, fear, surprise, sadness, disgust, anger, hope (Plutchik-like; the official text names joy, anger, fear, trust). An **intensity slider** is reported. The stated reason: AI characters "default to a neutral, unreadable expression". | [OFFICIAL] press release + blog; list and slider [3RD] |
| **Camera movement** | **30+ presets** (one guide says 33). Examples: POV, Robot Arm, Pan Left, Dolly In, Crane Up, Drone Orbit, Helicopter Shot. You pick under Camera → Movement, or type **`#`** in the prompt. | [OFFICIAL] count + examples; `#` [3RD] |
| **Moves per shot** | Official 4.0 page: "**stack several per shot, they run in order**". **No cap is published.** Third-party guides say "up to 3 simultaneous". A hands-on review found that 2 stacked moves already "feel stitched together". An older 3.0 prompt guide recommends a one-move rule (use multi-shot instead). | [OFFICIAL] stacking; cap of 3 = [3RD] |
| **Move preview** | Not documented for Cinema Studio. The separate "Camera Controls" page (65 presets) shows a **sample clip per preset** before you generate. No official source mentions an animated SVG/CSS preview. | [3RD] |
| **References** | Up to **50 per generation**: images, videos, Soul Cast characters, and Elements from older versions (3.5 allowed 9). API caps: **30 images + 10 videos + 10 audio, ≤ 50 total**. Uploaded reference videos are ≤ 30 s. You call characters and elements with **`@`** in the prompt. Faces, products, locations, props and styles are all allowed. | [OFFICIAL] PR + docs |
| **Duration** | **4–30 s** per generation (3.5 was 15 s). The API default is 5 s. One Higgsfield product page claims "up to one minute, native 4K". **[CONFLICT]**, treat as marketing. | [OFFICIAL] |
| **Resolution** | Web app: **480p / 720p / 1080p**. API: **480p / 720p** only (default 720p). | [OFFICIAL] docs + [3RD] |
| **Aspect ratio** | **16:9 (default), 4:3, 1:1, 3:4, 9:16, 21:9**. | [OFFICIAL] docs.higgsfield.ai |
| **Batch** | 1–4 variations per run. One review says the default is 4, which spends 60–80 credits per run. | [3RD] |
| **Audio** | Native audio is **on by default** (speech, SFX, music in the same pass). The help center says every version from 2.5 to 4.0 has native audio. | [OFFICIAL] |
| **Auto fields** | In the API, leaving a creative field out lets "the director" choose it. The literal value `"auto"` is not accepted. | [OFFICIAL] docs |

### 1.3 Video models (engine)

- **[CONFLICT]** One Higgsfield product page says "Seedance and other leading video models run natively inside the studio, **pick the engine per shot**", and lists Seedance 2.6, Seedance, Muse Video 2, Kling AI, Kling 4.5, HappyWan, Veo 3.1, MAGI-2, Wan, Grok Imagine 1.5, Gemini Omni Flash and MiniMax H3. That page may be stale. Another guide mentions Higgsfield's own "Soul Cinema" models chosen per shot.
- The **help center** and several reviews say **4.0 runs on Seedance 2.5** (ByteDance) under the Director's Panel. Its credit price equals plain Seedance 2.5.
- The API exposes it as one model: `POST higgsfield/cinema-studio/4.0`.
- Takeaway: in practice, Cinema Studio 4.0 is a **prompt-and-preset layer over Seedance 2.5**, plus reference handling. The "pick per shot" claim is unverified.

### 1.4 Start frame, shot linking, multi-shot

- **Start / end frame:** "+ Start frame" accepts an upload or an earlier image generation. The end frame is optional, and the model interpolates between them. Documented officially for 2.0. In 3.x/4.0 guides it works through references and Elements. [OFFICIAL 2.0] [3RD 4.0]
- **Recommended flow ("Hero Frame"):** make a still in image mode (or Popcorn), grade it, then animate it as the start frame. [3RD] The help center (Popcorn page) suggests "**chaining the final frame of one clip into the next**" as a manual technique. You can extract the start or end frame of any generated video and feed it back in. [OFFICIAL help + 3RD]
- **Automatic last-frame → next-first-frame linking: NOT found** as a built-in feature anywhere. It is a manual workflow at Higgsfield. **This is a gap we can beat.**
- **Multi-shot inside one generation (4.0):** a scene of up to 30 s with model-made cuts, controlled by **Tempo**. Higgsfield's own guide writes shot lists as **timestamped prompt text** ("SHOT 1 (0.0s–3.0s), WIDE exterior…"). No dedicated per-shot UI fields were found for 4.0, and the API has no multi-shot fields. 2.0/2.5 had a "Manual" multi-shot mode (≤ 6 shots). [OFFICIAL guide + 3RD]
- **Extend:** "Prequel" or "Sequel" adds up to 30 s before or after a clip in Cinema Studio. One source says it can also bridge two scenes. [OFFICIAL product page ai-video-extender]
- **Scene/project structure weakness:** a filmmaker review says "no screenplay editor, and no board where each shot stays attached to its scene". [3RD]

### 1.5 Cost display & credits

- Cost appears **on the Generate button before you confirm**, for every tool. [OFFICIAL, multiple]
- **Cinema Studio 4.0 / Seedance 2.5 rates** [OFFICIAL-SEO pricing guide + 3RD, consistent]:
  - 480p: about **3 credits/s** (10 s = 30 credits)
  - 720p: about **7 credits/s** (5 s = 35; 10 s = 70; 30 s = 210)
  - 1080p with sound: about **16 credits/s** (5 s = 80; 10 s = 160; 15 s = 240)
- **USD:** 10 s at 720p = 70 credits ≈ **$3.44** on the monthly Plus plan. A 30 s 720p scene ≈ **$3.15** on the Plus annual plan (Aliteq).
- **Retakes:** Higgsfield's guidance is "a usable clip typically takes **3–5 generations**". Cinema Studio is **not** included in "Unlimited" plans. [3RD citing Higgsfield]
- **Refunds:** failed and NSFW-flagged generations are **refunded automatically "for most models"**. The tile shows "Credits refunded", and the ledger is in Manage Account → Usage. Exceptions reported: Grok, and some MCP/CLI/Canvas/Supercomputer generations. [OFFICIAL help + docs]
- **Plans** (USD/month, monthly billing, [3RD], mostly consistent): Free (0 monthly credits, limited models); **Starter $19 / 270 credits** (no Seedance 2.x); **Plus $59 / 1,200**; **Ultra $129 / 3,000** (higher tiers $250 / 6,000 and $375 / 9,000). Annual prices **[CONFLICT]**. Credits do not roll over.
- **Draft-first:** no explicit "cheap draft then final" mode was found. Users pick 480p for drafts manually. **This is a gap we can beat.**

### 1.6 Known weaknesses (third-party)

Camera settings name a look; they are not deterministic on a rerun. Retakes multiply the cost. Some edge softness. Real faces and protected IP are blocked ("May contain protected content"). No screenplay or scene board. Anything over 30 s needs an external editor.

---

## 2. Popcorn (storyboard / consistent stills)

| Item | Finding | Confidence |
|---|---|---|
| What it does | Storyboard generator: a sequence of connected stills with the same character, lighting and wardrobe. | [OFFICIAL] help center how-do-i-use-popcorn |
| Frames | **Up to 8 per generation.** One older blog says 4 / 6 / 8 options. | [OFFICIAL], minor [CONFLICT] |
| Modes | **Manual**: set each frame's subject, setting and style. **Auto**: one prompt + frame count (max 8) + story-arc description, and the narrative is spread across frames. **Instadump**: upload your own photos and get a new set that looks like you. | [OFFICIAL] |
| References | **Up to 4 image references** (portraits, props, locations), addressed **by number** in the prompt. | [OFFICIAL] |
| Consistency method | Frames are generated as one connected sequence. Once a character is set up in frame 1, identity, lighting and clothes carry forward. More specific descriptions give better consistency. A clear reference image anchors it. | [OFFICIAL] |
| Per-frame redo | Yes: adjust the lighting, background or composition of one frame and regenerate it while the others stay consistent. | [OFFICIAL] help + blog |
| Approval gate | **No explicit "approve storyboard" step documented.** Reviewing frames is the user's own step. | [NOT PUBLISHED] |
| Hand-off to video | **[CONFLICT]** Help center: use frames as start frame or reference for Kling or Veo, and chain the last frame of one clip into the next. Other pages: send to **Cinema Studio 4.0**. An older page: export to **Sora 2**. | [OFFICIAL] |
| Underlying image model | Not named. | [NOT PUBLISHED] |
| Price | **[CONFLICT]** Higgsfield's pricing blog: "1 storyboard, 8 results" = **5 credits (~$0.25)**. Several reviews: **~1.5 credits/image → ~12 credits for 8 frames**. Aliteq: no fixed published price; read the Generate button. | [OFFICIAL-SEO] vs [3RD] |

---

## 3. Soul ID (consistent character) + Soul Cast + Elements

### 3.1 Soul ID (train on a real person)

| Item | Finding | Confidence |
|---|---|---|
| Photos | **20–80 photos of one person** (help center; repeated on the Soul 2.0 page). Outliers: "≥ 5" on a geo page, "≥ 25" on the Photodump blog. | [OFFICIAL] |
| Photo guidance | Vary angles and expressions, keep the face well lit, include at least one full-body shot. **No** sunglasses, hats, scarves or group photos. Quality beats quantity. Consent: only yourself or someone who gave permission. | [OFFICIAL] |
| Training time | "A few minutes". The blog says **3–5 min**. Another source says ~10. | [OFFICIAL], small [CONFLICT] |
| Price | **~25 credits once to train** (Higgsfield blog, 2026-11-30, via Aliteq). Each image or video is then charged separately. **Paid plan required** for training *and* generating. | [3RD citing OFFICIAL] |
| How it is applied | Images: select the character in Soul (image model). **Video: the help center documents one route: the character goes into Seedance as an *Element*. Type `@` in the prompt and pick it from "My Elements".** | [OFFICIAL] |
| Limits | **One person per character.** For 2+ people, use Elements. **Not pixel-identical**: retrain with better photos if the face drifts. **No export** of the trained character. | [OFFICIAL] |
| What it fails at | **Profile / 90° turns and overhead angles** cause drift (softened jawlines). Face looking down under hard light. Fine finger detail. **Crowds: it mapped the Soul ID face onto every background person.** It cannot make the character interact with a specific uploaded product (no dual-image input). Reviewers estimate ~**90–92 %** face consistency. Weak or few photos lead to zero matches. | [3RD], anecdotal |

### 3.2 Soul Cast (invented AI actors, inside Cinema Studio "Cast" tab)

- Launched with Cinema Studio 2.0. You build an actor from **8 categories**: **Genre, Budget, Era, Archetype, Identity (gender, race, age), Physical Appearance, Details (scars, tattoos, freckles), Outfit**. [OFFICIAL X post + soul-cast-intro]
- Output: a face, an auto-generated **backstory** and a **character sheet**. **Save to Elements** to reuse it across projects. [3RD + OFFICIAL]
- 2.5: up to **3 Soul Cast characters** per scene. 4.0: characters count toward the 50 references. [OFFICIAL]
- Price: one tutorial says "**$5 once** to lock a character, with commercial rights". Single source, unverified. [3RD]

### 3.3 Elements (3.5+)

Saved, reusable references (characters, locations, props) that you call with `@name` in the prompt. They replaced image mode in 3.5. They are the main consistency mechanism in 4.0. [OFFICIAL]

---

## 4. Other film-related tools

| Tool | What it does | Key facts | Confidence |
|---|---|---|---|
| **Short Drama Studio** (beta, ~Nov 2026) | Script → episodic series | 3 stages: **Script → Cast & World → Episodes**. Upload **PDF/DOCX/FDX/TXT/MD ≤ 10 MB**. Pick format and style. The studio analyzes the script, builds characters, locations and props (a "character bible") for review, and plans the scenes per episode before generating video. The same cast, locations and props are reused across episodes. Cost shown on each button. Vertical microdrama only for now (horizontal long-form in development). Also works through MCP (`/short-drama`). No per-episode price published. | [OFFICIAL] blog + [3RD] |
| **Anime Studio** | Script (PDF/DOCX/FDX/Fountain/TXT) → episodes and scenes in anime style | | [OFFICIAL] product page |
| **Script to Video / AI Story Generator** | Paste a script, or chat with the "Supercomputer" agent: it writes plot + narration, makes multiple scenes, one narrator voice, burned-in subtitles. You can ask for revisions in the chat. | Narration-style, not a cinematic shot planner. | [OFFICIAL] |
| **Lipsync Studio** | Image → talking video, or re-sync existing video | Image models: **Wan 2.5 Speak (10 s), Higgsfield Speak 2.0 (15 s, Plus/Ultra only), Kling 2.6 Lipsync (10 s), Kling Avatars 2.0 (up to 5 min), Infinite Talk (15 s), Veo 3.1**. Video-to-video: Kling Lipsync, Sync Lipsync 3. "8 models" per the official blog. ~6–14 credits per 5 s. Audio tab: TTS (Seed Speech, 30+ languages), voice change, **Translate / re-dub with lip sync, 18+ languages**. Not built into Cinema Studio. | [OFFICIAL] blog + [3RD] |
| **Audio / SFX** | Mirelo SFX 2.0 in the Audio tab: SFX and ambience for videos up to 10 min. BG music is off unless set to ≥ 1. ~15 credits/s (3rd-party). Older guides (mid-2026) say there was no standalone music/SFX generator. | Recent addition, price unclear. | [3RD], [CONFLICT] |
| **Editing Room** | Browser timeline for *editing uploaded footage*: mark a range, then apply **Swap person, Change angle, Change location, Move camera, Relight, brush Edit** only inside that range. | Not a multi-track NLE. | [3RD] + [OFFICIAL] how-to-edit-videos-with-ai |
| **Video Editor (Supercomputer app)** | Community or vibe-coded app on Higgsfield: multi-track timeline with trims, ripple, roll, slip, markers, adjustment layers; generated clips land at the playhead; MP4 export. Higgsfield promoted it on X as **creator-built**. | Not a first-party core feature. A 2026 review says Higgsfield has **no built-in timeline editor**, and clips export to external editors. | [OFFICIAL X] + [3RD] |
| **After Effects plugin** | Generate video and images, remove backgrounds, reframe, upscale on the AE timeline. | | [OFFICIAL] blog |
| **Sora / Veo inside Higgsfield** | Veo 3.1 is available (≈ 29–80 credits per clip, [CONFLICT]). Sora 2 status is disputed: one 3rd-party source says Sora was shut down and Veo 3.1 replaced it (Dec 2026). Kling 3.0 ≈ 6–10 credits per 5 s at 720p. | | [3RD] |
| **"Higgsfield Story"** | No product by this exact name was found. The closest are AI Story Generator and Short Drama Studio. | | [NOT PUBLISHED] |
| **Subtitles / on-screen text** | Burned-in subtitles only in Script-to-Video. No AR/EN subtitle editor was found. | | [OFFICIAL] |
| **Unified color grade across a film** | Palette is a project-level setting in 3.5 and 4.0, so it applies per generation. Separate "Video Relight" and "Color Palette" standalone tools exist. | | [OFFICIAL] blog/video-relight-color-palette-higgsfield |

---

## 5. Parity implications for VINOM (analysis, not sourced fact)

- **Director's panel:** Higgsfield = 7 genres, 6 eras, 5 tempos, 4 bodies, 5 lenses, 3 apertures, 6 lights, 50+ palettes, 8 emotions + intensity, 30+ moves. Our planned panel (7 genres incl. documentary/ad/anime, 60s→today, lens, focal length, aperture, lighting, emotion) already **exceeds** 4.0 on focal length (4.0 dropped mm). We should add **Tempo** and **per-character emotion + intensity** to match.
- **Compound moves:** Higgsfield stacks moves "in order" with no published cap, and previews are sample clips. A **≤ 3-move cap plus a code-drawn preview per move** is at parity or better, at zero cost.
- **Shot chaining:** Higgsfield has **no automatic last-frame → next-first-frame**. It is a manual tip. Building `film.chain_frames` with a per-shot opt-out is a **lead**.
- **Script / shot planner:** Higgsfield's cinematic shot list is timestamped prompt text, and its scene structure is weak (reviewer complaint). Its script tools are narration or microdrama oriented. A real scene → shot planner (establishing / close / reaction) with **single-shot rewrite** is a **lead**.
- **Character:** Soul ID = 20–80 photos, ~25 credits, minutes of training, one person, applied in video only as an Element/reference. Our "saved character → description + reference images on every shot" equals the **Elements** approach, which needs no training. Watch the known failure modes (profile shots, crowds, multiple characters).
- **Cost:** Higgsfield shows cost on the button, but has **no whole-film total and no "draft cheap first" suggestion**. Our full-film estimate plus a draft-first suggestion is a **lead**. Auto-refund on failure is parity (they do it "for most models"). Auto-refund **when the reviewer rejects a shot twice** would be a **lead**.
- **Storyboard:** Popcorn = ≤ 8 frames, ≤ 4 references, per-frame redo, ~5–12 credits, no formal approval gate. Ours (one image per shot, approve or redo before video) is parity, and **a lead** if the approval gate is explicit.
- **Editor:** Higgsfield has no first-party multi-track film editor (only the Editing Room range-edit tool and a community app). Our editor (video/audio/music/text tracks, transitions, unified grade, AR/EN subtitles, 16:9 / 9:16 / 21:9) would be a **lead**.
- **Arabic:** no Arabic UI or prompt-translation evidence was found for Higgsfield (Lipsync translate covers 18+ languages for dubbing only). [NOT PUBLISHED]

---

## Sources

Official (higgsfield.ai / docs / press). Each was seen via search snippets; none could be fetched from this session:
- https://higgsfield.ai/blog/cinema-studio-4-0
- https://higgsfield.ai/blog/cinema-studio-4-0-complete-guide
- https://higgsfield.ai/blog/cinema-studio-4
- https://higgsfield.ai/ai-cinematic-video-generator
- https://higgsfield.ai/cinematic-video-generator
- https://higgsfield.ai/creator-hub/help-center/tools/how-do-i-use-cinema-studio
- https://higgsfield.ai/blog/cinema-studio-3.5-full-tutorial
- https://higgsfield.ai/blog/cinema-studio-3
- https://higgsfield.ai/blog/cinema-studio-guide (2.0)
- https://higgsfield.ai/blog/cinema-studio-2-5-ai-video-generator
- https://higgsfield.ai/blog/how-we-built-cinema-studio
- https://higgsfield.ai/blog/ai-video-camera-control
- https://docs.higgsfield.ai/docs/models/cinema-studio-4/generate
- https://docs.higgsfield.ai/docs/help/faq
- https://docs.higgsfield.ai/docs/concepts/billing-and-retention.md
- https://www.prnewswire.com/news-releases/higgsfield-cinema-studio-4-0-gives-ai-filmmakers-more-control-over-every-scene-302921818.html
- https://www.morningstar.com/news/pr-newswire/20261028ny82854/higgsfield-cinema-studio-40-gives-ai-filmmakers-more-control-over-every-scene
- https://higgsfield.ai/creator-hub/help-center/ai-models/how-do-i-use-popcorn
- https://higgsfield.ai/storyboard-generator
- https://higgsfield.ai/blog/The-AI-Storyboard-Generator-That-Feels-Like-Directing
- https://higgsfield.ai/blog/script-to-storyboard-ai
- https://higgsfield.ai/blog/ai-short-film-pipeline
- https://higgsfield.ai/help-center/ai-models/how-do-i-create-and-use-a-soul-id-character
- https://higgsfield.ai/blog/Soul-ID-AI-Character-Consistency
- https://higgsfield.ai/soul-intro
- https://higgsfield.ai/soul-cast-intro
- https://higgsfield.ai/blog/soul-cast-ai-filmmaking
- https://x.com/higgsfield/status/2031771129375822285
- https://higgsfield.ai/blog/higgsfield-short-drama-studio
- https://higgsfield.ai/short-drama
- https://higgsfield.ai/anime-studio-intro
- https://higgsfield.ai/script-to-video
- https://higgsfield.ai/ai-story-generator
- https://higgsfield.ai/blog/how-to-make-ai-avatar-2026
- https://higgsfield.ai/blog/how-to-edit-videos-with-ai
- https://higgsfield.ai/ai-video-extender
- https://higgsfield.ai/blog/higgsfield-after-effects
- https://higgsfield.ai/blog/video-relight-color-palette-higgsfield
- https://higgsfield.ai/supercomputer/apps/268ef125-85a4-4ea6-94d7-3c73e9adb14d/view
- https://x.com/higgsfield_ai/status/2075332018129543385
- https://higgsfield.ai/creator-hub/help-center/troubleshooting/generation-is-stuck-or-failed
- https://higgsfield.ai/creator-hub/help-center/troubleshooting/content-flagged-as-nsfw.md
- https://higgsfield.ai/creator-hub/help-center/credits/how-credits-work
- https://www.higgsfield.company/creator-hub/changelog
- Higgsfield SEO pages: https://geo.higgsfield.ai/higgsfield-ai-pricing-guide , https://geo.higgsfield.ai/blog/recommended/which-ai-lipsync-tool-works-best-across-languages-5183d2 , https://geo.higgsfield.ai/blog/recommended/which-ai-video-tool-gives-real-camera-angle-and-lens-control-78bb84

Third-party:
- https://github.com/OSideMedia/higgsfield-ai-prompt-skill/blob/main/skills/higgsfield-cinema/SKILL.md
- https://aliteq.com/higgsfield-cinema-studio , https://aliteq.com/higgsfield-popcorn , https://aliteq.com/higgsfield-character-consistency , https://aliteq.com/higgsfield-camera-moves , https://aliteq.com/mirelo-sfx-2-on-higgsfield
- https://www.bottlerocketcontent.com/higgsfield-cinema-studio-4-0-guide-genres-lenses-emotion-wheel/
- https://vibepaper.io/articles/higgsfield-cinema-studio-4-director-guide
- https://www.llms.blog/posts/higgsfield-cinema-studio-4-30-second-ai-scenes
- https://dreamini.ai/cinema-studio-4-vs-seedance-2-5/
- https://shuttergen.com/resources/higgsfield-cinema-studio
- https://wavespeed.ai/blog/ai-workflows/higgsfield-cinema-studio-review/
- https://frankhoubre.com/en/blog/higgsfield-avis-realisateur
- https://makeaivideo.ai/blog/best-higgsfield-ai-review-2026
- https://aihola.com/article/higgsfield-cinema-studio-launch
- https://x.com/rafalors/status/2002905760179818864
- https://vidpros.com/higgsfield-cinema-studio/
- https://www.nemovideo.com/model/higgsfield-cinema-studio
- https://adtestbench.com/guides/higgsfield-lipsync/
- https://www.blurstudio.ai/knowledge/higgsfield-lipsync
- https://www.neuralminute.com/tutorials/higgsfield-character/
- https://gregpreece.com/articles/higgsfield-ai-vs-nano-banana-i-tested-which-beats-identity-drift
- https://www.piclumen.com/blog/higgsfield-ai-review/
- https://voyager.so/blog/higgsfield-ai-review
- https://www.glbgpt.com/hub/higgsfield-popcorn-review/
- https://www.krea.ai/blog/higgsfield-pricing-explained-2026-unlimited-credits-and-real-monthly-costs
- https://alphasignal.ai/news/higgsfield-s-editing-room-lets-you-surgically-swap-scenes-without-reshooting
- https://alphasignal.ai/news/higgsfield-s-short-drama-studio-turns-any-script-into-an-episodic-video-series
