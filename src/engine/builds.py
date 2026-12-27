"""Extract the selected participant's completed purchases without using inventory order."""
import json
from pathlib import Path
WEB=Path(__file__).resolve().parents[1]/'web'
RULES=json.loads((WEB/'rules.json').read_text('utf8'))
CAT=json.loads((WEB/'catalog.json').read_text('utf8'))
LEGEND=set(RULES['legendary'])
BOOTS=set(RULES['boots'])
SWIFT=set(RULES['swift'])
SLOTS=RULES['slots']
ORDERS={'':'顺序未知','before':'先出三速鞋','after':'首件后出三速鞋','none':'未出三速鞋','unfinished':'未完成首件大装'}
PRESSURE={'':'未标记','hard':'对线吃力','normal':'对线平稳','easy':'对线轻松'}
def canonical(k):
    return CAT['items'].get(str(k),{}).get('canonical',str(k))
def primary(row):
    return next((CAT['runes'][i]['tree'] for i in row.get('runes',[]) if CAT['runes'].get(i,{}).get('slot')==0),row.get('primary',''))
def footwear(row):
    runes=row.get('runes',[])
    if '8304' in runes:return 'yes'
    a,b=primary(row),row.get('secondary','')
    if (a in RULES['paths'] and b in RULES['paths'] and a!=b and '8300' not in (a,b)) or any(i in runes for i in ('8306','8321')):return 'no'
    if b=='8300' and len({CAT['runes'][k]['slot'] for k in runes if CAT['runes'].get(k,{}).get('tree')==b and CAT['runes'][k]['slot']>0})==2:return 'no'
    return row.get('footwear','')
def stat_shards(p):
    stats=p.get('stats') or p
    value=(p.get('perks') or {}).get('statPerks') or stats.get('statPerks') or {}
    out=['','','']
    for j,key in enumerate(('offense','flex','defense')):
        k=str(value.get(key,'') if isinstance(value,dict) else '')
        if k in SLOTS[j]:out[j]=k
    return out
def compare_build(build,complete=False):
    first=next((i for i,x in enumerate(build) if x['id'] in LEGEND),None)
    swift=next((i for i,x in enumerate(build) if x['id']=='3009'),None)
    upgrade=any(x['id']=='3170' for x in build)
    if first is None:return 'unfinished' if complete else ''
    if swift is None:return 'none' if complete and not upgrade else ''
    return 'before' if swift<first else 'after'
def num(x):
    if type(x) is int and 0<=x<=86400000:return x
    if isinstance(x,str) and x.isascii() and x.isdigit() and len(x)<=8:return int(x)
    return None
def read_timeline(row,participant,timeline):
    """Use a verified game and participant. Truncated/ambiguous streams require review."""
    if not isinstance(timeline,dict):return
    body=timeline.get('info',timeline.get('json',timeline))
    if not isinstance(body,dict):return
    mid=(timeline.get('metadata') or {}).get('matchId') if isinstance(timeline.get('metadata'),dict) else None
    gid=body.get('gameId') or timeline.get('gameId')
    if gid and row.get('game')!=str(gid):return
    if mid:
        server,_,match=str(mid).rpartition('_')
        if match!=row.get('game') or server and row.get('server') and row['server'].upper()!=server.upper():return
    pid=num(participant.get('participantId'))
    frames=body.get('frames')
    if not pid or not isinstance(frames,list) or not frames:return
    identities=body.get('participants')
    if isinstance(identities,list) and participant.get('puuid'):
        for p in identities:
            if isinstance(p,dict) and num(p.get('participantId'))==pid and p.get('puuid') and p['puuid']!=participant['puuid']:return
    relevant=[];stamps=[];ambiguous=False
    for frame in frames:
        if not isinstance(frame,dict) or not isinstance(frame.get('events'),list):
            ambiguous=True;continue
        stamp=num(frame.get('timestamp'))
        if stamp is not None:stamps.append(stamp)
        for e in frame['events']:
            if not isinstance(e,dict) or num(e.get('participantId'))!=pid:continue
            if e.get('type') not in ('ITEM_PURCHASED','ITEM_SOLD','ITEM_UNDO'):continue
            when=num(e.get('timestamp'))
            if when is None or when>14400000:
                ambiguous=True;continue
            relevant.append((when,e))
    history=[];held=[]
    # A sale leaves the original purchase in the historical order. Undo of a sale restores it.
    for ms,e in sorted(relevant,key=lambda p:p[0]):
        typ=e['type']
        if typ=='ITEM_UNDO':
            before=num(e.get('beforeId'));after=num(e.get('afterId'))
            if before:
                pos=next((j for j in range(len(held)-1,-1,-1) if held[j]['raw']==before),None)
                if pos is None:
                    if canonical(before) in LEGEND|BOOTS or str(before) not in CAT['items']:ambiguous=True
                else:held.pop(pos)['removed']=True
            elif after:
                entry=next((t for t in reversed(history) if t['raw']==after and not t['removed'] and not any(t is h for h in held)),None)
                if entry:held.append(entry)
            else:ambiguous=True
            continue
        key=num(e.get('itemId'))
        if not key:ambiguous=True;continue
        if str(key) not in CAT['items']:ambiguous=True
        if typ=='ITEM_PURCHASED':
            item={'raw':key,'at':ms,'removed':False}
            history.append(item);held.append(item)
        else:
            pos=next((j for j in range(len(held)-1,-1,-1) if held[j]['raw']==key),None)
            if pos is not None:held.pop(pos)
    if not history:return
    items=[{'id':canonical(x['raw']),'at':x['at']} for x in history if not x['removed'] and canonical(x['raw']) in LEGEND|BOOTS]
    if len(items)>40:ambiguous=True;items=items[:40]
    # A timeline with only kills or incomplete item events must not imply "no boots".
    duration=row.get('duration')
    complete=bool(stamps and stamps[0]<=65000 and duration and abs(stamps[-1]-duration*1000)<=65000 and
                  all(0<=b-a<=95000 for a,b in zip(stamps,stamps[1:])) and len(stamps)==len(frames))
    if stamps and (stamps[0]>65000 or any(b-a>95000 or a>b for a,b in zip(stamps,stamps[1:]))):ambiguous=True
    final={canonical(x) for x in row.get('items') or []}
    bought={x['id'] for x in items}
    if final&SWIFT and '3009' not in bought:ambiguous=True
    if final&LEGEND and not bought&LEGEND:ambiguous=True
    if bought&{'3170'} and '3009' not in bought:ambiguous=True
    if not complete and (not items or not bought&LEGEND or not bought&SWIFT):ambiguous=True
    if not stamps or not duration or min(stamps)>65000:ambiguous=True
    if ambiguous and not items:return
    order='' if ambiguous else compare_build(items,complete)
    row.update(build=items,buildSource='partial' if ambiguous else 'timeline',shoeOrder=order)
    if ambiguous:row.setdefault('hints',[]).append('购买记录可能不完整，请在出装顺序页核对')
