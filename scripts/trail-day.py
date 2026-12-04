"""Kelvin's Trail parallax sheet (2026-12-04) -> public/art/trail/{far,mid,near}.webp

    python3 scripts/trail-day.py SHEET.png

Slices the three painted bands (sky and hills / trees / meadow path), turns
the starry evening sky into the Trail's sunny day sky (Kelvin: the new art
must match the app; the Trail is a daytime walk), and saves each band next to
its own mirror image so it repeats sideways with no seam."""
import sys
import numpy as np
from PIL import Image, ImageOps, ImageFilter

src = Image.open(sys.argv[1]).convert('RGB')
W = src.width
BANDS = {'far': (0, 432), 'mid': (441, 879), 'near': (888, 1280)}


def day_sky(band: Image.Image) -> Image.Image:
    a = np.asarray(band).astype(float) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # stars and sparkles: small warm-yellow or bright dots -> painted over
    # with the blurred sky around them
    # the evening sky is all cool colours, so any warm pixel is a star or its glow
    star = (r > b + 0.04) | (((r + g + b) / 3 > 0.9) & (g > b - 0.02))
    m = Image.fromarray((star * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3))
    # what is under a star: the sky around it (stars are small, so a wide
    # median from the cool pixels only is the plain sky there)
    cool = band.copy()
    cool_np = np.asarray(cool).copy()
    cool_np[star] = (np.asarray(band.filter(ImageFilter.GaussianBlur(14)))[star])
    smooth = Image.fromarray(cool_np).filter(ImageFilter.MedianFilter(21))
    band = Image.composite(smooth, band, m)
    hsv = np.asarray(band.convert('HSV')).astype(float)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    # evening lavender/blue (hue ~165-200 of 255) -> the Trail's day blue
    # (~140 of 255, #6CC8F5); clouds (low saturation) stay white, a little brighter
    sky = (h > 140) & (h < 215)
    h = np.where(sky, 138 + (h - 175) * 0.25, h)
    # the far hills (the darker, more coloured shapes in the lower half) go
    # the soft green-blue of the Trail's own far hills
    rows = np.arange(h.shape[0])[:, None] / h.shape[0]
    hill = sky & (rows > 0.42) & (v < 205) & (s > 40)
    h = np.where(hill, 112, h)
    s = np.where(hill, s * 0.9, s)
    s = np.where(sky, np.clip(s * 1.15, 0, 200), s)
    v = np.clip(v * 1.12 + 10, 0, 255)
    out = Image.fromarray(np.dstack([h, s, v]).astype(np.uint8), 'HSV').convert('RGB')
    # last traces of star glow (pinkish now): cover with the day sky around them
    o = np.asarray(out).astype(float)
    pale = (o[..., 0] > o[..., 1] - 14) & (np.arange(o.shape[0])[:, None] / o.shape[0] < 0.8)
    # only SMALL pale spots (glows); big pale areas are clouds and stay
    pm = Image.fromarray((pale * 255).astype(np.uint8))
    big = np.asarray(pm.filter(ImageFilter.MinFilter(41)).filter(ImageFilter.MaxFilter(41))) > 0
    warm = pale & ~big
    m2 = Image.fromarray((warm * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(4))
    o2 = o.copy(); o2[warm] = np.asarray(out.filter(ImageFilter.GaussianBlur(18))).astype(float)[warm]
    calm = Image.fromarray(o2.astype(np.uint8)).filter(ImageFilter.MedianFilter(25))
    return Image.composite(calm, out, m2)


for name, (y0, y1) in BANDS.items():
    b = src.crop((0, y0, W, y1))
    if name == 'far':
        b = day_sky(b)
    tile = Image.new('RGB', (W * 2, b.height))
    tile.paste(b, (0, 0)); tile.paste(ImageOps.mirror(b), (W, 0))
    hh = 192 if name == 'near' else 216
    tile = tile.resize((round(tile.width * hh / tile.height), hh), Image.LANCZOS)
    tile.save(f'public/art/trail/{name}.webp', quality=82, method=6)
    print(name, tile.size)
