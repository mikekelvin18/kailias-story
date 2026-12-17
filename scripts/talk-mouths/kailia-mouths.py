# Kailia talking mouths + blink painted onto her real portrait (like Noel's ad mouths).
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC='/home/user/kailias-story/public/characters/painted/kailia/portrait-front.png'
im=Image.open(SRC).convert('RGBA'); W,H=im.size; S=6
skin=np.array([246,211,180]); line=(52,26,48)
rng=np.random.default_rng(3)
TEX=np.asarray(im)[269:279,148:214]   # clean chin skin (her painted skin is a 2-tone texture)
def skinpatch(box, r, ell=False):
    x0,y0,x1,y1=box; w,h=x1-x0,y1-y0
    t=np.concatenate([TEX,TEX[::-1]],0); t=np.concatenate([t,t[:,::-1]],1)
    p=np.tile(t,(h//t.shape[0]+1,w//t.shape[1]+1,1))[:h,:w].copy(); p[...,3]=255
    m=Image.new('L',(w,h),0); dd=ImageDraw.Draw(m)
    (dd.ellipse if ell else (lambda b,fill: dd.rounded_rectangle(b,r,fill=fill)))((2,2,w-2,h-2),fill=255); m=m.filter(ImageFilter.GaussianBlur(1.2))
    return Image.fromarray(p),m
def mouth(o, base):
    out=base.copy()
    p,m=skinpatch((148,224,216,272),14); out.paste(p,(148,224),m)
    big=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); cx,top=181,240
    if o==0:
        d=ImageDraw.Draw(big); pts=[((cx+u*15)*S,(top+4+5*(1-u*u))*S) for u in np.linspace(-1,1,30)]
        d.line(pts,fill=line+(255,),width=int(3.4*S),joint='curve')
    else:
        hw=15+13*o; h=6+22*o
        m=Image.new('L',big.size,0); dm=ImageDraw.Draw(m); pts=[]
        for u in np.linspace(-1,1,41): pts.append(((cx+u*hw)*S,(top-2+2*(1-u*u))*S))
        for u in np.linspace(1,-1,41): pts.append(((cx+u*hw)*S,(top-2+2*(1-u*u)+h*(1-u*u)**0.6)*S))
        dm.polygon(pts,fill=255); m=m.filter(ImageFilter.GaussianBlur(S*0.5))
        inner=Image.new('RGBA',big.size,(60,22,40,255)); di=ImageDraw.Draw(inner)
        di.ellipse([(cx-hw*0.62)*S,(top+h*0.45)*S,(cx+hw*0.62)*S,(top+h*1.25)*S],fill=(232,118,122,255))
        if o>0.3: di.rectangle([(cx-hw*0.7)*S,(top-3)*S,(cx+hw*0.7)*S,(top+1+2.5*o)*S],fill=(252,250,250,255))
        edge=m.filter(ImageFilter.MaxFilter(int(3.6*S)|1)); ol=Image.new('RGBA',big.size,line+(255,))
        big.paste(ol,(0,0),edge); big.paste(inner,(0,0),m)
    out.alpha_composite(big.resize(im.size,Image.LANCZOS)); return out
def blink(base):
    out=base.copy()
    for (x0,y0,x1,y1) in [(97,175,151,233),(213,175,273,233)]:
        p,m=skinpatch((x0,y0,x1,y1),16,True); out.paste(p,(x0,y0),m)
        big=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); d=ImageDraw.Draw(big); cx=(x0+x1)/2; hw=(x1-x0)/2-2; cy=y0+(y1-y0)*0.55
        pts=[((cx+u*hw)*S,(cy+7*(1-u*u))*S) for u in np.linspace(-1,1,30)]
        d.line(pts,fill=line+(255,),width=int(4.0*S),joint='curve')
        out.alpha_composite(big.resize(im.size,Image.LANCZOS))
    return out
for b in (0,1):
    base=blink(im) if b else im
    for i,o in enumerate([0,0.15,0.4,0.7,1.0]):
        mouth(o,base).save(f'/tmp/ep/k/kailia-talk-{i}{"-blink" if b else ""}.png')
    base.save(f'/tmp/ep/k/kailia-orig{"-blink" if b else ""}.png')
row=Image.new('RGBA',(7*240,240),(120,200,120,255))
fs=[f'/tmp/ep/k/kailia-talk-{i}.png' for i in range(5)]+['/tmp/ep/k/kailia-orig.png','/tmp/ep/k/kailia-talk-2-blink.png']
for i,f in enumerate(fs): row.alpha_composite(Image.open(f).crop((95,165,275,285)).resize((240,160)),(i*240,40))
row.save('/tmp/ep/kmouths.png')
