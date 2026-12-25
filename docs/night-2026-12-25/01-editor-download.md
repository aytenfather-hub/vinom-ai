# 1 · Video editor: "Download video" fails

## Research (how others do it)
- Browser editors (CapCut Web, Canva video, Clipchamp) draw every clip on a `<canvas>` and record it, or render on a server. Either way the media must be **same-origin or CORS-enabled**: a canvas that draws cross-origin video without CORS is "tainted", and `captureStream()` either throws or records nothing (W3C Media Capture from DOM Elements: a tainted canvas stops capturing, and the taint is permanent).
- Runway and Higgsfield export on their servers, so the browser never needs the media bytes.
- Known traps: Safari treats WebM as tainted even with CORS; a redirect on a `crossorigin` video taints the canvas (WebKit bugs). So: no redirects, MP4.
- Sources: https://www.w3.org/TR/mediacapture-fromelement/ · https://bugs.webkit.org/show_bug.cgi?id=307812 · https://bugs.webkit.org/show_bug.cgi?id=241718

## Cause (confirmed 25 Dec, read-only checks)
- Our files live in Cloudflare R2 and reach the browser as signed links on `<account>.r2.cloudflarestorage.com`.
- `GET` with `Origin: https://vinomai.com` → 200, **no `Access-Control-Allow-Origin`**. `OPTIONS` preflight → **403**. The bucket has no CORS rule.
- The editor loads clips and music with `crossOrigin="anonymous"` (needed to record the canvas and mix the audio). Without the CORS header the browser refuses them: `error.code = 4` (MEDIA_ERR_SRC_NOT_SUPPORTED), `networkState = 3`. Export then fails ("The video could not be saved").

## Options
| Option | Change | Cost | Chosen |
|---|---|---|---|
| A. CORS rule on the R2 bucket (GET/HEAD from vinomai.com) | Cloudflare setting | free | No: Cloudflare is off-limits without the owner |
| B. Same-site media route `/api/editor/media` | code only | free (bandwidth through our server, only while editing/exporting) | **Yes** |

## Plan (B)
- `app/api/editor/media/route.ts`: GET `?u=<signed link>`. Signed-in users only. Accepts only our own storage hosts (R2 endpoint of `R2_ACCOUNT_ID`/`R2_ENDPOINT`, `R2_PUBLIC_URL`, our Supabase storage) and only signed links (a signed link is already a key to that one file, so the route gives no new access). Forwards `Range`, streams the bytes, never follows redirects, rate-limited.
- `lib/editor/media.ts`: `editorMediaUrl(url)` rewrites cross-site storage links to the route. Used by the preview, the hidden music element, the export, and the length probe.
- Switch: `editor.media_proxy` (on). Off = old behaviour.
- Hard cases: expired signed link (403 → clear message, reload the clip), large files (streamed, Range), Safari (MP4 only, no redirects), mobile (export note stays), Arabic/English messages.
