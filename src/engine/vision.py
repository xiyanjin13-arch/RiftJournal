"""Scoreboard parsing. Akari cards use their icon anchors before any free-text fallback."""
from __future__ import annotations
from text_reader import reader,patch,norm,cv,np
from icons import bank,detected_icons,CAT
from purchase_reader import read_card_grid,standalone_grid
from lineup import on_card,cropped_rosters
from hashlib import sha256
from datetime import datetime
import re, math, base64
from itertools import groupby
from collections import Counter

TRIPLE=re.compile(r'(?<![\d/:.])(\d{1,3})[/\\|](\d{1,3})[/\\|](\d{1,3})(?![\d/:])')
SCORE=re.compile(r'(?:akari(?:score|分数|评分|得分)?|rating|[Aa]分|评分|得分)[:：=]?\s*(\d{1,2}(?:[.,]\d{1,3})?)(?![%\d])',re.I)
SCORE_LABEL=re.compile(r'^(?:akari(?:score|分数|评分|得分)?|rating|评分|得分)[:：]?$',re.I)
MODES=[('海克斯大乱斗','海克斯大乱斗|ARAM.*Mayhem'),('灵活排位','灵活组排|灵活排|组排|Flex'),('单双排位','单双|单排|双排|排位赛|单/双|RankedSolo'),('极地大乱斗','极地大乱斗|大乱斗|ARAM'),('斗魂竞技场','斗魂|竞技场|Arena'),('快速模式','快速模式|Swiftplay'),('匹配','匹配|征召模式|自选模式|Normal'),('无限火力','无限.*火力|URF'),('人机','人机'),('自定义','自定义')]
def compact(s):return re.sub(r'\s+','',norm(s))
def mode_of(text):
    t=compact(text)
    return next((mode for mode,p in MODES if re.search(p,t,re.I)),'')
def triple(t):
    s=compact(t)
    if re.search(r'\d{4}[/\\]',s):return None
    m=TRIPLE.search(s)
    return tuple(map(int,m.groups())) if m else None
def result_of(t):
    if re.search(r'重开|重制|重赛|remake',t,re.I):return 'remake'
    if re.search(r'胜利|获胜|赢了|victory|^win$|^胜$',t,re.I):return 'win'
    if re.search(r'失败|战败|败北|defeat|^loss$|^负$',t,re.I):return 'loss'
    return ''
def lookup(kind,text,minlen=2):
    text=compact(text).lower().replace(':','')
    found=[]
    for k,rec in CAT[kind].items():
        if rec.get('canonical',k)!=k:continue
        for field in ['name','title','key']:
            a=compact(rec.get(field,'')).lower().replace(':','')
            if a and (len(a)>=minlen and a in text or text==a):
                found.append((text.find(a),-len(a),k));break
    found.sort()
    out=[];end=0
    for pos,l,k in found:
        if pos>=end:out.append(k);end=pos-l
    return out
def supplemental(text):
    runes=lookup('runes',text)
    core=[k for k in runes if CAT['runes'][k]['slot']==0]
    minors=[k for k in runes if CAT['runes'][k]['slot']>0]
    styles=[k for k in runes if CAT['runes'][k]['slot']==-1]
    main=CAT['runes'][core[0]]['tree'] if core else ''
    secondary=next((k for k in styles if k!=main),'')
    if not secondary and main:secondary=next((CAT['runes'][k]['tree'] for k in minors if CAT['runes'][k]['tree']!=main),'')
    return (core[:1]+minors[:5])[:6],secondary

def clock_fields(text):
    s=compact(text)
    out={}
    m=re.search(r'(20\d\d)[年/.-](\d{1,2})[月/.-](\d{2})(?:日)?(?:[·T]?(\d\d?):(\d\d))?',s)
    if m:
        try:
            year,month,day,hr,minute=map(lambda v:int(v or 0),m.groups())
            dt=datetime(year,month,day,hr,minute)
            out['played']=dt.strftime('%Y-%m-%dT%H:%M') if m[4] else dt.strftime('%Y-%m-%d')
        except ValueError:pass
        s=s[:m.start()]+s[m.end():]
    rel=re.search(r'(\d{1,3}(?:分钟|小时|天|周|个月)前|刚刚|昨天|前天)',s)
    if rel:
        out['whenHint']=rel.group(1)
        s=s[:rel.start()]+s[rel.end():]
    dur=re.search(r'(?<![\d])(?:([0-3]):)?(\d{1,2}):([0-5]\d)(?!\d)',s)
    if dur:
        a,b,c=dur.groups()
        sec=int(a or 0)*3600+int(b)*60+int(c)
        if 0<sec<=14400:out['duration']=sec
    return out
def info_consensus(p,initial,s):
    # The duration is often adjacent to a tiny dot. Re-read at different heights so that
    # a missing first digit does not turn a 30-minute game into a 3-minute game.
    extra=reader.classify([p(-1,76,302,20),p(-1,77,284,18),p(-1,75,170,24),p(-3,77,336,20)])
    parts=[]
    for j,(text,conf) in enumerate([initial]+extra):
        fields=clock_fields(text)
        if j==3:fields.pop('played',None)
        if fields.get('duration',0)<600:
            m=re.search(r'(?<!\d)([0-7]\d)[-:.]([0-5]\d)(?!\d)',text.split('20'+'2')[0])
            if m and (s<.88 or m[0].find(':')>=0):
                fields['duration']=int(m[1])*60+int(m[2])
        mode=mode_of(text)
        if mode:fields['mode']=mode
        parts.append((fields,conf))
    result={}
    for k in ('mode','played','duration','whenHint'):
        counts=Counter()
        for obj,conf in parts:
            if obj.get(k):
                counts[obj[k]]+=max(.1,conf)*(1.8 if k=='duration' and obj[k]>=600 else 1.)
        if counts:
            winner=counts.most_common(1)[0][0]
            if k=='duration' and winner<600:
                alternate=next((d for d in counts if d>=600 and d%600==winner),None)
                if alternate is not None:winner=alternate
            result[k]=winner
    return result
def plain_score(s):
    match=SCORE.search(compact(s))
    if match:
        value=float(match[1].replace(',','.'))
        if 0<=value<=100:return value
    return None
def scores_in_text(tokens):
    result=[]
    for t in tokens:
        s=compact(t['t'])
        n=plain_score(s)
        if n is not None: result.append((n,t))
        if not SCORE_LABEL.fullmatch(s):continue
        for other in tokens:
            value=compact(other['t']).replace(',','.')
            if not re.fullmatch(r'\d{1,2}(?:\.\d{1,3})?',value):continue
            if other['x']>t['x'] and abs(other['y']-t['y'])<.63*max(t['h'],other['h']):
                result.append((float(value),other))
    return sorted(result,key=lambda it:it[1]['x'])
def icon_id(scores,limit=.74,gap=.028):
    if not scores:return ''
    if scores[0][1]<limit:return ''
    if len(scores)>1 and scores[0][1]-scores[1][1]<gap and scores[0][1]<.933:return ''
    return scores[0][0]

def read_anchors(im):
    """Find the border around the large portrait, or the complete tinted card."""
    h,w=im.shape[:2]
    b,g,r=cv.split(im.astype(np.int16))
    blue=((b-r>35)&(b-g>12)&(b>105)&(g-r>10))
    red=((r-b>35)&(r-g>27)&(r>125))
    border=(blue|red).astype('uint8')
    anchors=[]
    for c in cv.findContours(border,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE)[0]:
        x,y,a,d=cv.boundingRect(c)
        if not (17<=a<=176 and abs(a-d)<max(3,a*.07) and cv.contourArea(c)>.71*a*d):continue
        s=(a+d)/88
        if x+165*s>w+5 or y+50*s>h+5:continue
        roi=patch(border,x,y,a,d)
        rim=np.concatenate([roi[0:1,a//4:3*a//4].ravel(),roi[d//4:3*d//4,:1].ravel(),roi[-1:,a//4:3*a//4].ravel()])
        if not rim.size or rim.mean()<.55:continue
        # Reject isolated ability/item squares that have no text in the K/D/A position.
        line=patch(im,x+143*s,y+3*s,142*s,20*s)
        if not line.size or np.mean(line.std(axis=(0,1)))<14:continue
        tone=patch(b-r,x+2*s,y,40*s,2*s)
        col='win' if tone.size and np.median(tone)>0 else 'loss'
        anchors.append((x,y,s,col,2))
    masklist=[
        ((b-r>27)&(b-g>10)&(r<170)&(b<170),'win'),
        ((r-b>15)&(r-g>15)&(b<170)&(r<170),'loss'),
        ((b-r>12)&(b-g>4)&(r>=170)&(b>=208),'win'),
        ((r-g>10)&(r-b>9)&(b>=165)&(r>=208),'loss')]
    for m,col in masklist:
        for c in cv.findContours(m.astype('uint8'),cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)[0]:
            x,y,a,d=cv.boundingRect(c)
            if not(40<=d<=460 and 2.20*d<a<d*20 and cv.contourArea(c)>.46*a*d):continue
            s=(d+2)/116
            anchors.append((x+14*s,y+10*s,s,col,1))
    # Border contours sometimes include the inner boundary. Prefer the larger aligned border.
    chosen=[]
    for x,y,s,col,source in sorted(anchors,key=lambda a:(-a[4],-a[2])):
        if any(abs(x-ax)<12*ss and abs(y-ay)<12*ss for ax,ay,ss,*_ in chosen):continue
        chosen.append((x,y,s,col,source))
    return sorted(chosen[:40],key=lambda a:(a[1],a[0]))

def parse_card(im,x,y,s,color,anchor):
    if s<.3:return
    rec=detected_icons(im,x,y,s)
    def quality(z):
        return sum(max(0,t[0][1]-.60) for t in z['items']+z['spells'] if t)
    # Use spell and item centers to refine the scale. A one-pixel portrait border
    # measurement error accumulates over the full width of the inventory.
    if quality(rec)>.25 and (s>.65 or not any(t and t[0][1]>.86 for t in rec['items'])):
        scales={s-1/44,s+1/44,s-2/116,s+2/116,round(s*8)/8,round(s*10)/10}
        for candidate in sorted(scales):
            if candidate<=0 or abs(candidate-s)>.045 or abs(s-candidate)<.003:continue
            changed=detected_icons(im,x,y,candidate)
            if quality(changed)>quality(rec)+.035:
                rec=changed;s=candidate
    champ=icon_id(rec['champion'],.64,.044)
    rune=icon_id(rec['rune'],.65,.02)
    sec=icon_id(rec['style'],.57,.06)
    items=[icon_id(row,.74,.036) for row in rec['items']]
    nspells=sum(bool(top and top[0][1]>.78) for top in rec['spells'])
    if not champ and not any(items) and not nspells:return
    if not nspells and not any(items) and not rune and (not champ or rec['champion'][0][1]<.847):return
    def p(a,b,w,h):return patch(im,x+a*s,y+b*s,w*s,h*s)
    fields={'champ':champ,'secondary':sec,'items':[k for k in items if k],
            'runes':[rune] if rune else [],'result':color,'hints':[]}
    candidates=[p(135,1,94,23),p(185,1,94,23),p(0,51,74,22),p(-1,75,330,24),
                p(135,23,94,20),p(185,23,94,20),p(233,23,90,20),p(283,23,90,20),p(329,1,90,22),p(379,1,90,22)]
    texts=reader.classify(candidates)
    first=triple(texts[0][0])
    second=triple(texts[1][0])
    shifted=bool(second and (not first or texts[1][1]>texts[0][1]))
    kda=second if shifted else first
    confidence=texts[int(shifted)][1]
    explicit=result_of(compact(texts[2][0]))
    if explicit:fields['result']=explicit
    info=texts[3][0]
    fields['mode']=mode_of(info)
    if not kda:
        # A clipped screenshot can have a slightly different scale or no spell columns.
        zone=p(75,-1,227,27)
        if zone.size and zone.shape[0]>=8:
            snippets=reader.scan(zone,780)
            top=max([t for t in snippets if triple(t['t'])],key=lambda t:t['p'],default=None)
            if top:
                kda=triple(top['t']);confidence=top['p'];shifted=top['x']>134*s
    if not kda and not(explicit and champ and any(items)):return
    if not explicit and not (champ and (any(items) or nspells)):return
    if kda:
        fields.update(zip(('k','d','a'),kda))
        ratio=texts[4+int(shifted)][0]
        show=re.search(r'(\d+\.\d\d)',ratio)
        if show and abs(float(show[1])-(kda[0]+kda[2])/max(1,kda[1]))>.04:
            fields['hints'].append('KDA 与截图中的比值不一致，请核对三个数字')
        if confidence<.87:fields['hints'].append('击杀、死亡或助攻可能有误')
        kp=re.search(r'(\d{1,3})\s*%',ratio)
        if kp and 0<=int(kp[1])<=100:fields['kp']=int(kp[1])
    damage=texts[6+int(shifted)][0]
    dm=re.search(r'(?<!\d)(\d{1,3}(?:[,，]\d{3})+|\d{3,6})(?!\d)',damage)
    if dm:fields['damage']=int(dm[1].replace(',','').replace('，',''))
    cs=re.match(r'^(\d{1,3})\s*(?:补|CS|#|$)',texts[8+int(shifted)][0],re.I)
    if cs:fields['cs']=int(cs[1])
    fields.update(info_consensus(p,texts[3],s))
    if fields['mode'] in ('海克斯大乱斗','斗魂竞技场'):
        fields.update(runes=[],secondary='')
    if s<.76:fields['hints'].append('缩略图较小，建议核对符文、装备与时间')
    elif any(t and k and t[0][1]<.86 for t,k in zip(rec['items'],items)) or rune and rec['rune'][0][1]<.78:
        fields['hints'].append('有相似的装备或符文图标，请核对')
    if not champ:fields['hints'].append('英雄头像不清晰')
    if any(row and not k and row[0][1]>.62 for row,k in zip(rec['items'],items)):fields['hints'].append('部分装备未能确认')
    if not explicit and fields['result']:fields['hints'].append('胜负依据卡片颜色判断')
    fields['bounds']=[max(0,round(x-13*s)),max(0,round(y-9*s)),min(im.shape[1],round(x+455*s)),min(im.shape[0],round(y+102*s))]
    fields['layout']='card'
    return fields


def score_columns(im,tokens):
    """Associate a table of labelled scores with the portrait above each column, if unambiguous."""
    scores=scores_in_text(tokens)
    if not scores:return []
    columns=[{'value':v,'x':t['x'],'y':t['y'],'champ':'','index':i+1} for i,(v,t) in enumerate(scores[:20])]
    if len(columns)<2:return columns
    # Akari's detail header uses a row of small round portraits. Estimate scale from text.
    top=scores[0][1]['y']
    th=float(np.median([t['h'] for _,t in scores]))
    size=max(10,th*1.14)
    spacing=float(np.median(np.diff(sorted(c['x'] for c in columns))))
    if spacing<1.3*size or top<size:return columns
    for key,pattern in [('k','击杀|击杀数|kills?'),('d','死亡|死亡数|deaths?'),('a','助攻|助攻数|assists?')]:
        label=next((t for t in tokens if re.fullmatch(pattern,compact(t['t']),re.I) and t['x']<columns[0]['x']-.4*spacing),None)
        if not label:continue
        fields=[patch(im,c['x']-th*.92,label['y']-th*.60,th*1.84,th*1.20) for c in columns]
        for c,(read,prob) in zip(columns,reader.classify(fields)):
            hit=next((t for t in tokens if abs(t['x']-c['x'])<.32*spacing and abs(t['y']-label['y'])<.58*th and re.fullmatch(r'\d{1,3}',compact(t['t']))),None)
            if hit:c[key]=int(compact(hit['t']))
            elif prob>.86 and re.fullmatch(r'\d{1,3}',compact(read)):c[key]=int(compact(read))
    coords=[]
    points=[]
    for sy in np.arange(max(0,top-th*23),top-size,max(1,th*.20)):
        for a in (.87,1.10,1.34):
            coords.append((float(sy),a*size))
            for col in columns:points.append((col['x']-size*a/2,sy,size*a))
    if not points:return columns
    tests=bank().scores(im,'champion',points,0)
    val=np.asarray([r[0][1] if r else 0 for r in tests]).reshape(-1,len(columns))
    idx=int(val.mean(axis=1).argmax())
    sy,d=coords[idx]
    if val[idx].mean()<.50:return columns
    samples=bank().scores(im,'champion',[(col['x']-d/2,sy,d) for col in columns],1.5)
    for col,rows in zip(columns,samples):
        col['champ']=icon_id(rows,.74,.055)
    return columns

def add_extras(out,tokens,im,screen_only=False):
    choices=score_columns(im,tokens)
    if choices:
        same=[v for v in choices if v['champ'] and v['champ']==out.get('champ') and all(k not in v or k not in out or v[k]==out[k] for k in ['k','d','a'])]
        if len(choices)==1 or len(same)==1:
            out['score']=(same or choices)[0]['value']
            out['scoreType']='screen'
        else:out.setdefault('hints',[]).append('评分表有多列，请选择自己的英雄列')
        if len(choices)>1:out['scoreOptions']=choices
    visible=[compact(x['t']) for x in tokens if x['p']>.62]
    # Only treat an actual named rune list as a detail page. Avoid nicknames in a team list.
    named=[]
    for row in visible:
        ids=lookup('runes',row)
        for k in ids:
            if compact(CAT['runes'][k]['name']).replace(':','')==row.replace(':','') or '符文' in row or '基石' in row:
                if k not in named:named.append(k)
    runes,sec=supplemental(' '.join(CAT['runes'][k]['name'] for k in named))
    if runes and (not screen_only or len(runes)>=2):
        current=out.get('runes') or []
        if not current or not any(CAT['runes'][k]['slot']==0 and k not in current for k in runes):
            out['runes']=list(dict.fromkeys(current+runes))[:6]
            if sec:out['secondary']=sec
        else:out.setdefault('hints',[]).append('检测到不同基石，保留原卡片符文')
    return out

def parse_generic(im,tokens=None):
    tokens=tokens if tokens is not None else reader.scan(im)
    h,w=im.shape[:2]
    rows=[]
    valid=[t for t in tokens if t['p']>.51]
    terms=[t for t in valid if result_of(compact(t['t']))]
    triples=[t for t in valid if triple(t['t']) and not re.search(r'队伍|蓝队|红队|team|分钟|金币',t['t'],re.I)]
    # Merge horizontally separated K/D/A fragments on a common baseline.
    for tok in valid:
        if not re.fullmatch(r'\d{1,3}[/|\\]?',compact(tok['t'])):continue
        same=[t for t in valid if tok['x']<=t['x']<=tok['x']+tok['h']*7 and abs(tok['y']-t['y'])<tok['h']*.40]
        same.sort(key=lambda x:x['x'])
        for last in range(2,min(6,len(same)+1)):
            seq=same[:last]
            if not all(re.fullmatch(r'[\d/|\\ ]+',t['t']) for t in seq):continue
            text=''.join(t['t'] for t in seq)
            if triple(text) and not any(abs(t['y']-tok['y'])<tok['h']*.5 and abs(t['x']-tok['x'])<tok['h']*7 for t in triples):
                triples.append(dict(tok,x=(seq[-1]['x']+tok['x'])/2,t=text))
                break
    triples.sort(key=lambda t:(t['y'],t['x']))
    if len(triples)>1 and len(terms)>1:
        # Team heading contains aggregate K/D/A on the same line. A team row is not a player.
        clean=[t for t in triples if not any(abs(t['y']-r['y'])<.67*t['h'] and re.search('队|Team',r['t'],re.I) for r in terms)]
        if clean:triples=clean
    if not triples:
        alltext=' '.join(t['t'] for t in valid)
        row={'hints':[],'layout':'detail','bounds':[0,0,w,h]}
        add_extras(row,valid,im)
        if len(terms)==1:row['result']=result_of(compact(terms[0]['t']))
        if not row.get('scoreOptions'):
            for key,pattern in [('k','击杀|kills?'),('d','死亡|deaths?'),('a','助攻|assists?')]:
                m=re.search(r'(?:'+pattern+r')\s*[:：]?\s*(\d{1,3})(?!\d)',alltext,re.I)
                if m:row[key]=int(m[1])
        if not row.get('runes'):row['runes'],row['secondary']=supplemental(alltext)
        row['items']=lookup('items',alltext,3)[:6]
        if not (row.get('runes') or row.get('items') or row.get('scoreOptions') or row.get('score') is not None or 'k' in row):
            row['hints'].append('没有识别到完整对局，请换用清晰的战绩卡片或手动填写')
        else:row['hints'].append('可把这张图的内容补入已有对局')
        return [row]
    for i,t in enumerate(triples[:30]):
        y=t['y']
        top=max(0,int((triples[i-1]['y']+y)/2)) if i else 0
        bottom=min(h,int((triples[i+1]['y']+y)/2)) if i+1<len(triples) else h
        region=[r for r in valid if top<=r['y']<bottom]
        text=' '.join(r['t'] for r in sorted(region,key=lambda r:(round(r['y']/max(1,t['h'])),r['x'])))
        k,d,a=triple(t['t'])
        row=dict(k=k,d=d,a=a,bounds=[0,top,w,bottom],hints=[],layout='table' if len(triples)>1 else 'text')
        nearest=min(terms,key=lambda r:abs(r['y']-y)+(r['y']>y and len(triples)>1)*6*t['h'],default=None)
        if nearest:row['result']=result_of(compact(nearest['t']))
        role=next((r for r in ['上单','打野','中单','下路','射手','辅助'] if r in text),'')
        if role:row['role']={'上单':'上路','中单':'中路','射手':'下路'}.get(role,role)
        row['mode']=mode_of(text)
        names=lookup('champions',text)
        if len(names)==1:row['champ']=names[0]
        row['runes'],row['secondary']=supplemental(text)
        row['items']=lookup('items',text,3)[:6]
        score=plain_score(text)
        if score is not None:row.update(score=score,scoreType='screen')
        elif len(triples)==1:add_extras(row,region,im)
        if len(triples)==1:
            row.update(clock_fields(text))
        else:
            row['hints'].append('表格中有多名玩家，请只选本人')
            # A horizontal team table in Akari uses a circular 32px avatar, 16px runes and 20px items.
            gaps=[abs(t['y']-other['y']) for other in triples if other!=t and abs(t['y']-other['y'])>t['h']]
            pitch=min(gaps) if gaps else 0
            if pitch and 1.65<=pitch/t['h']<=4.2:
                parse_team_icons(im,t,pitch/48,row)
            if not row.get('champ'):
                left=[a['t'] for a in region if a['x']<t['x']-t['w']*.5 and abs(a['y']-y)<t['h']*1.2]
                if left:row['playerHint']=' '.join(left)[:28]
        if t['p']<.87:row['hints'].append('请核对击杀、死亡和助攻')
        rows.append(row)
    return rows

def parse_team_icons(im,t,s,row):
    cy=t['y']+8*s
    xstart=max(0,int(t['x']-s*418))
    xend=max(xstart,int(t['x']-s*84))
    xs=list(range(xstart,xend,max(1,round(s*2))))
    if not xs:return
    spots=[(x,cy-16*s,32*s) for x in xs]
    scores=bank().scores(im,'champion',spots,0)
    candidates=[(r[0][1],x) for r,x in zip(scores,xs) if r]
    if not candidates:return
    val,x=max(candidates)
    if val<.60:return
    best=detected_icons(im,x,cy-16*s,s,True)
    champ=icon_id(best['champion'],.76,.05)
    if not champ:return
    row['champ']=champ
    rune=icon_id(best['rune'],.75)
    if rune:
        row['runes']=[rune]
        row['secondary']=icon_id(best['style'],.60,.10)
    scan=list(range(int(max(t['x']+s*95,im.shape[1]-s*350)),int(im.shape[1]-s*115),max(1,round(s*2))))
    pts=[(sx,cy-s*10,s*20) for sx in scan]
    sim=bank().scores(im,'item',pts,0)
    cand=[(r[0][1],x) for x,r in zip(scan,sim) if r and r[0][1]>.72]
    if not cand:return
    start=min(x for _,x in cand)
    for pitch in [22,21,24]:
        checks=bank().scores(im,'item',[(start+i*pitch*s,cy-10*s,20*s) for i in range(6)])
        items=list(filter(None,(icon_id(rs,.79,.032) for rs in checks)))
        if len(items)>len(row.get('items',[])):row['items']=items

def recognize(im,extra=False):
    h,w=im.shape[:2]
    cards=[]
    for anchor in read_anchors(im):
        out=parse_card(im,*anchor)
        if not out:continue
        # Debounce the same rendered portrait seen through different contour masks.
        if any(abs(out['bounds'][1]-r['bounds'][1])<(out['bounds'][3]-out['bounds'][1])*.40 and abs(out['bounds'][0]-r['bounds'][0])<96 for r in cards):continue
        on_card(im,out)
        cards.append(out)
    cards.sort(key=lambda row:row['bounds'][1])
    if not cards:
        roster=cropped_rosters(im)
        if roster:return roster
        purchases=standalone_grid(im)
        if purchases:return [purchases]
        cards=parse_generic(im)
    elif len(cards)==1:
        row=cards[0]
        read_card_grid(im,row)
        l,t,r,b=row['bounds']
        unit=(b-t)/111
        if h-b>unit*75 and unit>.5 or extra:
            area=im[b:min(h,round(b+680*unit)),l:min(w,round(l+1200*unit))]
            if area.shape[0]>30 and area.shape[1]>140:
                # The expanded detail may contain ten other players. Use only the score / rune labels.
                token_list=reader.scan(area,1220)
                add_extras(row,token_list,area,True)
    for row in cards:
        if row.get('result')=='remake':row.setdefault('hints',[]).append('重开局默认不计入统计')
    return cards

def analyze_bytes(data,extra=False):
    if len(data)>22*1024*1024:raise ValueError('单张图片不能超过 22 MB')
    if not data.startswith((b'\x89PNG\r\n\x1a\n',b'\xff\xd8',b'RIFF',b'BM')):raise ValueError('请选择 PNG、JPG、WebP 或 BMP 截图')
    try:im=cv.imdecode(np.frombuffer(data,np.uint8),cv.IMREAD_COLOR)
    except cv.error:im=None
    if im is None:raise ValueError('图片损坏或尺寸过大，建议裁到战绩区域')
    h,w=im.shape[:2]
    if w*h>28000000 or min(w,h)<18:raise ValueError('请使用清晰的战绩图，图片不能超过 2800 万像素')
    records=recognize(im,extra)
    for i,row in enumerate(records):
        row['signature']='img:'+sha256(data).hexdigest()[:32]+f':{i}'
        row['source']='image'
        row['bounds']=[round(x/t,5) for x,t in zip(row['bounds'],[w,h,w,h])]
    return {'rows':records,'chooseOne':len(records)>1 and any(r['layout']=='table' for r in records)}
