# Noel talking mouths painted onto his real portrait (5 openness levels, 0 = original art).
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC='./public/characters/painted/noel/portrait-front.png'
im=Image.open(SRC).convert('RGBA'); a=np.asarray(im).astype(int)
fur=np.array([242,234,231]); print('fur',fur)
lc=(84,74,82)
S=6
def mouth(o):
    if o==0: return im.copy()
    out=im.copy()
    # cover the smile with fur (keep the little line under the nose)
    W,H=im.size; big=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); d=ImageDraw.Draw(big)
    rng=np.random.default_rng(1)
    patch=np.zeros((30,98,4),np.uint8); patch[...,:3]=np.clip(fur+rng.normal(0,1.2,(30,98,3)),0,255); patch[...,3]=255
    pm=Image.new('L',(98,30),0); ImageDraw.Draw(pm).rounded_rectangle((4,3,94,27),11,fill=255); pm=pm.filter(ImageFilter.GaussianBlur(2))
    out.paste(Image.fromarray(patch),(140,199),pm)
    cx,top=188,206; hw=17+5*o; h=5+19*o
    m=Image.new('L',big.size,0); dm=ImageDraw.Draw(m); pts=[]
    for k in range(41):
        u=-1+k/20; pts.append(((cx+u*hw)*S,(top-2+3*(1-u*u))*S))
    for k in range(41):
        u=1-k/20; pts.append(((cx+u*hw)*S,(top-2+3*(1-u*u)+h*(1-u*u)**0.6)*S))
    dm.polygon(pts,fill=255); m=m.filter(ImageFilter.GaussianBlur(S*0.6))
    inner=Image.new('RGBA',big.size,(70,30,36,255))
    # tongue
    tg=Image.new('RGBA',big.size,(0,0,0,0)); ImageDraw.Draw(tg).ellipse([(cx-hw*0.6)*S,(top+h*0.5)*S,(cx+hw*0.6)*S,(top+h*1.3)*S],fill=(226,112,124,255))
    inner.alpha_composite(tg)
    big.paste(inner,(0,0),m)
    # outline
    edge=m.filter(ImageFilter.MaxFilter(int(1.6*S)|1)); ol=Image.new('RGBA',big.size,lc+(255,))
    big2=Image.new('RGBA',big.size,(0,0,0,0)); big2.paste(ol,(0,0),edge); big2.alpha_composite(big)
    small=big2.resize(im.size,Image.LANCZOS)
    out.alpha_composite(small)
    # stem line from nose down to the mouth
    d2=ImageDraw.Draw(out); d2.line([(188,199),(188,top-1)],fill=lc+(255,),width=2)
    return out
for i,o in enumerate([0,0.12,0.4,0.7,1.0]):
    mouth(o).save(f'/tmp/ads/mouth/noel-talk-{i}.png')
row=Image.new('RGBA',(5*240,180),(200,230,200,255))
for i in range(5): row.alpha_composite(Image.open(f'/tmp/ads/mouth/noel-talk-{i}.png').crop((128,170,248,260)).resize((240,180)),(i*240,0))
row.save('/tmp/ads/fr/mouths.png')
