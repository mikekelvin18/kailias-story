# Cut the talking-mouth sprite sheets the app uses (public/characters/painted/<who>/talk/mouths.png).
# 1. python3 scripts/talk-mouths/kailia-mouths.py   (writes /tmp/ep/k/kailia-talk-0..4.png)
# 2. python3 scripts/talk-mouths/noel-mouths.py     (writes /tmp/ads/mouth/noel-talk-0..4.png)
# 3. python3 scripts/talk-mouths/sheet.py
# Each sheet is 5 mouths stacked top to bottom: closed (between words), then a little open ..
# wide open. When nobody is talking the portrait itself shows. The boxes must match TALK_MOUTHS in components/characters/talkMouths.ts.
from PIL import Image
import os
os.makedirs('/tmp/ep/k', exist_ok=True); os.makedirs('/tmp/ads/mouth', exist_ok=True)
SPEC = {
    'kailia': ((146, 222, 218, 276), [f'/tmp/ep/k/kailia-talk-{i}.png' for i in range(0, 5)]),
    'noel': ((140, 195, 238, 236), [f'/tmp/ads/mouth/noel-talk-{i}.png' for i in range(0, 5)]),
}
for who, (box, files) in SPEC.items():
    w, h = box[2] - box[0], box[3] - box[1]
    sheet = Image.new('RGBA', (w, h * 5), (0, 0, 0, 0))
    for i, f in enumerate(files):
        sheet.paste(Image.open(f).convert('RGBA').crop(box), (0, i * h))
    sheet.save(f'public/characters/painted/{who}/talk/mouths.png')
    print(who, box)
