"""Build one picture holding all four facings of the Journey walker.

Round 12 QA: Kailia's Journey swapped the walker's picture file every time
she turned (portrait-front/back/left/right). A picture whose file changes
mid-load or mid-decode reports "loading or decoding failed" for a moment,
which an image checker flags. With all four facings in ONE file the
picture's src never changes: turning just slides the sheet.

Each cell has the same shape as the sprite box (1 wide : 1.3 tall) and the
facing is scaled to the full cell height and centred, exactly what the old
`object-fit: contain` did, so she looks the same.

Run:  python3 scripts/make-overworld-sheet.py
Out:  public/characters/{painted/,}{kailia,noel}/overworld-sheet.png
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / 'public' / 'characters'
FACINGS = ['front', 'back', 'left', 'right']  # order = OverworldSprite FACING_INDEX
CELL_H = 360
CELL_W = round(CELL_H / 1.3)

for base in [ROOT / 'painted', ROOT]:
    for who in ['kailia', 'noel']:
        d = base / who
        if not (d / 'portrait-front.png').exists():
            continue
        sheet = Image.new('RGBA', (CELL_W * len(FACINGS), CELL_H), (0, 0, 0, 0))
        for i, f in enumerate(FACINGS):
            im = Image.open(d / f'portrait-{f}.png').convert('RGBA')
            s = min(CELL_H / im.height, CELL_W / im.width)
            im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
            sheet.paste(im, (i * CELL_W + (CELL_W - im.width) // 2, (CELL_H - im.height) // 2), im)
        out = d / 'overworld-sheet.png'
        sheet.save(out, optimize=True)
        print(out.relative_to(ROOT.parent.parent), sheet.size, out.stat().st_size // 1024, 'KB')
