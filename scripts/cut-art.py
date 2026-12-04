"""Cut Kelvin's pictures painted on a white page out into see-through sprites.

    python3 scripts/cut-art.py SHEET.png OUT_PREFIX --keep N [--height H]

Takes away the white page (only white that touches the page edge, so white
dresses, eyes and bellies stay), softens the edge, drops small loose bits
(confetti, sparkles) and the floor shadow, and saves the N biggest figures
left to right as OUT_PREFIX-1.png, OUT_PREFIX-2.png, ... Each figure is
trimmed to its own box; with --height every figure of the sheet is scaled by
the same amount, so the tallest is H pixels tall and a walk cycle keeps one
size. Needs Python 3 with Pillow and numpy.
"""
import argparse
from collections import deque

import numpy as np
from PIL import Image


def flood(mask: np.ndarray, seeds) -> np.ndarray:
    h, w = mask.shape
    out = np.zeros_like(mask)
    q = deque()
    for y, x in seeds:
        if mask[y, x] and not out[y, x]:
            out[y, x] = True
            q.append((y, x))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not out[ny, nx]:
                out[ny, nx] = True
                q.append((ny, nx))
    return out


def components(mask: np.ndarray):
    """Connected areas of `mask` as (size, ys, xs), biggest first."""
    h, w = mask.shape
    seen = np.zeros_like(mask)
    found = []
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        q = deque([(y0, x0)])
        ys, xs = [], []
        while q:
            y, x = q.popleft()
            ys.append(y); xs.append(x)
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        found.append((len(ys), np.array(ys), np.array(xs)))
    found.sort(key=lambda c: -c[0])
    return found


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('sheet')
    ap.add_argument('out')
    ap.add_argument('--keep', type=int, default=1)
    ap.add_argument('--height', type=int, default=0)
    ap.add_argument('--white', type=int, default=228, help='brightest channel floor for "page white"')
    a = ap.parse_args()

    img = np.asarray(Image.open(a.sheet).convert('RGB')).astype(np.int16)
    h, w, _ = img.shape
    lo, hi = img.min(axis=2), img.max(axis=2)
    paper = (lo >= a.white) & ((hi - lo) <= 24)
    seeds = [(0, x) for x in range(w)] + [(h - 1, x) for x in range(w)] + [(y, 0) for y in range(h)] + [(y, w - 1) for y in range(h)]
    bg = flood(paper, seeds)
    fg = ~bg

    # soft edge: the pale rim pixels next to the page fade with how white they are
    alpha = np.where(fg, 255, 0).astype(np.float32)
    rim = fg & (np.roll(bg, 1, 0) | np.roll(bg, -1, 0) | np.roll(bg, 1, 1) | np.roll(bg, -1, 1))
    pale = np.clip((255 - lo) / (255 - 170), 0, 1) * 255
    alpha[rim] = np.minimum(alpha[rim], pale[rim])

    comps = components(fg)
    biggest = comps[0][0]
    # figures are big; confetti, sparkles and the floor shadow are small or
    # thin and pale: keep the N biggest that are at least 15% of the biggest
    figs = [c for c in comps if c[0] >= biggest * 0.15][: a.keep]
    figs.sort(key=lambda c: c[2].mean())
    boxes = [(ys.min(), ys.max() + 1, xs.min(), xs.max() + 1) for _, ys, xs in figs]
    scale = a.height / max(b[1] - b[0] for b in boxes) if a.height else 1.0
    rgba = np.dstack([img.astype(np.uint8), alpha.astype(np.uint8)])
    for i, ((size, ys, xs), (y0, y1, x0, x1)) in enumerate(zip(figs, boxes), 1):
        own = np.zeros((h, w), bool)
        own[ys, xs] = True
        cut = rgba.copy()
        cut[..., 3] = np.where(own, cut[..., 3], 0)
        pic = Image.fromarray(cut[y0:y1, x0:x1], 'RGBA')
        if scale != 1.0:
            pic = pic.resize((max(1, round(pic.width * scale)), max(1, round(pic.height * scale))), Image.LANCZOS)
        pic.save(f'{a.out}-{i}.png', optimize=True)
        print(f'{a.out}-{i}.png', pic.size, f'{size} px')


if __name__ == '__main__':
    main()
