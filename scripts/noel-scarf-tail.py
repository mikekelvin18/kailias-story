"""Cut Noel's flying scarf tail out of his own running pictures (Kelvin
2026-12-08: the roll must look like the Noel in the app, whose scarf ends fly
out behind him when he runs). The rolling ball shows these behind it.

    python3 scripts/noel-scarf-tail.py

Reads public/characters/{,painted/}noel/run-1..5.png and writes
.../noel/roll/tail.png: the 5 tails side by side in equal cells, each with its
attach point (where the scarf meets his neck) at the cell's right middle.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CELL = (110, 90)  # cell size in source px (the tails are about 80 x 45)


def purple(a):
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    return (b > g + 25) & (r > g + 5) & (a[..., 3] > 100)


def grow(m, n):
    out = m.copy()
    for _ in range(n):
        o = out.copy()
        o[1:] |= out[:-1]; o[:-1] |= out[1:]; o[:, 1:] |= out[:, :-1]; o[:, :-1] |= out[:, 1:]
        out = o
    return out


def tail(src: Path) -> Image.Image:
    a = np.array(Image.open(src).convert('RGBA'))
    p = purple(a)
    ys, xs = p.nonzero()
    # the body's back edge in the scarf rows: first white fur right of the scarf's start
    white = (a[..., :3].min(axis=2) > 200) & (a[..., 3] > 200)
    # his body's back edge: the first column, right of the scarf's tip, with a
    # run of white fur above the scarf (the scarf itself has white sparkles)
    top = max(0, ys.min() - 25)
    fur = white[top:ys.min()].sum(axis=0)
    body = next(x for x in range(xs.min() + 8, a.shape[1]) if fur[x] >= 6)
    cut = body + 6  # a little under the fur, hidden behind the ball
    keep = grow(p, 3) & (a[..., 3] > 0)
    keep[:, cut:] = False
    keep[: max(0, ys.min() - 4)] = False
    # only the scarf itself (one piece), no stray specks
    seen = np.zeros_like(keep)
    best = None
    for sy, sx in zip(*keep.nonzero()):
        if seen[sy, sx]:
            continue
        comp, stack = [], [(sy, sx)]
        seen[sy, sx] = True
        while stack:
            y, x = stack.pop()
            comp.append((y, x))
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < keep.shape[0] and 0 <= nx < keep.shape[1] and keep[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        if best is None or len(comp) > len(best):
            best = comp
    keep = np.zeros_like(keep)
    for y, x in best:
        keep[y, x] = True
    out = a.copy()
    out[~keep, 3] = 0
    tys, txs = keep.nonzero()
    box = (txs.min(), tys.min(), cut, tys.max() + 1)
    pic = Image.fromarray(out).crop(box)
    # attach point: the middle of the scarf where it goes under his fur
    ay = int(np.mean(keep[:, cut - 6:cut].nonzero()[0])) - box[1]
    cell = Image.new('RGBA', CELL, (0, 0, 0, 0))
    cell.alpha_composite(pic, (CELL[0] - pic.width, CELL[1] // 2 - ay))
    return cell


for folder in ['public/characters/noel', 'public/characters/painted/noel']:
    cells = [tail(ROOT / folder / f'run-{i}.png') for i in range(1, 6)]
    strip = Image.new('RGBA', (CELL[0] * 5, CELL[1]), (0, 0, 0, 0))
    for i, c in enumerate(cells):
        strip.alpha_composite(c, (i * CELL[0], 0))
    strip.save(ROOT / folder / 'roll/tail.png')
    print(folder, 'tail strip', strip.size)
