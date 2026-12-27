"""A transactional local library. Screenshots, names and credentials are never stored."""
from __future__ import annotations
import csv,sqlite3,io,uuid,time,json,math,re
from datetime import datetime
from pathlib import Path
from matches import CAT,clean_platform
from builds import LEGEND,BOOTS,SLOTS,RULES,ORDERS,PRESSURE,primary,footwear,canonical,compare_build
class Problem(Exception):pass

def text(x,limit):
    if x is None:return ''
    if type(x) not in (int,str):raise Problem('记录中的文字格式不正确')
    return re.sub(r'[\x00-\x08\x0b-\x1f]','',str(x)).strip()[:limit]
def digits(x):
    t=text(x,23)
    if not t:return ''
    if not re.fullmatch('[0-9]{1,21}',t):raise Problem('编号应为数字')
    return str(int(t)) if int(t)>0 else ''
def numeric(x,bound,title,fraction=False):
    if x is None or x=='':return None
    if type(x)==bool:raise Problem(title+'格式不正确')
    try:v=float(x)
    except (ValueError,TypeError,OverflowError):raise Problem(title+'应为数字')
    if not math.isfinite(v) or v<0 or v>bound or not fraction and not v.is_integer():
        raise Problem(f'{title}应在 0 到 {bound} 之间'+('' if fraction else '，且为整数'))
    return round(v,2) if fraction else int(v)
def extra_fields(r,row):
    r['primary']=primary(r) or digits(row.get('primary'))
    if r['primary'] and r['primary'] not in RULES['paths']:r['primary']=''
    parts=row.get('shards',['','',''])
    if not isinstance(parts,list) or len(parts)!=3:raise Problem('符文碎片应分为进攻、灵活和防御三行')
    r['shards']=[digits(k) for k in parts]
    if any(k and k not in SLOTS[i] for i,k in enumerate(r['shards'])):raise Problem('请核对符文碎片的行位')
    for field,choices in [('shoeOrder',ORDERS),('pressure',PRESSURE),('footwear',('','yes','no')),('buildSource',('','manual','timeline','image','partial'))]:
        v=text(row.get(field),16)
        if v not in choices:raise Problem('请核对出装顺序页中的选项')
        r[field]=v
    build=row.get('build',[])
    if type(build)!=list or len(build)>40:raise Problem('购买顺序最多支持 40 件成装')
    r['build']=[];last=0
    for event in build:
        if type(event)!=dict:raise Problem('出装顺序格式不正确')
        k=canonical(digits(event.get('id')))
        if k not in LEGEND|BOOTS:raise Problem('顺序里只保留大装和成品鞋')
        at=numeric(event.get('at'),14400000,'成装时间')
        if at is not None:
            if last>at:raise Problem('购买时间需按先后排列')
            last=at
        r['build'].append(dict(id=k,at=at))
    if r['buildSource'] in ('image','partial'):
        r['shoeOrder']=''
    elif r['build'] or r['shoeOrder']:
        if not r['buildSource']:r['buildSource']='manual'
        auto=compare_build(r['build'])
        if auto and r['shoeOrder'] and auto!=r['shoeOrder']:raise Problem('鞋子先后与已填顺序不符，请在出装顺序页核实')
        if r['shoeOrder']=='none' and any(x['id'] in ('3009','3170') for x in r['build']):raise Problem('顺序中已记录三速鞋，请核对')
        if r['shoeOrder']=='unfinished' and any(x['id'] in LEGEND for x in r['build']):raise Problem('顺序中已有大装，请核对')
    if footwear({**r,'footwear':''}):r['footwear']=''
def clean(row):
    if type(row)!=dict:raise Problem('无法读取这条记录')
    r={k:text(row.get(k),limit) for k,limit in [('mode',30),('role',12),('note',600),('played',16),('patch',16),('whenHint',30),('source',12),('scoreType',16),('signature',120),('result',10)]}
    if r['source'] not in ('akari','client','image','file','manual','window'):r['source']='manual'
    if r['played']:
        try:datetime.strptime(r['played'],'%Y-%m-%dT%H:%M' if len(r['played'])>10 else '%Y-%m-%d')
        except ValueError:raise Problem('对局时间无效，请重新选择')
    if r['result'] not in ('win','loss','remake'):raise Problem('请确认胜利、失败或重开')
    for k,cap,name in [('k',999,'击杀'),('d',999,'死亡'),('a',999,'助攻'),('score',100,'评分'),('damage',99999999,'伤害'),('kp',100,'参团率'),('duration',14400,'时长'),('cs',9999,'补刀'),('gold',9999999,'经济')]:
        r[k]=numeric(row.get(k),cap,name,k in ('kp','score'))
    if any(r[f] is None for f in ['k','d','a']):raise Problem('需要完整的击杀、死亡和助攻数字')
    if r['score'] is None:r['scoreType']=''
    elif r['scoreType'] not in ('akari15','screen','manual','reported'):r['scoreType']='manual'
    r.update(champ=digits(row.get('champ')),secondary=digits(row.get('secondary')),game=digits(row.get('game')),server=clean_platform(text(row.get('server'),24)))
    if not r['champ']:raise Problem('请选择本局使用的英雄')
    for key in ('items','runes'):
        entries=row.get(key,[])
        if not isinstance(entries,list) or len(entries)>6:raise Problem('装备和符文各最多 6 项')
        r[key]=[t for t in map(digits,entries) if t]
    if len(r['runes'])!=len(set(r['runes'])):raise Problem('符文不能重复')
    if sum(CAT['runes'].get(k,{}).get('slot')==0 for k in r['runes'])>1:raise Problem('一局只能有一个基石符文')
    if any(CAT['runes'].get(k,{}).get('slot')==-1 for k in r['runes']):raise Problem('请将符文系填到副系一栏')
    if r['secondary'] and CAT['runes'].get(r['secondary'],{}).get('slot',-1)!=-1:raise Problem('副系应为符文系名称')
    extra_fields(r,row)
    if r['game']:r['signature']='game:'+r['server']+':'+r['game']
    elif not re.fullmatch(r'img:[a-f0-9]{32}:\d{1,3}',r['signature']):r['signature']=''
    r['included']=row.get('included',True) is True and r['result']!='remake'
    return r
def dump(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def now():return time.time_ns()//1000000
def rows_csv(rows):
    keys=['included','played','champ','mode','role','result','k','d','a','kd','kda','score','scoreType','runes','secondary','items','duration','cs','kp','damage','gold','patch','game','server','source','note']
    headers='已计入,对局时间,英雄,模式,位置,胜负,击杀,死亡,助攻,K/D,KDA,Akari 评分,评分来源,符文,副系,终局装备,时长（秒）,补刀,参团率（%）,英雄伤害,经济,版本,对局编号,平台,数据来源,备注'.split(',')
    f=io.StringIO(newline='');export=csv.writer(f)
    keys.extend(['primary','offense','flex','defense','footwear','shoeOrder','firstBig','build','buildSource','pressure'])
    headers.extend(['主系','进攻碎片','灵活碎片','防御碎片','神奇之鞋','三速鞋顺序','首件大装','成装顺序','顺序来源','对线感受'])
    export.writerow(headers)
    def show(what,k):return CAT[what].get(k,{}).get('name','#'+k) if k else ''
    def safe(x):
        if isinstance(x,str) and x.lstrip().startswith(('=','+','-','@','\t','\r')):return "'"+x
        return x
    for r in rows:
        v={**r,'included':'是' if r['included'] else '否','played':r['played'].replace('T',' '),
           'champ':show('champions',r['champ']),'secondary':show('runes',r['secondary']),
           'items':' / '.join(show('items',a) for a in r['items']),'runes':' / '.join(show('runes',a) for a in r['runes']),
           'source':dict(image='截图',manual='手动',file='对局文件',window='Akari 窗口',akari='Akari 索引',client='本机客户端').get(r['source'],''),
           'scoreType':dict(screen='截图识别',manual='手动',reported='对局文件',akari15='Akari 1.5 复算').get(r['scoreType'],''),
           'result':dict(win='胜利',loss='失败',remake='重开')[r['result']]}
        v['primary']=show('runes',primary(r))
        for k,shard in zip(['offense','flex','defense'],r.get('shards',[])):
            v[k]=RULES['shards'][shard][0] if shard else ''
        v['footwear']={'yes':'带','no':'未带','':'未知'}[footwear(r)]
        v['shoeOrder']=ORDERS[r.get('shoeOrder','')]
        v['pressure']=PRESSURE[r.get('pressure','')]
        v['buildSource']={'manual':'本人确认','timeline':'时间线','image':'截图待确认','partial':'时间线待确认'}.get(r.get('buildSource'),'')
        build=r.get('build') or []
        verified=r.get('buildSource') in ('manual','timeline')
        v['firstBig']=next((show('items',x['id']) for x in build if x['id'] in LEGEND),'') if verified else ''
        v['build']=' → '.join(show('items',x['id'])+(' %02d:%02d'%(x['at']//60000,x['at']//1000%60) if x.get('at') is not None else '') for x in build)
        for key,n in [('kd',r['k']),('kda',r['k']+r['a'])]:v[key]=round(n/r['d'],2) if r['d'] else ('完美' if n else '—')
        export.writerow([safe(v.get(k)) for k in keys])
    return '\ufeff'+f.getvalue()

class Library:
    def __init__(self,path):
        self.path=Path(path)
        self.path.parent.mkdir(exist_ok=True,parents=True)
        self.db=sqlite3.connect(self.path,timeout=5)
        self.db.execute('PRAGMA trusted_schema=OFF')
        self.db.execute('CREATE TABLE IF NOT EXISTS matches (uid TEXT PRIMARY KEY, signature TEXT, body TEXT NOT NULL, stamp INTEGER NOT NULL, revision INTEGER NOT NULL)')
        self.db.execute("CREATE UNIQUE INDEX IF NOT EXISTS unique_source ON matches(signature) WHERE signature != ''")
        self.db.commit()
    def all(self):
        return [dict(json.loads(body),uid=uid,created=stamp,revision=rev) for uid,body,stamp,rev in self.db.execute('SELECT uid,body,stamp,revision FROM matches ORDER BY stamp DESC,rowid DESC')]
    def save(self,records,restore=False):
        if not isinstance(records,list) or not 1<=len(records)<=25000:raise Problem('请选择要保存的对局')
        # Validate the complete batch before opening the write transaction.
        prepared=[(row,clean(row)) for row in records]
        stored=[];skipped=0
        with self.db:
            for old,r in prepared:
                stamp=now()
                uid=old.get('uid') if restore else ''
                if not isinstance(uid,str) or not re.fullmatch('[0-9a-f]{32}',uid):uid=uuid.uuid4().hex
                if restore and type(old.get('created'))==int and 0<old['created']<10**14:stamp=old['created']
                try:
                    self.db.execute('INSERT INTO matches VALUES (?,?,?,?,?)',(uid,r['signature'],dump(r),stamp,1))
                    stored.append(uid)
                except sqlite3.IntegrityError:skipped+=1
        return {'added':len(stored),'skipped':skipped,'ids':stored}
    def edit(self,record):
        uid=record.get('uid')
        r=clean(record)
        prev=self.db.execute('SELECT body FROM matches WHERE uid=?',(uid,)).fetchone()
        if not prev:raise Problem('记录不存在，请刷新')
        original=json.loads(prev[0])
        if r['scoreType']=='akari15' and original['score']==r['score'] and any(original[k]!=r[k] for k in ('k','d','a','cs','gold','damage','result','duration','champ')):
            r.update(score=None,scoreType='')
        with self.db:
            try:
                cur=self.db.execute('UPDATE matches SET signature=?,body=?,revision=revision+1 WHERE uid=? AND revision=?',(r['signature'],dump(r),uid,record.get('revision')))
            except sqlite3.IntegrityError:raise Problem('这局已保存在库中，不能合并成重复记录')
            if cur.rowcount!=1:raise Problem('数据已更改，请刷新后再编辑')
        return {'saved':True}
    def include(self,ids,enabled):
        if type(ids)!=list or type(enabled)!=bool:raise Problem('无效的场次选择')
        count=0
        with self.db:
            for uid in set(ids):
                v=self.db.execute('SELECT body FROM matches WHERE uid=?',(uid,)).fetchone()
                if not v:continue
                r=json.loads(v[0])
                if r['result']=='remake' or r['included']==enabled:continue
                r['included']=enabled
                self.db.execute('UPDATE matches SET body=?,revision=revision+1 WHERE uid=?',(dump(r),uid))
                count+=1
        return {'changed':count}
    def backup(self):
        return {'kind':'rift-journal','version':1,'madeAt':datetime.now().isoformat(timespec='seconds'),'records':self.all()}
    def restore(self,raw):
        try:backup=json.loads(raw)
        except (ValueError,TypeError):raise Problem('备份文件格式不正确')
        if type(backup)!=dict or backup.get('kind')!='rift-journal' or backup.get('version')!=1:raise Problem('请选择由峡谷手记导出的 JSON 备份')
        if backup.get('records')==[]:return {'added':0,'skipped':0}
        return self.save(backup.get('records'),True)
