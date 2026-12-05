"""Noel's cheer picture without the cape (Kelvin 2026-12-04: the new art must
match the app, and in the app Noel wears only his scarf).

    python3 scripts/noel-no-cape.py cheer-cut.png out.png

Takes away the purple cape behind his body (everything purple below the
scarf, and at his sides) and the cape's own outer outline, keeping the scarf,
the star and his outlines. Numbers are for the cut-out made by cut-art.py
from Kelvin's celebration sheet (782 x 920)."""
import sys
from collections import deque
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGBA')).astype(np.int16)
h, w, _ = im.shape
r, g, b, a = (im[..., i] for i in range(4))
mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b)
sat = (mx - mn) / np.maximum(mx, 1)
purple = (b > r) & (b > g + 15) & (sat > 0.22) & (a > 0)
yy, xx = np.mgrid[0:h, 0:w]
k = h / 920
scarf = (yy < 545 * k) & (xx > 215 * k) & (xx < 560 * k)
cape = purple & (yy > 500 * k) & ~scarf
# the cape's soft painted edge: pale purple-grey pixels touching it
grow = cape.copy()
for _ in range(3):
    grow = grow | np.roll(grow, 1, 0) | np.roll(grow, -1, 0) | np.roll(grow, 1, 1) | np.roll(grow, -1, 1)
soft = grow & (b >= r) & (sat > 0.08) & ~scarf & (yy > 480 * k)
cape |= soft
# the cape's outer outline: dark pixels near the cape that also touch the page
bg = a < 10
near_bg = bg.copy()
for _ in range(7):
    near_bg = near_bg | np.roll(near_bg, 1, 0) | np.roll(near_bg, -1, 0) | np.roll(near_bg, 1, 1) | np.roll(near_bg, -1, 1)
near_cape = cape.copy()
for _ in range(7):
    near_cape = near_cape | np.roll(near_cape, 1, 0) | np.roll(near_cape, -1, 0) | np.roll(near_cape, 1, 1) | np.roll(near_cape, -1, 1)
outline = near_cape & near_bg & (mx < 120) & ~scarf & ~cape
out = im.copy()
out[..., 3] = np.where(cape | outline, 0, a)
# keep only the biggest piece (Noel), dropping any cape scraps left floating
fg = out[..., 3] > 20
seen = np.zeros_like(fg); best = None
for y0, x0 in zip(*np.nonzero(fg)):
    if seen[y0, x0]: continue
    q = deque([(y0, x0)]); seen[y0, x0] = True; pts = []
    while q:
        y, x = q.popleft(); pts.append((y, x))
        for ny, nx in ((y-1, x), (y+1, x), (y, x-1), (y, x+1)):
            if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True; q.append((ny, nx))
    if best is None or len(pts) > len(best): best = pts
keep = np.zeros_like(fg)
ys, xs = zip(*best); keep[list(ys), list(xs)] = True
# soft see-through rim pixels next to Noel stay
near = keep.copy()
for _ in range(2):
    near = near | np.roll(near, 1, 0) | np.roll(near, -1, 0) | np.roll(near, 1, 1) | np.roll(near, -1, 1)
out[..., 3] = np.where(near, out[..., 3], 0)
# holes the cape left INSIDE him (where the scarf ties tucked under the star)
# are filled from the fur around them, never left see-through
clear = out[..., 3] < 10
outside = np.zeros_like(clear)
q = deque()
for y in range(h):
    for x in (0, w - 1):
        if clear[y, x] and not outside[y, x]: outside[y, x] = True; q.append((y, x))
for x in range(w):
    for y in (0, h - 1):
        if clear[y, x] and not outside[y, x]: outside[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for ny, nx in ((y-1, x), (y+1, x), (y, x-1), (y, x+1)):
        if 0 <= ny < h and 0 <= nx < w and clear[ny, nx] and not outside[ny, nx]:
            outside[ny, nx] = True; q.append((ny, nx))
hole = clear & ~outside
rgb = out[..., :3].astype(float)
known = ~hole & ~clear
for _ in range(60):
    if not hole.any(): break
    acc = np.zeros_like(rgb); cnt = np.zeros((h, w))
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        kk = np.roll(known, (dy, dx), (0, 1)); cc = np.roll(rgb, (dy, dx), (0, 1))
        acc += cc * kk[..., None]; cnt += kk
    fill = hole & (cnt > 0)
    rgb[fill] = acc[fill] / cnt[fill][:, None]
    known = known | fill; hole = hole & ~fill
out[..., :3] = rgb.astype(np.int16)
out[..., 3] = np.where(clear & ~outside, 255, out[..., 3])
pic = Image.fromarray(out.astype(np.uint8), 'RGBA')
pic = pic.crop(pic.getbbox())
pic.save(dst, optimize=True)
print(dst, pic.size)
