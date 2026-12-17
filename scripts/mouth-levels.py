# How wide Kailia's and Noel's mouths open while each recorded line plays.
# Reads every clip listed in public/voice/manifest.json (Noel) and
# public/audio/manifest.json (Kailia) and writes public/voice/mouth.json:
#   { "<file as the app plays it>": "0123432100..." }   one digit per 1/20 s,
# 0 = closed between words, 1-4 = a little .. wide open (talk/mouths.png, after its closed mouth).
# Run after recording new lines:  python3 scripts/mouth-levels.py
import json, subprocess, os, sys
import numpy as np
from concurrent.futures import ThreadPoolExecutor
FPS, SR = 20, 16000
def levels(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True).stdout
    a = np.frombuffer(raw, np.float32)
    if not len(a): return ''
    n = SR // FPS
    rms = np.array([np.sqrt(np.mean(a[i:i + n] ** 2)) for i in range(0, len(a), n)])
    top = rms.max() or 1
    x = np.clip(rms / top, 0, 1)
    lv = np.digitize(x, [0.1, 0.25, 0.45, 0.7])   # 0..4
    # a mouth never pops open for a single 1/20 s blip between closed frames
    for i in range(1, len(lv) - 1):
        if lv[i] and not lv[i - 1] and not lv[i + 1]: lv[i] = 1
    # a held vowel still chatters: the third frame in a row at the same open
    # level dips two steps (cartoon talk, never a mouth stuck wide open)
    for i in range(2, len(lv)):
        if lv[i] >= 2 and lv[i] == lv[i - 1] == lv[i - 2]: lv[i] -= 2
    return ''.join(map(str, lv))
jobs = []
noel = json.load(open('public/voice/manifest.json'))
for f in sorted(set(noel.values())): jobs.append((f'/voice/{f}', f'public/voice/{f}'))
kai = json.load(open('public/audio/manifest.json')).get('kailia', {})
for f in sorted(set(kai.values())): jobs.append((f'/audio/{f}', f'public/audio/{f}'))
jobs = [j for j in jobs if os.path.exists(j[1])]
with ThreadPoolExecutor(os.cpu_count() or 4) as ex:
    out = dict(zip([j[0] for j in jobs], ex.map(lambda j: levels(j[1]), jobs)))
json.dump(out, open('public/voice/mouth.json', 'w'), separators=(',', ':'), sort_keys=True)
print(len(out), 'clips,', os.path.getsize('public/voice/mouth.json') // 1024, 'KB')
