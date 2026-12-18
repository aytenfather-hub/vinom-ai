"""Downscale docs/screenshots so they stay light in git: desktop → 720w, mobile → 390w (1x), JPEG q70."""
import sys
from pathlib import Path
from PIL import Image

root = Path(sys.argv[1] if len(sys.argv) > 1 else 'docs/screenshots')
for p in sorted([*root.rglob('*.png'), *root.rglob('*.jpg')]):
    im = Image.open(p).convert('RGB')
    target = 390 if 'mobile' in p.parts else 720
    if im.width <= target and p.suffix == '.jpg':
        continue  # already small
    if im.width > target:
        im = im.resize((target, round(im.height * target / im.width)), Image.LANCZOS)
    # cap very long full-page shots
    max_h = target * 5
    if im.height > max_h:
        im = im.crop((0, 0, im.width, max_h))
    im.save(p.with_suffix('.jpg'), 'JPEG', quality=70, optimize=True, progressive=True)
    if p.suffix == '.png':
        p.unlink()
print('done')
