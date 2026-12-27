"""Opt-in, read-only current-account import. Never return session information to the web layer."""
from __future__ import annotations
from pathlib import Path
from collections import defaultdict
import base64,os,sqlite3,re,ssl,http.client,json,time
from matches import ROOT,Q_TYPES,select_self,games_in,sid,clean_platform,as_row,who,participant_keys
from hashlib import sha256
from builds import read_timeline

class LocalError(Exception):pass
def akari_rows(self_id=None, path=None, limit=300):
    """The local database is an index, not a source for full player statistics."""
    db=path or Path(os.environ.get('APPDATA',''))/'league-akari'/'LeagueAkari.db'
    if not db.is_file():return [],'本机没有找到 League Akari 的对局索引'
    uri=db.resolve().as_uri()+'?mode=ro&immutable=1'
    try:
        with sqlite3.connect(uri,uri=True,timeout=1) as con:
            con.execute('PRAGMA query_only=ON')
            con.execute('PRAGMA trusted_schema=OFF')
            names={x[1] for x in con.execute("PRAGMA table_info('EncounteredGames')")}
            if not {'gameId','selfPuuid','updateAt','rsoPlatformId'}.issubset(names):return [],'此版本的本机索引结构暂不支持'
            queue='max(queueType)' if 'queueType' in names else "''"
            where='where selfPuuid = ?' if self_id else ''
            sql=f'''SELECT gameId, rsoPlatformId, max(updateAt), {queue}, selfPuuid
                    FROM EncounteredGames {where}
                    GROUP BY gameId, rsoPlatformId, selfPuuid ORDER BY max(updateAt) DESC LIMIT ?'''
            raw=con.execute(sql,[self_id,limit] if self_id else [limit]).fetchall()
        con.close()
    except (sqlite3.Error,OSError):
        return [],'Akari 索引读取失败，可先用截图导入'
    result=[];people={}
    for n,platform,ts,queue,person in raw:
        gid=sid(n)
        if not gid or not person:continue
        alias=people.setdefault(person,len(people)+1)
        result.append(dict(game=gid,server=clean_platform(platform),
            recorded=str(ts)[:16] if type(ts)==str and re.fullmatch(r'[T :\d.+Z-]+',ts) else '',
            mode=Q_TYPES.get(str(queue),''),account=alias))
    return result,('' if result else '本机索引中没有该账号的对局')
def index():
    rs,msg=akari_rows()
    return dict(rows=rs,notice=msg)

def active_client_paths():
    # Only processes with these two game-client names can supply a local installation path.
    import ctypes as ct
    from ctypes import wintypes as w
    lib=ct.WinDLL('kernel32',use_last_error=True)
    class Proc(ct.Structure):
        _fields_=[('size',w.DWORD),('refs',w.DWORD),('pid',w.DWORD),('heap',ct.c_size_t),
        ('module',w.DWORD),('threads',w.DWORD),('parent',w.DWORD),('priority',w.LONG),('flags',w.DWORD),('exe',w.WCHAR*260)]
    def fn(name,ret,*args):
        f=getattr(lib,name);f.restype=ret;f.argtypes=args;return f
    close=fn('CloseHandle',w.BOOL,w.HANDLE)
    snapshot=fn('CreateToolhelp32Snapshot',w.HANDLE,w.DWORD,w.DWORD)(2,0)
    if snapshot in (None,ct.c_void_p(-1).value):return {}
    first=fn('Process32FirstW',w.BOOL,w.HANDLE,ct.POINTER(Proc))
    nxt=fn('Process32NextW',w.BOOL,w.HANDLE,ct.POINTER(Proc))
    get=fn('QueryFullProcessImageNameW',w.BOOL,w.HANDLE,w.DWORD,w.LPWSTR,ct.POINTER(w.DWORD))
    op=fn('OpenProcess',w.HANDLE,w.DWORD,w.BOOL,w.DWORD)
    ret={}
    try:
        entry=Proc();entry.size=ct.sizeof(entry)
        ok=first(snapshot,ct.byref(entry))
        while ok:
            if entry.exe.lower() in ('leagueclient.exe','leagueclientux.exe'):
                handle=op(0x1000,False,entry.pid)
                if handle:
                    try:
                        buf=ct.create_unicode_buffer(32768);size=w.DWORD(32768)
                        if get(handle,0,buf,ct.byref(size)):ret[entry.pid]=Path(buf.value)
                    finally:close(handle)
            ok=nxt(snapshot,ct.byref(entry))
    finally:close(snapshot)
    return ret

class Session:
    def __init__(self):
        running=active_client_paths()
        if not running:raise LocalError('没有检测到运行中的英雄联盟客户端。请登录并停在大厅，再点读取。也可直接导入截图。')
        options={}
        for exe in running.values():
            file=exe.parent/'lockfile'
            try:
                if not file.is_file() or file.stat().st_size>1024 or file.is_symlink():continue
                name,pid,port,secret,scheme=file.read_text('utf-8').strip().split(':')
                if name.lower() not in ('leagueclient','leagueclientux') or scheme!='https':continue
                if int(pid) not in running or running[int(pid)].parent!=file.parent:continue
                if not 1024<=int(port)<=65535 or not secret:continue
                options[port]=secret
            except (OSError,ValueError):continue
        if not options:raise LocalError('暂时无法使用本地客户端接口。请确认已进入大厅，或使用战绩截图。')
        if len(options)!=1:raise LocalError('检测到多个客户端，请只保留要导入的账号再试。')
        port,secret=next(iter(options.items()))
        self.port=int(port)
        self._auth='Basic '+base64.b64encode(('riot:'+secret).encode()).decode('ascii')
        ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        ctx.load_verify_locations(cafile=str(ROOT/'licenses'/'riotgames.pem'))
        # Riot issues local service certificates using its private CA. Restrict the host to loopback.
        ctx.minimum_version=ssl.TLSVersion.TLSv1_2
        self._ssl=ctx
        player=self.get('/lol-summoner/v1/current-summoner')
        self.me=who(player) if type(player)==dict else ''
        if not self.me or not re.fullmatch(r'[A-Za-z0-9_-]{8,160}',self.me):raise LocalError('客户端未返回当前登录的召唤师，请稍后重试。')
    def get(self,path):
        permitted=('/lol-summoner/v1/current-summoner','/lol-match-history/v1/products/lol/current-summoner/matches')
        if path not in permitted and not re.fullmatch(r'/lol-match-history/v1/(?:games|game-timelines)/[0-9]{1,21}',path):
            raise LocalError('不支持该本机查询')
        con=http.client.HTTPSConnection('127.0.0.1',self.port,context=self._ssl,timeout=5)
        try:
            con.request('GET',path,headers={'Authorization':self._auth,'Accept':'application/json'})
            resp=con.getresponse()
            if resp.status!=200:
                raise LocalError('本机客户端暂未提供该数据（HTTP '+str(resp.status)+'），可使用截图。')
            payload=resp.read(16*1024*1024+1)
            if len(payload)>16*1024*1024:raise LocalError('客户端返回的数据过大')
            return json.loads(payload)
        except ssl.SSLError:raise LocalError('客户端证书校验未通过，已停止读取。可改用截图或战绩文件。') from None
        except (OSError,http.client.HTTPException,ValueError):raise LocalError('本机客户端暂时没有响应，请稍后重试。') from None
        finally:con.close()

class Connector:
    """Requests may only resolve IDs belonging to the latest current-account read."""
    def __init__(self):
        self._allowed={}
        self._me=''
    def recent(self,session=None,index_path=None):
        self._allowed={};self._me=''
        api=session or Session()
        local,notice=akari_rows(api.me,index_path)
        from_akari={(r['server'],r['game']):r for r in local}
        try:
            raw=api.get('/lol-match-history/v1/products/lol/current-summoner/matches')
            games=games_in(raw)
        except LocalError:
            if not local:raise
            games=[];notice='客户端近期列表不可用，仍可勾选 Akari 索引中的场次来读取详情。'
        self._me=api.me
        rows=[];seen=set()
        active_servers=set()
        for g in games[:100]:
            p=select_self(g,api.me)
            if p is None:continue
            r=as_row(g,p,'client')
            gid=r['game'];platform=r['server']
            if not gid or (platform,gid) in seen:continue
            if platform:active_servers.add(platform)
            if (platform,gid) in from_akari or ('',gid) in from_akari:r['source']='akari'
            seen.add((platform,gid))
            self._allowed[gid]=platform
            r['needsDetail']=r.get('result')!='remake' and (r.get('score') is None or not r.get('buildSource'))
            rows.append(r)
        for s in local:
            key=(s['server'],s['game'])
            if key in seen or s['game'] in self._allowed or active_servers and s['server'] and s['server'] not in active_servers:continue
            self._allowed[s['game']]=s['server']
            rows.append(dict(game=s['game'],server=s['server'],mode=s['mode'],recorded=s['recorded'],source='akari',needsDetail=True,indexOnly=True))
        if not rows:raise LocalError('没有找到可验证为当前账号的历史对局。可导入 Akari 战绩卡截图。')
        return dict(rows=rows,notice=notice,akariCount=len(local))
    def details(self,ids,session=None):
        wanted=list(dict.fromkeys(sid(g) for g in ids))
        if not self._me or not wanted or len(wanted)>30 or any(g not in self._allowed for g in wanted):
            raise LocalError('请从当前账号的候选列表中勾选 1 至 30 局')
        api=session or Session()
        if self._me!=api.me:raise LocalError('登录账号已经变化，请重新读取列表。')
        results=[];missed=[];failures=0
        for i,gid in enumerate(wanted):
            if failures>=3:
                missed.extend(wanted[i:]);break
            try:
                g=api.get('/lol-match-history/v1/games/'+gid)
                p=select_self(g,api.me)
                if p is None or sid(g.get('gameId'))!=gid or not self._allowed[gid] in ('',clean_platform(g.get('platformId'))):
                    missed.append(gid);continue
                row=as_row(g,p,'client')
                if not row.get('buildSource') and row.get('result')!='remake':
                    try:
                        read_timeline(row,p,api.get('/lol-match-history/v1/game-timelines/'+gid))
                    except (LocalError,TypeError,KeyError,ValueError,AttributeError):
                        pass
                    if not row.get('buildSource'):
                        row['hints'].append('客户端未提供本人购买记录，可补充构建页截图或手动标记')
                results.append(row)
                failures=0
            except (LocalError,TypeError,KeyError,ValueError,AttributeError):
                missed.append(gid);failures+=1
            if i+1<len(wanted):time.sleep(.12)
        return dict(rows=results,missed=missed)
