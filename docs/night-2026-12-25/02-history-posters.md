# 2 · History: posters for old black tiles (no paid regeneration)

## Research
- Runway, Higgsfield, Krea and Pika all show a still cover (poster) on every video tile in their history/library grids; the clip only loads on hover or open. Nobody regenerates anything to make a cover: it is one frame taken from the stored video.

## Cause (25 Dec)
1. 38 videos from 18–19 Dec had no poster. The backfill job makes 5 every 5 minutes (one frame with ffmpeg, free). It is working: 38 → 33 between two runs. All will be done in about 40 minutes.
2. The History list drew a video without a poster as `<img src="….mp4">`, which shows a broken/black box. Same in the project "Add from history" picker and the media picker.
3. The Library and the pickers never used the poster even when one existed (`thumbUrl` only for images).

## Fix
- `components/ui/still-thumb.tsx`: poster, else the video's own first frame (`<video preload="metadata" #t=0.1>`), plus a small play mark. Used in History, project picker, media picker.
- `lib/server/gen/assets.ts`: Library/picker videos reuse their generation's poster (no new file).
- Cost: zero (no generation; posters are frames of files we already have).
