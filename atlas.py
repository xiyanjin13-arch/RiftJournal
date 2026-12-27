"""Build the application's offline Data Dragon catalog and 48px icon atlas."""
from pathlib import Path
from PIL import Image
import json,re,math
ROOT=Path(__file__).parent.resolve()
ref=ROOT/'ref'
out=ROOT/'build'/'web'
out.mkdir(parents=True,exist_ok=True)
def read(f):return json.loads((ref/(f+'.json')).read_text('utf-8'))
champ,items,runes,spells=[read(f) for f in ['champion','item','runesReforged','summoner']]
images=[]
sheets={}
def register(spec):
    if type(spec) is str:
        pic=Image.open(ref/'atlas'/spec).convert('RGBA')
        pic=pic.resize((48,48),Image.Resampling.LANCZOS)
    else:
        file,x,y=spec['sprite'],spec['x'],spec['y']
        if file not in sheets:sheets[file]=Image.open(ref/'atlas'/file).convert('RGBA')
        pic=sheets[file].crop((x,y,x+48,y+48))
    images.append(pic)
    return len(images)-1
def clean(x):
    return re.sub('<[^>]*>', '',x).strip()
def popitem(k):
    row=items['data'][k]
    return (not row.get('maps',{}).get('11',False),int(k)>9999, not row['gold'].get('purchasable',True),-int(row['gold']['total']),int(k))
C={'version':champ['version'],'champions':{},'items':{},'runes':{},'spells':{},'cols':32}
alias={'Ashe':'寒冰','MissFortune':'女枪 好运姐','DrMundo':'蒙多','MonkeyKing':'猴子','Leblanc':'妖姬','Aatrox':'剑魔','Twitch':'老鼠','Annie':'安妮','Anivia':'冰鸟','Alistar':'牛头','JarvanIV':'皇子','Jinx':'金克丝','Ezreal':'EZ','Graves':'男枪','Blitzcrank':'机器人','MasterYi':'剑圣','Kassadin':'卡萨丁','Katarina':'卡特','LeeSin':'瞎子','Renekton':'鳄鱼','Teemo':'提莫','Tristana':'小炮','Sona':'琴女','Soraka':'奶妈','Janna':'风女','Lulu':'璐璐','Nami':'娜美','Lux':'光辉','Seraphine':'歌姬','Vayne':'VN','XinZhao':'赵信','Yuumi':'猫咪','Zilean':'时光','Neeko':'妮蔻','Yasuo':'亚索','KogMaw':'大嘴','Caitlyn':'女警','Orianna':'发条','Morgana':'莫甘娜','Malphite':'石头人','Nasus':'狗头','Sett':'腕豪','Aphelios':'厄斐琉斯','Syndra':'球女','Thresh':'锤石','Garen':'盖伦','Leona':'日女','Riven':'瑞文','Gangplank':'船长','Irelia':'刀妹','Fiora':'剑姬','Kaisa':'卡莎','Fizz':'小鱼人','Darius':'诺手','Rumble':'兰博','Vladimir':'吸血鬼'}
for k,r in champ['data'].items():
    name=r['title'] or r['name']
    C['champions'][r['key']]=dict(name=name,title=r['name'],key=k,alias=alias.get(k,''),i=register(r['image']))
seen={}
for k in sorted(items['data'],key=popitem):
    r=items['data'][k]
    name=clean(r['name']) or '#'+k
    main=seen.setdefault(name,k)
    C['items'][k]=dict(name=name,canonical=main,i=register(r['image']),gold=r['gold']['total'],alias=r.get('colloq','').strip(';').replace(';',' '),rift=bool(r.get('maps',{}).get('11',False)),boots='Boots' in r.get('tags',[]))
for t in runes:
    for slot,entries in enumerate([[t]]+[s['runes'] for s in t['slots']],-1):
        for r in entries:
            key=str(r['id'])
            C['runes'][key]=dict(name=r['name'],key=r['key'],i=register('rune'+key+'.png'),tree=str(t['id']),slot=slot)
for r in spells['data'].values():
    C['spells'][r['key']]=dict(name=r['name'],i=register(r['image']))
atlas=Image.new('RGBA',(C['cols']*48,math.ceil(len(images)/C['cols'])*48))
for i,im in enumerate(images):atlas.paste(im,(48*(i%C['cols']),48*(i//C['cols'])))
atlas.save(out/'icons.png',compress_level=7)
(out/'catalog.json').write_text(json.dumps(C,ensure_ascii=False,separators=(',',':')),'utf-8')
print('Items',len(C['items']),len(seen),'runes/trees',len(C['runes']),'champions',len(C['champions']),atlas.size)
