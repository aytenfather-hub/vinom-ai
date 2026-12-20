#!/usr/bin/env bash
# Showcase renditions (T5). One master clip or still in → the v2 files lib/showcase.ts reads:
#   <name>-<s>.mp4 (H.264 High, faststart) and <name>-<s>-av1.webm (AV1, SVT) for each short side s,
#   <name>-poster-<w>.webp and .avif for each width w (first frame, or the still itself).
# Usage: renditions.sh <master> <name> <card|wall|free|still> <outdir>
#   card  16:9 clip as delivered      wall  4:5 centre crop (hero wall)
#   free  any aspect (galleries)      still image only (posters, no video)
# Needs ffmpeg with libx264 + libsvtav1, and node with sharp (the app's own dependency) for the stills.
set -euo pipefail
src=$1; name=$2; mode=$3; out=$4
mkdir -p "$out"
here=$(cd "$(dirname "$0")" && pwd)

if [ "$mode" = still ]; then
  node "$here/stills.mjs" "$src" "$out/$name-poster"
  exit 0
fi

crop=""
[ "$mode" = wall ] && crop="crop='trunc(min(iw,ih*4/5)/2)*2':'trunc(min(ih,iw*5/4)/2)*2',"
read -r W H < <(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$src" | tr ',' ' ')
if [ "$mode" = wall ]; then
  if [ $((W * 5)) -gt $((H * 4)) ]; then W=$((H * 4 / 5)); else H=$((W * 5 / 4)); fi
fi
short=$(( (W < H ? W : H) / 2 * 2 ))   # encoders need even sides
sizes="720 1080"
[ "$short" -gt 1300 ] && sizes="$sizes $short"   # the 4K (Topaz) master keeps its own top size

for s in $sizes; do
  [ "$s" -gt "$short" ] && continue
  if [ "$W" -le "$H" ]; then scale="scale=$s:-2:flags=lanczos"; else scale="scale=-2:$s:flags=lanczos"; fi
  if [ "$s" -gt 1080 ]; then rate=14M; elif [ "$s" -gt 720 ]; then rate=8M; else rate=4M; fi
  ffmpeg -loglevel error -y -i "$src" -vf "${crop}${scale},format=yuv420p" -an \
    -c:v libx264 -preset slow -profile:v high -crf 19 -maxrate $rate -bufsize $((${rate%M} * 2))M \
    -movflags +faststart "$out/$name-$s.mp4"
  ffmpeg -loglevel error -y -i "$src" -vf "${crop}${scale},format=yuv420p" -an \
    -c:v libsvtav1 -preset 6 -crf 32 -g 48 "$out/$name-$s-av1.webm" 2>/dev/null
done

# poster = the first frame at full resolution (same crop), then every width
ffmpeg -loglevel error -y -i "$src" -vf "${crop}format=rgb24" -frames:v 1 "$out/$name-frame.png"
node "$here/stills.mjs" "$out/$name-frame.png" "$out/$name-poster"
rm -f "$out/$name-frame.png"
echo "$name: video $(echo $sizes) (short side ≤ $short)"
