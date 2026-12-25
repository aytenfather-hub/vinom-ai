# 10. Film Studio: idea → storyboard → shots → sound → editor

## What the competitors do (from the competitor report, 25 Dec)
- **Higgsfield Popcorn**: a cheap still per scene before any video (storyboard).
- **Higgsfield Cinema Studio**: each scene on its own; the still is the start frame; genre, light, lens and camera move are clear options, not buried in the prompt.
- **Soul ID / Runway Characters**: the same face in every scene.
- Then sound (dialogue, music) and assembly in an editor.

## What VINOM had before tonight
- A full storyboard editor (scenes, shots, camera moves, keyframe, characters, price before each shot, "Generate all").
- But on the real site it did not run at all:
  - Film projects were saved only in demo memory, so every real call answered "coming soon".
  - `film.shot` was not in the real generation path, so even an admin got 503.
  - The page was admins-only (404 for everyone else). That stays.
- There was no way to start from an idea, no sound step, and no way to reach the video editor.

## What was built (switches)
| Part | Switch | Default |
|---|---|---|
| Idea → storyboard (free, no AI call, no credits): 15 s = 3 scenes, 30 s = 6, 60 s = 6; style; aspect; one character in every shot | `film.storyboard` | on |
| Steps bar in the editor: storyboard ✓ · same character for every shot · shots (n of N ready, price before each) · sound (music / voice-over links) · "Open in editor" | `film.storyboard` | on |
| "Open in editor": the finished shots, in order, open in the video editor (this browser tab only) | `film.storyboard` | on |
| Films saved in Supabase (`projects`, kind `film`, storyboard in `data`); ownership checked on every call | – | – |
| Paid stage (shot generation) and the whole studio for customers | `film.live` | **off** (admins only) |

- A shot runs as an ordinary video generation, so it gets the same server price, atomic deduction, automatic refund, safety checks and storage. A test checks, for every model, resolution and length, that the price shown (`film.shot`) equals the price charged (`video.create`).
  - This test caught a bug: Veo was shown at 244 but would have been charged 124 without sound. Fixed: the shot is now sent with sound, exactly as it is priced.
- A customer who reaches a shot while `film.live` is off gets the message "open to admins only for now; no credits were taken" (403 `film_locked`).
- Turning `film.storyboard` off brings back the earlier film list and the Export button exactly as before.

## Tests
- Unit: `film-shot.test.ts` (price shown = price charged, start frame, aspect) and `film-storyboard.test.ts` (scenes, lengths, same character, a price on the free plan, the handoff reads once and drops stale or bad links).
- Browser (demo mode, there are no admin credentials):
  - AR mobile and EN desktop: an empty idea gets a message.
  - Idea → 6 scenes.
  - Same character applied to every shot.
  - "Open in editor" with nothing ready gets a message.
  - One shot generated (mock, no money), 1 of 6 ready.
  - "Open in editor" shows the shot in the video editor.
  - No console errors.
- Fixed along the way: `ComingSoonNotice` updated its state while another component was rendering (a console error on every studio page).

## Not done / limits
- No real paid shot was generated (zero-spend rule). The real path is the same one video generation uses, but it is untested in Film Studio.
- A keyframe made from a generation is saved as its signed link. The shot still runs after the link expires (the server re-signs from the path), but the thumbnail can stop showing after some hours. A keyframe picked from the library is sent as `asset:<id>` and does not expire.
- The storyboard is written from templates, not by an AI. An AI writer (the Director's Claude Haiku) is possible later, but it costs money, so it needs the owner's approval.
- Dialogue with lip sync per scene is not built.
