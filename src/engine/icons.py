"""Riot icon lookup using masked, color-normalized patch correlation and local alignment."""
from pathlib import Path
from functools import lru_cache
import json, os
os.environ["OPENBLAS_NUM_THREADS"]="1"
import numpy as np
import cv2 as cv
ROOT=Path(__file__).resolve().parents[1]
CAT=json.loads((ROOT/'web'/'catalog.json').read_text('utf-8'))
SIZE=10
def encode(raw,mask):
    a=np.array(raw,dtype='f').reshape(-1,SIZE*SIZE,3)[:,mask.ravel(),:]
    col=a.mean(axis=1,keepdims=True)
    centered=a-col
    centered+=.64*(col-col.mean(axis=2,keepdims=True))
    x=centered.reshape(len(a),-1)
    return x/np.maximum(np.linalg.norm(x,axis=1,keepdims=True),.01)

class IconBank:
    def __init__(self):
        ref=cv.imdecode(np.frombuffer((ROOT/'web'/'icons.png').read_bytes(),np.uint8),cv.IMREAD_UNCHANGED)
        self.groups={}
        for kind in ['champion','item','rune','style','spell','minor']:
            db=CAT[dict(rune='runes',style='runes',minor='runes').get(kind,kind+'s')]
            mask=np.ones((SIZE,SIZE),dtype=bool)
            yy,xx=np.mgrid[:SIZE,:SIZE]
            if kind=='champion': mask=(((xx-4.5)**2+(yy-4.5)**2)<22)&((xx<5)|(yy<5))
            if kind in ('rune','style','minor'):mask=(xx-4.5)**2+(yy-4.5)**2<24
            if kind in ('item','spell'):mask=((xx-4.5)**2+(yy-4.5)**2<33)
            variants=[]
            keys=[]
            for id,row in db.items():
                if 'slot' in row and (kind=='rune' and row['slot']!=0 or kind=='style' and row['slot']!=-1 or kind=='minor' and row['slot']<1):continue
                i=row['i']
                x,y=(i%CAT['cols'])*48,(i//CAT['cols'])*48
                icon=ref[y:y+48,x:x+48]
                a=icon[:,:,3:4].astype('f')/255
                bg=[26,222] if kind in ('rune','style','minor') else [25]
                for color in bg:
                    blended=(icon[:,:,:3]*a+color*(1.-a)).astype('uint8')
                    margins=[0,3,5] if kind=='champion' else ([0,3] if kind in ('rune','style','minor') else [0])
                    for edge in margins:
                        small=cv.resize(blended[edge:48-edge,edge:48-edge],(SIZE,SIZE),interpolation=cv.INTER_AREA)
                        if float(small.std())<5:continue
                        variants.append(small)
                        keys.append(row.get('canonical',id))
            self.groups[kind]=(mask,encode(variants,mask),keys)

    def scores(self,im,kind,slots,spread=1.0):
        mask,refs,keys=self.groups[kind]
        candidates=[]
        slotids=[]
        for i,(x,y,w) in enumerate(slots):
            if w<5 or x<-.24*w or y<-.24*w or x+w>im.shape[1]+.24*w or y+w>im.shape[0]+.24*w:continue
            step=max(1.0,w*.047)*spread
            seen=set()
            for scale in ([1,.89,1.09] if spread else [1]):
                side=round(w*scale)
                for dx in [0,-step,step]:
                    for dy in [0,-step,step]:
                        a=max(0,round(x+(w-side)*.5+dx))
                        b=max(0,round(y+(w-side)*.5+dy))
                        if (a,b,side) in seen:continue
                        seen.add((a,b,side))
                        pic=im[b:b+side,a:a+side]
                        if pic.shape[:2]!=(side,side):continue
                        sm=cv.resize(pic,(SIZE,SIZE),interpolation=cv.INTER_AREA)
                        if float(sm.std(axis=(0,1)).mean())<8:continue
                        slotids.append(i)
                        candidates.append(sm)
        results=[[] for _ in slots]
        if not candidates:return results
        features=encode(candidates,mask)
        corr=cv.gemm(features,refs,1,None,0,flags=cv.GEMM_2_T)
        slotids=np.array(slotids)
        for i in range(len(slots)):
            if not (slotids==i).any():continue
            sims=corr[slotids==i].max(axis=0)
            found=set()
            for n in sims.argsort()[::-1]:
                k=keys[n]
                if k in found:continue
                found.add(k)
                results[i].append((k,round(float(sims[n]),4)))
                if len(found)==4:break
        return results

    def best(self,im,kind,slot,spread=1.0):
        return self.scores(im,kind,[slot],spread)[0]
@lru_cache(1)
def bank():return IconBank()

def detected_icons(im,x,y,s,table=False):
    def slot(a,b,w):return (x+a*s,y+b*s,w*s)
    f=bank()
    if table:
        return {'champion':f.best(im,'champion',slot(0,0,32)),'rune':f.best(im,'rune',slot(54,-1,16)),'style':f.best(im,'style',slot(54,17,16))}
    return {
      'champion':f.best(im,'champion',slot(2,2,40)),
      'spells':f.scores(im,'spell',[slot(80,1,20),slot(80,23,20)]),
      'items':f.scores(im,'item',[slot(80+22*i,53,20) for i in range(6)]),
      'rune':f.best(im,'rune',slot(102,1,20)),
      'style':f.best(im,'style',slot(102,23,20))
    }
