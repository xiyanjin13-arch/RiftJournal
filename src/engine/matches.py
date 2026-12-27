"""Read standard Riot / League Akari match structures into one personal record per game."""
from __future__ import annotations
from pathlib import Path
from datetime import datetime
from hashlib import sha256
import json,math,re
ROOT=Path(__file__).resolve().parents[1]
from builds import CAT,read_timeline,stat_shards,primary
QUEUES={400:'匹配',420:'单双排位',430:'匹配',440:'灵活排位',450:'极地大乱斗',480:'快速模式',490:'快速模式',700:'冠军杯赛',720:'冠军杯大乱斗',900:'无限火力',1020:'克隆大作战',1700:'斗魂竞技场',1750:'斗魂竞技场',1900:'无限火力',2300:'乱斗模式',2400:'海克斯大乱斗'}
Q_TYPES={'RANKED_SOLO_5x5':'单双排位','RANKED_FLEX_SR':'灵活排位','ARAM_UNRANKED_5x5':'极地大乱斗','NORMAL':'匹配','NORMAL_DRAFT':'匹配','ARAM':'极地大乱斗','NORMAL_5x5_BLIND':'匹配','NORMAL_5x5_DRAFT':'匹配','URF':'无限火力','CHERRY':'斗魂竞技场','KIWI':'海克斯大乱斗','SWIFTPLAY':'快速模式','PRACTICETOOL':'训练模式','CUSTOM_GAME':'自定义'}
ROLES={'TOP':'上路','JUNGLE':'打野','MIDDLE':'中路','MID':'中路','BOT':'下路','BOTTOM':'下路','UTILITY':'辅助','SUPPORT':'辅助','DUO_SUPPORT':'辅助','DUO_CARRY':'下路'}
def num(v):
    if v is None or type(v)==bool:return None
    try:
        n=float(v)
        return int(n) if math.isfinite(n) and n==int(n) else None
    except (ValueError,TypeError,OverflowError):return None
def sid(x):
    n=num(x)
    return str(n) if n and 0<n<10**22 else ''
def clean_platform(x):return re.sub('[^0-9a-zA-Z_-]','',str(x or ''))[:24].upper()
def who(m):
    flat=m.get('player',m)
    return str(flat.get('puuid') or '') if type(flat)==dict else ''
def mode(game):
    n=num(game.get('queueId'))
    code=str(game.get('gameMode') or '')
    if code=='CLASSIC' and n==0:return '自定义'
    return QUEUES.get(n) or Q_TYPES.get(code) or code[:30] or ''
def role(p):
    stats=p.get('timeline') or {}
    data=[p.get('teamPosition'),p.get('individualPosition'),stats.get('role'),p.get('role'),stats.get('lane'),p.get('lane')]
    return next((ROLES.get(a) for a in data if a in ROLES),'')
def team_key(p,game):
    if game.get('gameMode')=='CHERRY':return p.get('stats',p).get('playerSubteamId')
    return p.get('teamId')
def outcome(game,stats):
    if stats.get('gameEndedInEarlySurrender') or str(game.get('endOfGameResult') or '').startswith('Abort_'):return 'remake'
    if stats.get('teamEarlySurrendered') or stats.get('win') in (False,'Fail','Loss','false','FAIL'):return 'loss'
    return 'win' if stats.get('win') in (True,'Win','WIN','true') else ''
def league_score(game, player, team, duration, result):
    """Akari single-game scoring, 1.5 series. Missing team detail cannot support a score.
    Reference equations and thresholds: LeagueAkari dd436f0, data-adapter/analysis/player.
    """
    if result not in ('win','loss') or not duration or duration<1 or len(team)<2:return None
    if num(game.get('queueId')) in (400,420,430,440,450,480,490,700,720,900,2400) and len(team)!=5:return None
    fields=['kills','totalDamageDealtToChampions','totalDamageTaken','goldEarned']
    if any(num(p.get(key)) is None for p in team for key in fields):return None
    if any(num(player.get(k)) is None for k in ['deaths','assists','totalHeal','totalMinionsKilled','neutralMinionsKilled']):return None
    if any(p.get('visionScore') is None for p in team) and any(p.get('visionScore') is not None for p in team):return None
    def value(p,k):return num(p.get(k)) or 0
    def team_total(field):return sum(value(p,field) for p in team)
    def own(field):return value(player,field)
    def relative(field):return own(field)*len(team)/(team_total(field) or 1)
    def linear(v,start,stop,points):return points*max(0,min(1,(v-start)/(stop-start)))
    takedowns=own('kills')+own('assists')
    avg_taken=team_total('totalDamageTaken')/len(team)
    kda=takedowns/(own('deaths') or 1)
    parts=[
        min(1, math.sqrt(max(0,kda-2))*3/7),
        float(result=='win'),
        linear(relative('totalDamageDealtToChampions'),1,2,3),
        linear(relative('totalDamageTaken'),1,2,2),
        linear(own('totalHeal')/(avg_taken or 1),.2,1.4,2),
        linear((own('totalMinionsKilled')+own('neutralMinionsKilled'))*60/duration,5,10,2),
        linear(relative('goldEarned'),1,1.5,2),
        linear(takedowns/(team_total('kills') or 1),.3,1,2),
        linear(relative('visionScore'),1,2,2)]
    return round(sum(parts)+1e-12,2)
def participant_keys(game):
    players=game.get('participants') or []
    identity={row.get('participantId'):row.get('player') or {} for row in game.get('participantIdentities',[]) if type(row)==dict}
    return [(p,identity.get(p.get('participantId'),p)) for p in players if type(p)==dict]
def select_self(game,puuid):
    if not puuid:return None
    match=[p for p,identity in participant_keys(game) if (who(identity) or who(p))==puuid]
    return match[0] if len(match)==1 else None

def as_row(game,p,source='file',index=0):
    s=p.get('stats') or p
    gameid=sid(game.get('gameId'))
    day=''
    epoch=num(game.get('gameCreation') or game.get('gameStartTimestamp'))
    if epoch and epoch>10**11:epoch=epoch/1000
    if epoch and 1104537600<epoch<4102444800:
        day=datetime.fromtimestamp(epoch).strftime('%Y-%m-%dT%H:%M')
    duration=num(game.get('gameDuration'))
    if duration and duration>14400:duration=round(duration/1000)
    tag=team_key(p,game)
    team=[x.get('stats') or x for x in game.get('participants',[]) if tag is not None and team_key(x,game)==tag]
    result=outcome(game,s)
    row={'source':source,'game':gameid,'server':clean_platform(game.get('platformId')),
         'played':day,'duration':duration,'role':role(p),'mode':mode(game),
         'champ':sid(p.get('championId')),'k':num(s.get('kills')),'d':num(s.get('deaths')),'a':num(s.get('assists')),
         'result':result,'damage':num(s.get('totalDamageDealtToChampions')),'gold':num(s.get('goldEarned')),
         'patch':'.'.join(str(game.get('gameVersion','')).split('.')[:2])[:16],
         'items':[sid(s.get(f'item{i}')) for i in range(6) if sid(s.get(f'item{i}'))],
         'runes':[sid(s.get(f'perk{i}')) for i in range(6) if sid(s.get(f'perk{i}'))],
         'secondary':sid(s.get('perkSubStyle')),'hints':[]}
    if s.get('totalMinionsKilled') is not None and s.get('neutralMinionsKilled') is not None:
        row['cs']=(num(s['totalMinionsKilled']) or 0)+(num(s['neutralMinionsKilled']) or 0)
    styles=(p.get('perks') or {}).get('styles') or []
    if styles:
        row['runes']=[sid(t.get('perk')) for tree in styles for t in tree.get('selections',[]) if sid(t.get('perk'))][:6]
        if len(styles)>1:row['secondary']=sid(styles[1].get('style'))
    row['primary']=primary(row) or sid(s.get('perkPrimaryStyle')) or (sid(styles[0].get('style')) if styles else '')
    row['shards']=stat_shards(p)
    if row['mode'] in ('海克斯大乱斗','斗魂竞技场'):
        row.update(runes=[],primary='',secondary='',shards=['','',''])
    if game.get('timeline') or game.get('frames'):
        read_timeline(row,p,game.get('timeline') or game)
    if row['mode'] in ('海克斯大乱斗','斗魂竞技场','极地大乱斗'):row['role']=''
    score=s.get('akariScore',p.get('akariScore'))
    if type(score)==dict:score=score.get('total')
    if type(score) in (int,float) and 0<=score<=100:
        row.update(score=round(score,2),scoreType='reported')
    else:
        calc=league_score(game,s,team,duration,result)
        if calc is not None:row.update(score=calc,scoreType='akari15')
    if len(team)>1 and None not in (row['k'],row['a']) and all(num(a.get('kills')) is not None for a in team):
        denom=sum(num(a['kills']) for a in team)
        if denom and row['k']+row['a']<=denom:row['kp']=round(100*(row['k']+row['a'])/denom,1)
    if row['champ'] not in CAT['champions']:row['hints'].append('该英雄未收录在当前图标库')
    if set(row['items'])-CAT['items'].keys() or set(row['runes'])-CAT['runes'].keys():
        row['hints'].append('未收录的装备或符文会保留原编号')
    if result=='remake':row['hints'].append('重开或中止，不计入胜率')
    if gameid:row['signature']='game:'+row['server']+':'+gameid
    return row

def games_in(body):
    if type(body)==list:games=body
    elif type(body)==dict:
        if 'matches' in body:games=body['matches']
        elif 'games' in body:
            games=body['games']
            if type(games)==dict:games=games.get('games',[])
        else:games=[body]
    else:games=[]
    result=[]
    if type(games)!=list:return []
    for x in games[:250]:
        if type(x)!=dict:continue
        base=x.get('match',x)
        if not isinstance(base,dict):continue
        game=base.get('json',base.get('info',base))
        if type(game)==str:
            try:game=json.loads(game)
            except ValueError:continue
        if type(game)==dict and 'frames' not in game and type(game.get('participants'))==list and 1<=len(game['participants'])<=30:
            if x.get('timeline') and x is not game:game=dict(game,timeline=x['timeline'])
            result.append(game)
    return result

def parse_json(raw):
    """Let the player select their champion for ambiguous files. No IDs or full match payloads persist."""
    body=json.loads(raw)
    games=games_in(body)
    # Match-V5 JSON may be supplied as [match, timeline]. Never pair by file order.
    if isinstance(body,list):
        timelines={str(t['metadata']['matchId']).upper():t for t in body if isinstance(t,dict)
            and isinstance(t.get('metadata'),dict) and t['metadata'].get('matchId')
            and isinstance(t.get('info'),dict) and isinstance(t['info'].get('frames'),list)}
        for g in games:
            k=clean_platform(g.get('platformId'))+'_'+sid(g.get('gameId'))
            if k in timelines:g['timeline']=timelines[k]
    if not games:raise ValueError('没有找到受支持的战绩数据。可打开 LCU、Match-V5 或 SGP 对局 JSON，软件备份请从设置导入。')
    groups=[]
    for g in games:
        players=participant_keys(g)
        if not players:continue
        rows=[]
        for i,(p,ident) in enumerate(players):
            row=as_row(g,p)
            if len(players)>1:
                row['playerHint']=str(ident.get('gameName') or ident.get('riotIdGameName') or ident.get('summonerName') or f'第 {i+1} 位')[:32]
            rows.append(row)
        groups.append({'rows':rows,'chooseOne':len(rows)>1})
    if not groups:raise ValueError('文件不包含可选玩家')
    return groups
