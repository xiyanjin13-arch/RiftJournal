"""Look for the three stat icons on the verified player's Akari rune header."""
from functools import lru_cache
import cv2 as cv
import numpy as np
from builds import WEB,SLOTS

@lru_cache(96)
def reference(key,side,light):
    path=WEB/'shards'/(key+'.png')
    img=cv.imdecode(np.frombuffer(path.read_bytes(),np.uint8),cv.IMREAD_UNCHANGED)
    alpha=img[:,:,3:4].astype(np.float32)/255
    bg=230 if light else 32
    ref=cv.resize((img[:,:,:3]*alpha+bg*(1-alpha)).astype('uint8'),(side,side),interpolation=cv.INTER_AREA)
    inset=max(1,side//7)
    return ref[inset:-inset,inset:-inset].copy()

def read_shards(im,x,cy,unit):
    if unit<.8:return
    y1,y2=max(0,round(cy-15*unit)),min(im.shape[0],round(cy+15*unit))
    area=im[y1:y2,max(0,round(x+55*unit)):round(x+660*unit)]
    if area.shape[0]<12 or area.shape[1]<67*unit:return
    light=bool(np.median(area)>140)
    keys=sorted(set(k for line in SLOTS for k in line))
    best=None
    for scale in (.94,1.,1.06):
        size=round(16*scale*unit)
        mats=np.array([cv.matchTemplate(area,reference(key,size,light),cv.TM_CCOEFF_NORMED) for key in keys])
        if mats.shape[2]<=int(48*unit):continue
        scores=[];choices=[];margins=[]
        radius=max(1,round(unit*1.4))
        kernel=np.ones((radius*2+1,)*2,dtype=np.uint8)
        width=mats.shape[2]-round(48*unit)
        if width<=0:continue
        for i,line in enumerate(SLOTS):
            off=round(24*unit*i)
            values=np.array([cv.dilate(mats[keys.index(k)],kernel)[:,off:off+width] for k in line])
            rankings=np.sort(values,axis=0)
            choices.append(values.argmax(axis=0))
            scores.append(rankings[-1])
            margins.append(rankings[-1]-rankings[-2])
        strength=np.mean(scores,axis=0)
        y,x0=np.unravel_index(strength.argmax(),strength.shape)
        ids=[row[c[y,x0]] for row,c in zip(SLOTS,choices)]
        fits=[v[y,x0] for v in scores]
        gaps=[v[y,x0] for v in margins]
        if min(fits)<.77 or min(gaps)<.045 or strength[y,x0]<.84:continue
        if best is None or strength[y,x0]>best[0]:best=(strength[y,x0],ids)
    return best[1] if best else None
