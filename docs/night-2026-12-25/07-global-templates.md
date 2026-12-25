# 7 · Global templates in Apps

## Research (competitor report + public pages)
- Higgsfield's most-shared effects: Earth Zoom Out, Bullet Time, Crash Zoom, 360 orbit, Explosion, Inflate, Anime. Viral image trends: the action figure in a box and outfit try-on. Ads: UGC talking ad, product ad from a photo. Pika and Krea ship seasonal packs each month.

## What was built (switch `apps.global_templates`, on)
- 18 new templates, 33 in total: Global trends (7), Effects (3), World seasons (6 new: Christmas, New Year, Eid, Valentine's, Halloween, Chinese New Year; Ramadan already existed), outfit try-on (Portrait), product ad from a photo (opens the existing product-ad flow).
- Each template has a server recipe (`lib/catalog/app-recipes.ts`): model + prompt per style. The price is that model's price from `quote()`, the same number shown and charged.
  - Video effects: Seedance 1 Lite 720p, 5 s. Every plan may run it, and it has a fal route while Replicate has no credit.
  - Photo edits: Nano Banana (fal route).
  - UGC ad: Veo 3.1 Fast (voice + lips). It is Replicate-only, so it shows «maintenance» until Replicate is topped up (auto-maintenance).
- Tests: every style of every template builds a job priced by quote(); free plan allowed; margin ≥ 2.5×; switch off hides all 18.

## Previews (honest)
- No new paid generation (night rules). A template shows a real result of ours only where it truly fits: Eid → the mosque clip, product ad → the juice ad, outfit → the abaya portrait, UGC → the man with his phone, 360 → the perfume bottle, New Year → the city lights, Valentine's → the candle table.
- The rest use a designed cover (gradient + mark), never a pretend example. Real result previews can replace them after the first real runs.
- Not tested with a real generation (costs money): the first real run of each template should be done from the admin account and checked.
