"""Akari 5v5 rosters. Only return a position when a five-row column is verifiable."""
import numpy as np
import cv2 as cv
from icons import bank
LAYOUT=['上路','中路','打野','下路','辅助']

def columns(im,left,top,unit):
    # In each team the same 16 px slot contains art on five consecutive lines.
    h,w=im.shape[:2]
    d=round(16*unit);pitch=20.5*unit
    xs=max(0,int(left));xe=min(w,xs+round(475*unit))
    if d<7 or xe-xs<d+10 or top<0 or top+4*pitch+d>h+1:return []
    ys=[round(top+i*pitch) for i in range(5)]
    area=im[ys[0]:ys[-1]+d,xs:xe]
    chroma=area.max(axis=2)-area.min(axis=2)
    # Suppress background and white text, retain the body of small colored portraits.
    fg=np.abs(area.astype('int16')-np.median(area,axis=(0,1))).max(axis=2)>23
    mask=(chroma>19)&fg
    lines=np.array([mask[y-ys[0]:y-ys[0]+d].mean(0) for y in ys])
    mass=np.convolve(np.sort(lines,axis=0)[:4].mean(0),np.ones(d)/d,'valid')
    out=[]
    for _ in range(6):
        ix=int(mass.argmax())
        if mass[ix]<.09:break
        out.append(xs+ix)
        mass[max(0,ix-d):ix+d+1]=0
    offsets=range(-max(1,round(d*.14)),max(1,round(d*.14))+1)
    loc=[(x+a,y,d) for x in out for a in offsets for y in ys]
    if not loc:return []
    scores=bank().scores(im,'champion',loc,0)
    best=[]
    for j,x in enumerate(out):
        candidates=[]
        for n,off in enumerate(offsets):
            start=(j*len(offsets)+n)*5
            ranks=scores[start:start+5]
            fits=[a[0][1] if a else 0 for a in ranks]
            candidates.append((sum(fits),x+off))
        avg,x=max(candidates)
        if avg/5<.53:continue
        ranks=bank().scores(im,'champion',[(x,y,d) for y in ys])
        if sum(bool(a and a[0][1]>.745) for a in ranks)<4:continue
        if len({a[0][0] for a in ranks if a})<4:continue
        best.append((x,ys,d,ranks))
    return sorted(best,key=lambda c:c[0])

def person(im,cols,unit,champ=''):
    hits=[]
    for x,ys,d,ranks in cols:
        for idx,rank in enumerate(ranks):
            if not rank or rank[0][1]<(.79 if champ else .84):continue
            k,score=rank[0]
            if champ and k!=champ:continue
            y=ys[idx]
            name=im[y:y+d,x+round(19*unit):x+round(83*unit)]
            count=np.count_nonzero(name.min(axis=2)>219) if name.size else 0
            hits.append((count/(unit*unit),idx,k,score))
    if not hits:return
    hits.sort(reverse=True)
    white,idx,k,score=hits[0]
    if len(hits)>1 and (white<10 or hits[1][0]>.4*white):return
    if not champ and (len(hits)<7 or white<12):return
    return dict(champ=k,role=LAYOUT[idx],roleRow=idx+1)

def on_card(im,row):
    if not row.get('champ') or row.get('mode') in ('极地大乱斗','海克斯大乱斗','斗魂竞技场','无限火力'):return
    l,t,_,b=row['bounds'];s=(b-t)/111
    result=person(im,columns(im,l+421*s,t+8*s,s),s,row['champ'])
    if result:row.update(result)

def cropped_rosters(im):
    h,w=im.shape[:2]
    # Card backgrounds in Akari dark mode are tinted by game result.
    b,g,r=cv.split(im.astype(np.int16))
    bg=(((b-r>21)&(b-g>9)&(r<151)&(b<155))|((r-b>19)&(r-g>16)&(b<155)&(r<155)))
    spans=np.flatnonzero(np.diff(np.r_[False,bg.mean(1)>.43,False].astype(int)))
    out=[]
    for a,z in zip(spans[::2],spans[1::2]):
        s=(z-a+2)/116
        if not .62<=s<=3.5 or not 135*s<=w<=465*s:continue
        cols=columns(im,0,int(a)+8*s,s)
        who=person(im,cols,s)
        if not who:continue
        out.append(dict(**who,bounds=[0,int(a),w,int(z)],layout='roster',items=[],runes=[],hints=['阵容截图仅提供英雄和位置，请选对应对局或补齐胜负和击杀数据']))
        if len(out)>=40:break
    return out
