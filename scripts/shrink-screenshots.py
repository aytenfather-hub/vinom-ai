"""Downscale docs/screenshots so they stay light in git: desktop → 960w, mobile → 390w (1x). JPEG q80."""
import sys
from pathlib import Path
from PIL import Image

root = Path(sys.argv[1] if len(sys.argv) > 1 else 'docs/screenshots')
for p in sorted(root.rglob('*.png')):
    im = Image.open(p).convert('RGB')
    target = 390 if 'mobile' in p.parts else 960
    if im.width > target:
        im = im.resize((target, round(im.height * target / im.width)), Image.LANCZOS)
    # cap very long full-page shots
    max_h = target * 6
    if im.height > max_h:
        im = im.crop((0, 0, im.width, max_h))
    im.save(p.with_suffix('.jpg'), 'JPEG', quality=80, optimize=True, progressive=True)
    p.unlink()
print('done')
