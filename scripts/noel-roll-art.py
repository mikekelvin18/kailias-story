"""Cut Kelvin's Noel roll sheet (2026-12-08, 8 poses in 2 rows of 4) into the
pictures RollingNoel plays.

    python3 scripts/noel-roll-art.py SHEET.png

Top row: ready, squat, tuck, ball. Bottom row: ball-front, sit, getup, tada.
Writes public/characters/noel/roll/<pose>.png and the brush-painted copies in
public/characters/painted/noel/roll/. Every pose keeps the sheet's scale
(lib/noelRoll.ts lists each picture's height in sheet pixels). The two ball
pictures are padded to a square centred on the ball's middle (the ears stick
out on top), so turning the picture turns the ball around its own centre;
the ball fills BALL_FILL of the square.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
NAMES = [['ready', 'squat', 'tuck', 'ball'], ['ball-front', 'sit', 'getup', 'tada']]
BALL_FILL = 0.8  # the ball's width as a share of its square picture (lib/noelRoll.ts)


def ball_square(im: Image.Image) -> Image.Image:
    a = np.array(im)[:, :, 3] > 128
    rows = [r.nonzero()[0] for r in a]
    y0 = max(range(len(rows)), key=lambda y: (rows[y][-1] - rows[y][0]) if len(rows[y]) else -1)
    d = rows[y0][-1] - rows[y0][0] + 1            # widest row = the ball's width
    cx = (rows[y0][0] + rows[y0][-1]) / 2
    bottom = max(y for y, r in enumerate(rows) if len(r))
    cy = bottom + 1 - d / 2                       # middle of the round body
    # the sheet's grey ground shadow would turn with the ball: keep only the
    # round body below its middle (the ears above stay)
    arr = np.array(im)
    yy, xx = np.mgrid[0:arr.shape[0], 0:arr.shape[1]]
    outside = ((xx - cx) ** 2 + (yy - cy) ** 2 > (d / 2 + 1.5) ** 2) & (yy > cy)
    arr[outside, 3] = 0
    im = Image.fromarray(arr)
    side = round(d / BALL_FILL)
    out = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    out.alpha_composite(im, (round(side / 2 - cx - 0.5), round(side / 2 - cy)))
    return out, d


def drop_ground_shadow(im: Image.Image) -> Image.Image:
    """Take off the pale oval the sheet paints under his feet (Kelvin
    2026-12-09: "white round thing under him"). Pale pixels in the bottom band
    that touch the outside are removed; his white fur sits inside the dark
    outline, so the outside never reaches it. Then trim the empty rows."""
    arr = np.array(im)
    h = arr.shape[0]
    rgb = arr[:, :, :3].astype(int)
    pale = (arr[:, :, 3] > 0) & (rgb.min(axis=2) > 120)
    band = np.zeros_like(pale)
    band[int(h * 0.8):] = True
    reach = (arr[:, :, 3] == 0) & band
    can = (pale | (arr[:, :, 3] == 0)) & band
    while True:
        grow = reach.copy()
        grow[1:] |= reach[:-1]; grow[:-1] |= reach[1:]
        grow[:, 1:] |= reach[:, :-1]; grow[:, :-1] |= reach[:, 1:]
        grow &= can
        if (grow == reach).all():
            break
        reach = grow
    arr[reach & pale, 3] = 0
    # soft see-through rim left around the removed oval
    rim = (arr[:, :, 3] < 200) & (rgb.min(axis=2) > 120) & band
    arr[rim, 3] = 0
    out = Image.fromarray(arr)
    return out.crop(out.getbbox())


def main(sheet: str):
    im = Image.open(sheet).convert('RGB')
    w, h = im.size
    raw = ROOT / 'public/characters/noel/roll'
    painted = ROOT / 'public/characters/painted/noel/roll'
    raw.mkdir(parents=True, exist_ok=True)
    painted.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for r, names in enumerate(NAMES):
            half = im.crop((0, r * h * 0.48, w, h if r else h * 0.48))
            src = f'{tmp}/row{r}.png'
            half.save(src)
            subprocess.run([sys.executable, str(ROOT / 'scripts/cut-art.py'), src, f'{tmp}/r{r}', '--keep', '4'], check=True)
            for i, name in enumerate(names):
                pic = Image.open(f'{tmp}/r{r}-{i + 1}.png').convert('RGBA')
                if name.startswith('ball'):
                    pic, d = ball_square(pic)
                    print(f'{name}: ball {d}px wide in a {pic.width}px square')
                else:
                    pic = drop_ground_shadow(pic)
                    print(f'{name}: {pic.width}x{pic.height}')
                pic.save(raw / f'{name}.png')
                subprocess.run([sys.executable, str(ROOT / 'scripts/paint-art.py'), str(raw / f'{name}.png'), str(painted / f'{name}.png')], check=True)


if __name__ == '__main__':
    main(sys.argv[1])
