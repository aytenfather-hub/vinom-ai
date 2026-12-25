# 8 · Home gallery: «جرّب نفس الفكرة» / "Try the same idea"

## Research
Higgsfield, Krea and Runway show a prompt (and often the model) on every gallery item, and one button ("Recreate" / "Use prompt") that opens the tool already filled in. That is what turns a visitor who likes a result into a generation.

## What was wrong before
- The home gallery said «نماذج من أعمال المجتمع» but the files are VINOM's own results (made by the admin on 2026-12-19). The captions were made-up text (e.g. "Neon alley in the rain" under a camel caravan) and the authors were made-up usernames with a "demo" tag.

## What was built (switch `home.try_same_idea`, on)
- `config/home-gallery-recipes.json`: the exact prompt, model, ratio, resolution and length of each of the 34 real files, read from the `generations` table. The order of the files matches the order of the generations; the perfume, abaya, Dubai, juice and mosque checks agree.
- Each tile shows the real prompt, «صُنعت بـ <model>» and the button. The image alt text is the real description.
- The button opens the studio with the same prompt, model and settings: image → `/app/image?model=flux-schnell&prompt=…&ar=…`; video → `/app/video?model=seedance-1-lite&prompt=…&ar=…&res=480p&dur=5`.
  - The clips were made in two steps (a FLUX still, then Seedance Lite animated it), so the video prompt is the still's description followed by the motion line.
- The video studio now reads `ar`, `res` and `dur` from the link, each checked against the model.
- A visitor without an account: the idea and its settings are saved (task 4), signup shows «فكرتك محفوظة», and after signing in the studio opens with the same text and settings.
- The section subtitle now says these are real VINOM results with their real prompts.
- The caption follows the same rule as the picture (`ui.real_media`). If the real picture is off, the earlier caption comes back, so the words never describe a different picture.

## Tests
- Unit tests: every real file has a recipe on a model that offers its settings; every home tile has a recipe of the same kind; the link carries the settings, and unsafe saved values are dropped.
- Browser, AR mobile + EN desktop: 16 real tiles; logged out → signup with the idea; after login → studio with Seedance 1 Lite · 5s · 16:9 · 480p (15 ✦) and the same text; image → FLUX schnell 1:1.
- `ui.real_media` off → 0 real captions, 16 earlier captions.
