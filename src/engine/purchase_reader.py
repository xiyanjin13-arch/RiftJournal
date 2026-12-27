"""Read candidate completed purchases only from Akari's timestamped build grid.

The portrait under the card must match. Summary inventory slots are never used
to establish an order. The published row remains unconfirmed until reviewed.
"""
import numpy as np
from icons import bank
from builds import LEGEND,BOOTS,canonical
from shard_reader import read_shards

def bands(rgb,x1,x2,top,bottom,unit):
    region=rgb[top:bottom,x1:x2]
    if not region.size:return []
    sat=region.max(axis=2)-region.min(axis=2)
    mass=np.count_nonzero(sat>39,axis=1)
    relevant=mass>max(5,int(unit*15))
    # Join small holes within a row; the timestamp line is achromatic.
    pad=max(1,int(unit*1.5))
    relevant=np.convolve(relevant.astype(int),np.ones(2*pad+1),'same')>0
    starts=np.flatnonzero(np.diff(np.r_[False,relevant,False].astype(int)))
    return [(int(a+top+pad),int(b+top-pad)) for a,b in zip(starts[::2],starts[1::2]) if 13*unit<=b-a-2*pad<=35*unit]

def grid(im,x,right,y,s,exclude_rail=False):
    bottom=min(im.shape[0],round(y+s*285))
    rows=bands(im,round(x),round(right-54*s if exclude_rail else right),max(0,round(y-20*s)),bottom,s)
    anchors=[]
    for a,b in rows:
        top=(a+b-28*s)/2
        if not anchors:
            if abs(top-y)<=19*s:anchors.append(top)
        elif abs(top-anchors[-1]-45*s)<9*s:anchors.append(top)
        elif top>anchors[-1]+55*s:break
    if not anchors:return []
    cols=min(52,int((right-x+6*s)/(32*s)))
    if cols<5:return []
    # The card border is only a rough scale reference. Estimate the real pitch
    # from multiple icons before testing the entire row with local alignment.
    scales=[s*(1+step*.004) for step in range(-9,10)]
    probes=[(x+i*32*k,top,28*k) for k in scales for top in anchors[:2] for i in range(cols)]
    found=bank().scores(im,'item',probes,0)
    scores=np.array([max(0,c[0][1]-.65) if c else 0 for c in found]).reshape((len(scales),-1))
    best=int(scores.sum(axis=1).argmax())
    if scores[best].sum()<.68:return []
    k=scales[best]
    locations=[(x+i*32*k,top,28*k) for top in anchors for i in range(cols)]
    rankings=bank().scores(im,'item',locations)
    accepted=[]
    for p,c in zip(locations,rankings):
        if not c or c[0][1]<.785 or c[0][1]<.903 and c[0][1]-c[1][1]<.045:continue
        accepted.append((p,c[0][0]))
    # Avoid treating a team table, inventory row or colored ability bar as purchases.
    if len(accepted)<5:return []
    marks=0
    for (px,py,side),key in accepted:
        t=im[round(py+side+k):round(py+side+14*k),max(0,round(px)):round(px+side)]
        if t.size and t.std(axis=(0,1)).mean()>9:marks+=1
    if marks<max(4,len(accepted)//2):return []
    return [{'id':key,'at':None} for p,key in accepted if key in BOOTS or key in LEGEND][:40]

def read_card_grid(im,row):
    l,t,r,b=row['bounds'];s=(b-t)/111
    if not row.get('champ') or s<.4 or im.shape[0]-b<220*s:return
    x=l+20*s
    center=b+89*s
    # Akari's first visible build block may belong to another participant.
    probes=[(x+dx*s,center+(dy-16)*s,32*s) for dx in (-3,0,3) for dy in range(-10,11,2)]
    ranks=bank().scores(im,'champion',probes,0)
    good=[(rs[0][1],p) for p,rs in zip(probes,ranks) if rs and rs[0][0]==row['champ'] and rs[0][1]>.76 and rs[0][1]-rs[1][1]>.035]
    if not good:return
    val,(px,py,_)=max(good)
    shards=read_shards(im,px,py+16*s,s)
    if shards:
        row.update(shards=shards)
        row['hints'].append('已读到三枚符文碎片，请核对')
    width=min(im.shape[1]-52*s,l+1500*s)
    found=grid(im,x,width,py+137*s,s)
    if not found:return
    end={canonical(k) for k in row['items']}
    if not (end & {x['id'] for x in found}):return
    row.update(buildSource='image',build=found,shoeOrder='')
    row['hints'].append('已读到成装候选，请在「出装顺序」核对后确认')



def standalone_grid(im):
    """Locate a timestamped shopping list independently of the match summary bar."""
    h,w=im.shape[:2]
    if w<150 or h<35:return
    # Ignore the vertical participant navigator. Icons form colored runs separated by timestamps.
    right=int(w*.9)
    region=im[:min(h,2300),:right]
    sat=region.max(axis=2)-region.min(axis=2)
    mass=(sat>43).sum(axis=1)
    fg=mass>max(5,min(w*.024,30))
    pos=np.flatnonzero(np.diff(np.r_[False,fg,False].astype(int)))
    runs=[(int(a),int(b)) for a,b in zip(pos[::2],pos[1::2]) if 8<=b-a<=128]
    for j,(a,b) in enumerate(runs[:22]):
        if mass[a:b].max()<max(22,(b-a)*2.35):continue
        dh=b-a
        follow=next(((c,d) for c,d in runs[j+1:j+3] if 1.28*dh<c-a<2.08*dh and .62*dh<=d-c<=1.4*dh),None)
        if follow:
            c,d=follow
            s=(c+d-a-b)/91
        else:s=dh/28
        if not .39<=s<=3.8 or not 255*s<=w<=1850*s:continue
        y=(a+b-28*s)/2
        xs=np.where(np.sum(sat[a:b]>32,axis=0)>max(1,.16*dh))[0]
        if not len(xs) or xs[0]>max(w*.14,52*s):continue
        x=max(0,int(xs[0])-round(s))
        # A long block of colored pixels outside an item row is unlikely to be a build.
        if len(xs)<dh*3:continue
        # Akari's right avatar rail connects the saturation bands across consecutive rows.
        found=grid(im,x,w,y,s,exclude_rail=y>=132*s)
        if not found:continue
        # A standalone purchase crop may omit the player header entirely.
        champ=''
        if y>=132*s:
            locations=[(x+dx*s,y-(137+dy)*s,32*s) for dx in (-2,0,2) for dy in range(-9,10,2)]
            matches=[v for v in bank().scores(im,'champion',locations) if v]
            best=max(matches,key=lambda z:z[0][1],default=None)
            if best and best[0][1]>.83 and best[0][1]-best[1][1]>.048:champ=best[0][0]
        return dict(champ=champ,layout='build',bounds=[0,0,w,h],items=[],runes=[],build=found,
                    buildSource='image',shoeOrder='',hints=['只读到构建页，请选择对应对局或补全战绩，再核对出装顺序'])
