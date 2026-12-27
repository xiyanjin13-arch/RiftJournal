'use strict';
// Scope is a view over the local library. Changing a preference never edits stored matches.
const PROFILE_KEY='rift.journal.scope.v1';
const SOLO='单双排位';
const queueOf=r=>[SOLO,'单双排','单排/双排','单排/双排位','单/双排','RANKED_SOLO_5x5'].includes(r.mode)?SOLO:r.mode||'未填写';
const heroTitle=id=>id==='37'?'琴女':nameOf('champions',id);
const roleDefault=id=>prefs().lanes[id]||'';
const prefs=()=>state.demo?state.demoProfile:state.profile;
const validHero=id=>typeof id==='string'&&/^\d+$/.test(id)&&(CAT.champions[id]||activeRows().some(r=>r.champ===id));
function queueChoices(){
 const extra=activeRows().map(queueOf).filter(x=>!modes.includes(x));
 return unique(['全部模式',...modes,...extra,'未填写']);
}
function writeProfile(){
 if(!state.demo)try{localStorage.setItem(PROFILE_KEY,JSON.stringify(state.profile))}
 catch{toast('偏好设置仅在本次使用中生效','info')}
}
function loadProfile(){
 let saved;
 try{saved=JSON.parse(localStorage.getItem(PROFILE_KEY))}catch{}
 const known=state.all.some(r=>['37','77'].includes(r.champ));
 const legacy=known&&!saved;
 // v1.2 used two fixed shortcuts. Seed these only on upgrade, never on a clean install.
 const initial=legacy?{pins:['77','37'],lanes:{'77':'打野','37':'辅助'},mode:SOLO}:{};
 const src=saved||initial;
 const pins=Array.isArray(src.pins)?unique(src.pins.filter(validHero)).slice(0,4):[];
 const lanes={};
 for(const [id,role] of Object.entries(src.lanes||{}))if(validHero(id)&&roles.includes(role))lanes[id]=role;
 const recent=state.all.filter(r=>r.included&&r.result!=='remake').sort(newest);
 const mode=queueChoices().includes(src.mode)?src.mode:recent.length&&!recent.some(r=>queueOf(r)===SOLO)?queueOf(recent[0]):SOLO;
 state.profile={pins,lanes,mode,last:validHero(src.last)?src.last:''};
 writeProfile();
}
function demoPreferences(){
 return {pins:['77','37','267'],lanes:{'77':'打野','37':'辅助','267':'辅助'},mode:SOLO,last:'37'};
}
function heroCounts(){
 const counts=new Map();
 for(const r of activeRows())counts.set(r.champ,(counts.get(r.champ)||0)+1);
 return counts;
}
function topHeroes(){
 const p=prefs();
 if(p.pins.length)return p.pins;
 return [...heroCounts()].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([id])=>id);
}
function focusedHero(){
 if(state.hero)return state.hero;
 const p=prefs();
 const recent=activeRows().filter(r=>r.included&&r.result!=='remake').sort(newest);
 const best=recent.find(r=>(p.mode==='全部模式'||queueOf(r)===p.mode)&&(!roleDefault(r.champ)||!r.role||r.role===roleDefault(r.champ)));
 state.hero=p.last||best?.champ||recent[0]?.champ||topHeroes()[0]||'';
 return state.hero;
}
function hasLanes(mode){
 return !['极地大乱斗','海克斯大乱斗','斗魂竞技场'].includes(mode);
}
function personalRows(rows){
 const id=focusedHero(),p=prefs(),role=state.focusLane||roleDefault(id)||'any';
 return rows.filter(r=>r.champ===id&&(p.mode==='全部模式'||queueOf(r)===p.mode)&&
   (!hasLanes(p.mode)||role==='any'||(r.role||(hasLanes(queueOf(r))?roleDefault(id):''))===role));
}
function resetStudy(){
 state.orderPressure='';state.orderMagic='all';state.firstItem='';state.pendingPage=1;state.pairs=[];
 state.compareSearch='';state.comparePage=1;state.duoA='';state.duoB='';
}
function chooseHero(id){
 if(state.route==='library'){state.libHero=id;state.query='';state.marked.clear()}
 else{
   state.hero=id;prefs().last=id;state.focusLane='';resetStudy();writeProfile();
 }
 state.page=state.comparePage=1;
 render();
}
function heroSelect(){
 const lib=state.route==='library',sel=lib?state.libHero||'':focusedHero();
 const hero=id=>`<button type="button" data-act="hero" data-v="${h(id)}" class="main-hero" aria-label="${h(heroTitle(id))}" aria-pressed="${sel===id}" title="${h(heroTitle(id))}">${pic('champions',id,35)}<span class="hero-text">${h(heroTitle(id))}<small>${h(roleDefault(id)||'全部位置')}</small></span>${id===sel?icon('CircleCheck',15):''}</button>`;
 const all=`<button type="button" class="all-records" data-act="hero" data-v="" aria-pressed="${!sel}">全库</button>`;
 const ids=topHeroes().slice();
 if(sel&&!ids.includes(sel))ids.push(sel);
 return `<div class="main-heroes">${lib?all:''}${ids.map(hero).join('')}${btn('heroes','英雄池','Search','small ghost hero-browse','title="搜索任意英雄、固定头像和设置默认位置"')}</div>`;
}
function laneControl(){
 if(state.route==='library')return '';
 const def=roleDefault(focusedHero()),m=prefs().mode;
 const pos=select([['',def?def+'（默认）':'全部位置'],...roles.filter(r=>r!==def),...(def?[['any','全部位置']]:[])],state.focusLane||'','id="focusLane" aria-label="统计位置"');
 return select(queueChoices(),m,'id="focusQueue" aria-label="统计模式"')+(hasLanes(m)?pos:'');
}
function defaultHint(){
 if(state.route==='library'||!hasLanes(prefs().mode))return '';
 const def=roleDefault(focusedHero());
 if(!def||state.focusLane)return '';
 const n=included().filter(r=>!r.role).length;
 return n?`<span class="inferred-count" title="位置未填写，按英雄默认位置统计。可在对局库修正。">含 ${n} 场默认${def}</span>`:'';
}
function openHeroes(){
 modal={type:'heroes',q:'',counts:heroCounts()};
 const selected=(state.route==='library'?state.libHero:'')||focusedHero();
 modal.selected=selected;
 const hint=state.demo?'示例设置仅在本次体验中生效。':'固定最多四个英雄。未固定时按对局库场次自动排列。';
 const body=`<div class="pool-tools"><div class="search">${icon('Search',17)}<input autocomplete="off" id="poolQuery" placeholder="输入名称、称号、别名或英文名" aria-label="搜索英雄"></div>
 <div class="pool-count"></div></div><div id="poolPins"></div><div id="poolList"></div>`;
 enterDialog(dialog('我的英雄池',body,`<span class="muted">点头像切换，书签固定到常用栏</span><span class="side-fill"></span>${btn('close','完成','Check','primary')}`,'pool-dialog',hint));
 drawPins();drawPool();showFocus('#poolQuery');
}
function drawPins(){
 const ids=unique([...prefs().pins,modal.selected].filter(Boolean));
 $('#poolPins').innerHTML=ids.length?`<div class="pool-caption">默认位置 <span>缺少位置的对局按此统计，原始记录不变</span></div><div class="pin-grid">${ids.map(id=>`<div class="pin-line">${pic('champions',id,26)}<strong title="${h(heroTitle(id))}">${h(heroTitle(id))}</strong>${select([['','全部位置'],...roles],roleDefault(id),`data-lane-hero="${h(id)}" aria-label="${h(heroTitle(id))}默认位置"`)}</div>`).join('')}</div>`:'';
}
function drawPool(){
 const {counts,q}=modal,p=prefs(),list=$('#poolList'),pos=list.scrollTop;
 const query=q.toLowerCase().replace(/[\s·.']/g,'');
 const available=unique([...keys(CAT.champions),...counts.keys()]).filter(id=>{
   const c=CAT.champions[id]||{};
   return [id,c.name,c.alias,c.title,c.key].join(' ').toLowerCase().replace(/[\s·.']/g,'').includes(query);
 }).sort((a,b)=>Number(p.pins.includes(b))-Number(p.pins.includes(a))||((counts.get(b)||0)-(counts.get(a)||0))||heroTitle(a).localeCompare(heroTitle(b),'zh-CN'));
 $('.pool-count').textContent=`${available.length} 位英雄 · 已固定 ${p.pins.length} / 4`;
 list.innerHTML=available.map(id=>{
    const pinned=p.pins.includes(id);
    return `<div class="pool-cell ${id===modal.selected?'current':''}"><button data-act="poolSelect" data-v="${h(id)}" title="切换到${h(heroTitle(id))}">${pic('champions',id,34)}<span>${h(heroTitle(id))}<small>${counts.get(id)||0} 场</small></span></button>${ib('pinHero','Bookmark',(pinned?'取消固定':'固定')+heroTitle(id),`data-v="${h(id)}" aria-pressed="${pinned}"`)}</div>`;
 }).join('')||noRows('没有匹配的英雄');
 list.scrollTop=pos;
}
function togglePin(id){
 const p=prefs();
 if(p.pins.includes(id))p.pins=p.pins.filter(i=>i!==id);
 else if(p.pins.length<4)p.pins.push(id);
 else{toast('已固定四个英雄，先取消一个书签即可更换。','info');return}
 writeProfile();drawPins();drawPool();render();
}
function setHomeLane(id,value){
 if(value)prefs().lanes[id]=value;
 else delete prefs().lanes[id];
 if(id===focusedHero()){state.focusLane='';resetStudy()}
 writeProfile();render();
}
