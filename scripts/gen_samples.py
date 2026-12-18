"""
Generates royalty-free demo media into public/samples/ (procedural art — no third-party content).
  images/  : JPG stills in several aspect ratios
  videos/  : short H.264 MP4 loops (+ poster JPG)
  audio/   : short MP3 clips (synthesized)
Run: python3 -I scripts/gen_samples.py
"""
import json, math, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'samples')
for d in ('images', 'videos', 'audio'):
    os.makedirs(os.path.join(ROOT, d), exist_ok=True)

PALETTES = {
    'dusk':   [(20, 12, 40), (120, 40, 90), (255, 120, 80), (255, 210, 140)],
    'ocean':  [(4, 20, 30), (10, 70, 90), (40, 170, 170), (220, 250, 240)],
    'forest': [(8, 20, 14), (30, 70, 40), (120, 160, 80), (240, 230, 170)],
    'desert': [(40, 20, 10), (150, 80, 40), (230, 160, 90), (255, 235, 190)],
    'rose':   [(30, 8, 20), (140, 30, 70), (240, 110, 130), (255, 220, 220)],
    'mono':   [(10, 10, 12), (60, 60, 66), (160, 156, 150), (245, 240, 230)],
    'gold':   [(18, 12, 4), (100, 60, 10), (220, 160, 40), (255, 240, 190)],
    'ember':  [(11, 10, 15), (90, 20, 10), (255, 74, 28), (255, 200, 150)],
    'glacier':[(10, 16, 28), (60, 90, 120), (170, 200, 220), (245, 250, 255)],
    'jungle': [(4, 16, 12), (20, 80, 60), (200, 120, 40), (250, 220, 120)],
}

rng_global = np.random.default_rng(7)


def ramp(t, pal):
    """map t in [0,1] to palette color (H,W,3)"""
    pal = np.array(pal, dtype=np.float32)
    n = len(pal) - 1
    t = np.clip(t, 0, 1) * n
    i = np.minimum(t.astype(int), n - 1)
    f = (t - i)[..., None]
    return pal[i] * (1 - f) + pal[i + 1] * f


def value_noise(h, w, scale, rng):
    gh, gw = int(h / scale) + 3, int(w / scale) + 3
    grid = rng.random((gh, gw)).astype(np.float32)
    ys = np.linspace(0, h / scale, h, endpoint=False)
    xs = np.linspace(0, w / scale, w, endpoint=False)
    y0 = ys.astype(int); x0 = xs.astype(int)
    fy = ys - y0; fx = xs - x0
    fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    a = grid[y0][:, x0]; b = grid[y0][:, x0 + 1]
    c = grid[y0 + 1][:, x0]; d = grid[y0 + 1][:, x0 + 1]
    top = a * (1 - fx) + b * fx
    bot = c * (1 - fx) + d * fx
    return top * (1 - fy[:, None]) + bot * fy[:, None]


def fbm(h, w, base, rng, octaves=5):
    out = np.zeros((h, w), np.float32); amp = 0.5; s = base
    for _ in range(octaves):
        out += amp * value_noise(h, w, s, rng); amp *= 0.5; s = max(2, s / 2)
    return out


def art_fluid(h, w, pal, rng, t=0.0):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    n1 = fbm(h, w, max(h, w) / 3, rng)
    n2 = fbm(h, w, max(h, w) / 4, rng)
    wx = xx / w + 0.35 * n1 + 0.08 * math.sin(t)
    wy = yy / h + 0.35 * n2 + 0.08 * math.cos(t)
    v = 0.5 + 0.5 * np.sin(6.0 * wx + 4.0 * wy + 3 * n1 + t)
    v = 0.65 * v + 0.35 * n2
    return ramp(v, pal)


def art_landscape(h, w, pal, rng, t=0.0):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    sky = ramp(1 - yy / h * 0.9, [pal[3], pal[2], pal[1]])
    # sun
    sx, sy, sr = w * (0.3 + 0.4 * rng.random()), h * 0.42, min(h, w) * 0.11
    d = np.sqrt((xx - sx) ** 2 + (yy - sy) ** 2)
    glow = np.clip(1 - d / (sr * 4), 0, 1) ** 2
    sky = sky + glow[..., None] * np.array(pal[3], np.float32) * 0.6
    sky[d < sr] = np.array(pal[3], np.float32)
    img = sky
    layers = 5
    for k in range(layers):
        rowscale = w / (2 + k * 1.5)
        ridge = fbm(1, w, rowscale, rng, 4)[0]
        base = h * (0.45 + 0.1 * k) + (ridge - 0.5) * h * (0.35 - 0.05 * k)
        shift = int(t * (k + 1) * 6) % w
        base = np.roll(base, shift)
        mask = yy > base[None, :]
        col = np.array(pal[0], np.float32) * (0.6 + 0.4 * (1 - k / layers)) + np.array(pal[1], np.float32) * (0.4 * (1 - k / layers))
        haze = 1 - k / layers
        col = col * (1 - haze * 0.5) + np.array(pal[2], np.float32) * haze * 0.35
        img = np.where(mask[..., None], col, img)
    return np.clip(img, 0, 255)


def art_planet(h, w, pal, rng, t=0.0):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    bg = np.zeros((h, w, 3), np.float32) + np.array(pal[0], np.float32) * 0.6
    stars = (rng.random((h, w)) > 0.9985).astype(np.float32)
    bg += stars[..., None] * 230
    cx, cy, r = w * 0.55, h * 0.55, min(h, w) * 0.33
    dx, dy = (xx - cx) / r, (yy - cy) / r
    d2 = dx * dx + dy * dy
    inside = d2 < 1
    z = np.sqrt(np.clip(1 - d2, 0, 1))
    bands = 0.5 + 0.5 * np.sin(dy * 9 + 2.0 * fbm(h, w, r / 2, rng, 3) * 3 + t)
    shade = np.clip(0.2 + 0.9 * (dx * -0.5 + dy * -0.4 + z * 0.8), 0, 1)
    col = ramp(bands * 0.8 + 0.1, pal) * shade[..., None]
    img = np.where(inside[..., None], col, bg)
    atm = np.clip(1 - np.abs(np.sqrt(d2) - 1) * 8, 0, 1) ** 2
    img += atm[..., None] * np.array(pal[2], np.float32) * 0.5
    return np.clip(img, 0, 255)


def art_dunes(h, w, pal, rng, t=0.0):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    n = fbm(h, w, w / 3, rng, 4)
    ridges = np.sin((xx / w * 3 + yy / h * 8 + n * 3 + t * 0.3) * math.pi)
    light = 0.5 + 0.5 * ridges
    v = 0.25 + 0.6 * light * (0.4 + 0.6 * yy / h)
    sky_mask = yy < h * (0.28 + 0.06 * np.sin(xx / w * 5))
    img = ramp(v, pal)
    sky = ramp(0.75 + 0.25 * (1 - yy / h), pal)
    return np.where(sky_mask[..., None], sky, img)


def art_bokeh(h, w, pal, rng, t=0.0):
    img = Image.new('RGB', (w, h), tuple(int(c * 0.5) for c in pal[0]))
    from PIL import ImageDraw
    layer = Image.new('RGB', (w, h), (0, 0, 0))
    dr = ImageDraw.Draw(layer)
    r2 = np.random.default_rng(int(rng.integers(0, 1e9)))
    for _ in range(70):
        x = r2.random() * w + math.sin(t + _) * 12; y = r2.random() * h + math.cos(t * 0.7 + _) * 8
        rr = r2.random() * min(w, h) * 0.09 + 6
        c = pal[1 + int(r2.random() * 3)]
        a = 0.35 + 0.5 * r2.random()
        dr.ellipse([x - rr, y - rr, x + rr, y + rr], fill=tuple(int(v * a) for v in c))
    layer = layer.filter(ImageFilter.GaussianBlur(radius=min(w, h) / 90))
    arr = np.asarray(img, np.float32) + np.asarray(layer, np.float32)
    return np.clip(arr, 0, 255)


ARTS = [art_landscape, art_fluid, art_planet, art_dunes, art_bokeh]


def finish(arr, rng):
    arr = np.clip(arr, 0, 255)
    # grain + vignette for a photographic finish
    h, w, _ = arr.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    vig = 1 - 0.35 * (((xx / w - 0.5) ** 2 + (yy / h - 0.5) ** 2) * 2)
    arr = arr * vig[..., None]
    arr += (rng.random((h, w, 1)) - 0.5) * 10
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


SIZES = {'1:1': (1024, 1024), '4:5': (820, 1024), '9:16': (576, 1024), '16:9': (1024, 576), '21:9': (1024, 440), '3:2': (1024, 682), '2:3': (682, 1024)}
manifest = {'images': [], 'videos': [], 'audio': []}

plan = ['1:1'] * 8 + ['4:5'] * 4 + ['9:16'] * 4 + ['16:9'] * 6 + ['21:9'] * 2 + ['3:2', '2:3']
pal_names = list(PALETTES)
for i, ratio in enumerate(plan):
    rng = np.random.default_rng(1000 + i)
    w, h = SIZES[ratio]
    pal_name = pal_names[i % len(pal_names)]
    art = ARTS[i % len(ARTS)]
    img = finish(art(h, w, PALETTES[pal_name], rng), rng)
    name = f'img-{i + 1:02d}.jpg'
    img.save(os.path.join(ROOT, 'images', name), quality=80, optimize=True, progressive=True)
    manifest['images'].append({'file': f'/samples/images/{name}', 'ratio': ratio, 'width': w, 'height': h, 'palette': pal_name, 'art': art.__name__[4:]})
    print('image', name, ratio)

# ---- videos: render frames then encode with ffmpeg
VIDS = [('16:9', 640, 360), ('9:16', 360, 640), ('1:1', 480, 480), ('16:9', 640, 360), ('9:16', 360, 640), ('16:9', 640, 360), ('1:1', 480, 480), ('4:5', 432, 540)]
FPS, SECS = 24, 4
for i, (ratio, w, h) in enumerate(VIDS):
    pal_name = pal_names[(i * 3) % len(pal_names)]
    art = [art_fluid, art_landscape, art_planet, art_dunes, art_bokeh][i % 5]
    with tempfile.TemporaryDirectory() as td:
        for f in range(FPS * SECS):
            t = f / (FPS * SECS) * 2 * math.pi
            rng = np.random.default_rng(5000 + i)  # same seed each frame => coherent motion via t
            arr = art(h, w, PALETTES[pal_name], rng, t)
            finish(arr, np.random.default_rng(f)).save(os.path.join(td, f'{f:04d}.png'))
        name = f'vid-{i + 1:02d}'
        out = os.path.join(ROOT, 'videos', name + '.mp4')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(td, '%04d.png'),
                        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', '-preset', 'slow', '-movflags', '+faststart', '-an', out], check=True)
        Image.open(os.path.join(td, '0000.png')).convert('RGB').save(os.path.join(ROOT, 'videos', name + '.jpg'), quality=72)
    manifest['videos'].append({'file': f'/samples/videos/{name}.mp4', 'poster': f'/samples/videos/{name}.jpg', 'ratio': ratio, 'width': w, 'height': h, 'duration': SECS})
    print('video', name)

# ---- audio: synthesized clips
AUD = [
    ('voice-sample', "aevalsrc='0.4*sin(2*PI*(180+40*sin(2*PI*3*t))*t)*(0.5+0.5*sin(2*PI*4*t))':s=44100:d=4"),
    ('music-ambient', "aevalsrc='0.18*sin(2*PI*220*t)+0.14*sin(2*PI*277.18*t)+0.12*sin(2*PI*329.63*t)+0.06*sin(2*PI*110*t)*(0.5+0.5*sin(2*PI*0.5*t))':s=44100:d=8"),
    ('music-beat', "aevalsrc='0.5*sin(2*PI*60*t)*exp(-12*mod(t,0.5))+0.15*sin(2*PI*440*t)*exp(-20*mod(t+0.25,0.5))':s=44100:d=8"),
    ('sfx-whoosh', "anoisesrc=d=2:c=pink:a=0.5,afade=t=in:d=0.8,afade=t=out:st=1.0:d=1.0"),
    ('sfx-impact', "aevalsrc='0.9*sin(2*PI*50*t)*exp(-6*t)':s=44100:d=2"),
    ('music-arabic', "aevalsrc='0.2*sin(2*PI*293.66*t)+0.15*sin(2*PI*(311.13+2*sin(2*PI*5*t))*t)*(0.5+0.5*sin(2*PI*1*t))+0.4*sin(2*PI*70*t)*exp(-10*mod(t,0.75))':s=44100:d=8"),
]
for name, src in AUD:
    out = os.path.join(ROOT, 'audio', name + '.mp3')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', src, '-ac', '1', '-b:a', '96k', out], check=True)
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out], capture_output=True, text=True).stdout.strip() or 0)
    manifest['audio'].append({'file': f'/samples/audio/{name}.mp3', 'name': name, 'duration': round(dur, 2)})
    print('audio', name)

with open(os.path.join(ROOT, 'manifest.json'), 'w') as f:
    json.dump(manifest, f, indent=1)
print('done')
