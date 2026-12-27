'use strict';
// A rune is identified by its path and its row. The three shards never participate in that key.
let RULES;
const SHARD_ROWS=['进攻','灵活','防御'];
const ORDER_NAMES={before:'先出三速鞋',after:'首件后出三速鞋',none:'未出三速鞋',unfinished:'未完成首件大装','':'顺序未知'};
const PRESSURE={'':'未标记',hard:'对线吃力',normal:'对线平稳',easy:'对线轻松'};
const MAGIC={'':'符文未知',yes:'带神奇之鞋',no:'未带神奇之鞋'};
const PATH_COLORS={'8000':'#edc57e','8100':'#ff8286','8200':'#a9aeff','8400':'#7dd9a2','8300':'#72dcf6'};
const hasBig=k=>RULES.legendary.includes(canonical(k));
const hasBoot=k=>RULES.boots.includes(canonical(k));
const verified=r=>['manual','timeline'].includes(r.buildSource);
const orderOf=r=>verified(r)?r.shoeOrder||'':'';
const recordedOrder=r=>!!(orderOf(r)||verified(r)&&r.build?.length);
function orderLabel(r){
 if(orderOf(r))return ORDER_NAMES[orderOf(r)];
 if(!r.build?.length)return ORDER_NAMES[''];
 return verified(r)?'已记录 '+r.build.length+' 件':'顺序待核对';
}
const bigItems=r=>verified(r)?(r.build||[]).filter(x=>hasBig(x.id)).map(x=>canonical(x.id)):[];
const runeInfo=k=>CAT.runes[k]||{};
function runePlan(r){
 const list=r.runes||[],core=coreOf(r);
 let main=runeInfo(core).tree||r.primary||'',sub=r.secondary||'';
 const paths=unique(list.map(k=>runeInfo(k).tree).filter(k=>RULES.paths[k]));
 if(!main&&sub)main=paths.find(k=>k!==sub)||'';
 if(!sub&&main)sub=paths.find(k=>k!==main)||'';
 const at=(path,slot)=>list.find(k=>path&&runeInfo(k).tree===path&&runeInfo(k).slot===slot)||'';
 const a=[0,1,2,3].map(i=>at(main,i)),b=[1,2,3].map(i=>at(sub,i));
 const seen=unique([...a,...b].filter(Boolean));
 const extra=list.filter(k=>!seen.includes(k));
 const complete=!!main&&!!sub&&main!==sub&&a.every(Boolean)&&b.filter(Boolean).length===2&&list.length===6&&!extra.length;
 return {main,sub,a,b,complete,extra,ordered:[...seen,...extra]};
}
function certainMagic(r){
 const k=r.runes||[];
 if(k.includes('8304'))return 'yes';
 const p=runePlan(r);
 if((RULES.paths[p.main]&&RULES.paths[p.sub]&&p.main!==p.sub&&![p.main,p.sub].includes('8300'))||k.includes('8306')||k.includes('8321')||p.sub==='8300'&&p.b.filter(Boolean).length===2)return 'no';
 return '';
}
const magicOf=r=>certainMagic(r)||r.footwear||'';
function shardPic(k,size=28){
 const stat=RULES.shards[k];
 return stat?`<img class="stat-icon" width="${size}" height="${size}" src="shards/${k}.png" alt="${stat[0]}" title="${stat[0]} · ${stat[1]}">`:`<span class="pic blank runes" style="--sz:${size}px"></span>`;
}
function orderGuess(build){
 const first=build.findIndex(e=>hasBig(e.id)),swift=build.findIndex(e=>e.id==='3009');
 return first>=0&&swift>=0?(swift<first?'before':'after'):'';
}
function rowTabs(r,read=false){
 const shardCount=(r.shards||[]).filter(Boolean).length;
 const tab=modal.tab||'base';
 const items=[['base','对局信息','NotebookText',''],['tree','符文树','Layers',r.runes.length+'/6'],['shard','符文碎片','Diamond',shardCount+'/3'],['order','出装顺序','ListChecks',recordedOrder(r)?'已记录':r.build?.length?'待核对':'']];
 return `<nav class="row-tabs" aria-label="对局分页">${items.map(([v,t,g,msg])=>`<button type="button" data-act="rowTab" data-v="${v}" aria-pressed="${tab===v}" class="${tab===v?'active':''}">${icon(g,16)}${t}${msg?`<small>${msg}</small>`:''}</button>`).join('')}</nav>`;
}
function kitPreview(r,read=false){
 const p=runePlan(r);
 const group=(which,id,choices)=>{
  const list=choices.filter(Boolean);
  return `<div class="mini-path" style="--tone:${PATH_COLORS[id]||'#92a2b7'}"><span>${which}</span>${id?pic('runes',id,23):''}<b>${h(id?nameOf('runes',id):'未选择')}</b><div class="strip">${list.map(k=>pic('runes',k,25)).join('')||'<small>未记录</small>'}</div></div>`;
 };
 return `<button type="button" class="kit-preview" data-act="rowTab" data-v="tree"><div>${group('主系',p.main,p.a)}${group('副系',p.sub,p.b)}${p.extra.length?`<div class="mini-path extra">待核对 ${p.extra.map(k=>pic('runes',k,22)).join('')}</div>`:''}</div><span class="link-action">${read?'查看':'点选'}符文树 ${icon('ChevronRight',15)}</span></button>`;
}
function gearPreview(r,read=false){
 return `<div class="gear-preview"><div class="actions"><h4>终局装备</h4>${read?'':'<small class="muted">点击图标更换</small>'}</div><div class="gear-list">${read?(r.items.map(k=>`<span class="rune-tag">${pic('items',k,26)}${h(nameOf('items',k))}</span>`).join('')||'<span class="muted">未记录</span>'):Array.from({length:6},(_,i)=>`<button class="slot" type="button" data-act="pick" data-kind="item" data-i="${i}" aria-label="装备 ${i+1}">${r.items[i]?pic('items',r.items[i],36):icon('Plus',15)}</button>`).join('')}${read?'':`<button type="button" class="link-action" data-act="rowTab" data-v="order">${recordedOrder(r)?orderLabel(r):r.build?.length?'核对出装顺序':'补充出装顺序'} ${icon('ChevronRight',15)}</button>`}</div></div>`;
}
function buildBanner(r,read){
 return `<div class="build-banner">${r.champ?pic('champions',r.champ,35):''}<strong>${h(r.champ?nameOf('champions',r.champ):'未选英雄')}</strong>${r.result?resultMark(r):''}${triplet(r)}<span class="muted">${h(r.played?.replace('T',' ')||r.mode||'')}</span><div class="side-fill"></div>${read?(state.demo?'':btn('edit','编辑这局','Pencil','small quiet')):current().src?btn('zoom','查看原图','ZoomIn','small quiet'):''}</div>`;
}
function pathBoard(r,side,read){
 const p=runePlan(r),main=side==='main',id=main?p.main:p.sub,other=main?p.sub:p.main;
 const selected=(main?p.a:p.b).filter(Boolean),tone=PATH_COLORS[id]||'#94a6bf';
 const title=main?'主系':'副系',count=main?4:2;
 const paths=RULES.trees.map(k=>`<button type="button" class="path-opt ${k===id?'chosen':''}" style="--opt:${PATH_COLORS[k]}" data-act="setPath" data-side="${side}" data-key="${k}" aria-label="${title}${nameOf('runes',k)}" aria-pressed="${id===k}" ${read||k===other?'disabled':''} title="${k===other?'已在另一系选择':nameOf('runes',k)}">${pic('runes',k,29)}<span>${nameOf('runes',k)}</span></button>`).join('');
 let content='';
 if(!RULES.paths[id])content=`<div class="path-empty">${icon(main?'Sparkles':'Layers',28)}<strong>${read?'未记录'+title:'点击上方选择'+title}</strong><small>${main?'一枚基石和三枚小符文':'从不同行各选一枚，共两枚'}</small></div>`;
 else{
   if(!main)content+=`<div class="path-guidance">${icon('MousePointerClick',17)}<span>从不同行各选一枚<small>${read?'副系没有基石':'再次点击可取消，同行点击可替换'}</small></span></div>`;
   content+=RULES.paths[id].map((opts,i)=>{
     if(!main&&!i)return '';
     const chosen=opts.find(k=>selected.includes(k));
     return `<div class="tier ${!i?'keystone':''} ${chosen?'picked':''}"><span class="tier-index">${i||icon('Diamond',13)}</span>${opts.map(k=>{
       const on=selected.includes(k),name=nameOf('runes',k);
       return `<button class="rune-opt ${on?'chosen':''}" data-act="runePick" data-side="${side}" data-key="${k}" aria-pressed="${on}" aria-label="${title} · ${h(name)}" title="${h(name)}" ${read?'disabled':''}><span class="rune-orb">${pic('runes',k,!i?40:33)}${on?`<i>${icon('Check',11)}</i>`:''}</span><span>${h(name)}</span></button>`;
     }).join('')}</div>`;
   }).join('');
 }
 return `<section class="path-board" style="--tone:${tone}"><div class="board-top"><strong>${title}${id?' · '+h(nameOf('runes',id)):''}</strong><span>${selected.length} / ${count}</span>${!read&&id?ib('setPath','RotateCcw','清空'+title,`data-side="${side}" data-key=""`):''}</div><div class="path-switch">${paths}</div>${content}</section>`;
}
function treePane(r,read){
 const p=runePlan(r);
 const options=(!read&&r.champ)?groupRows(state.all.filter(x=>x.champ===r.champ&&x.uid!==r.uid&&x.included),'runes').slice(0,3):[];
 return `<div class="page-hint">${icon('Info',15)} ${read?'按主副系和符文行位查看已选项。':'先选主系和副系，再按行点图标。只记得一部分也可以保存。'}</div>
 <div class="path-grid ${read?'read-only':''}">${pathBoard(r,'main',read)}${pathBoard(r,'sub',read)}</div>
 ${p.extra.length?`<div class="hints">待核对 ${p.extra.map(k=>`<span>${pic('runes',k,20)} ${h(nameOf('runes',k))} ${read?'':ib('removeRune','X','移除这枚符文',dataAttr('key',k))}</span>`).join('')}</div>`:''}
 ${options.length?`<div class="reuse-line"><span>沿用该英雄常用符文</span>${options.map(x=>`<button data-act="reuseRunes" data-key="${x.key}" title="${h(groupLabel(x.key))}">${feature(x.key,19,true)}<small>${x.n} 场</small></button>`).join('')}</div>`:''}`;
}
function shardsPane(r,read){
 return `<div class="shard-editor ${read?'read-only':''}"><div class="pane-title"><div><h3>符文碎片</h3><p>${read?'进攻、灵活和防御分开记录。':'每行独立选一枚，缺失的行可以留空。'}</p></div>${read?'':btn('clearShards','重选','RotateCcw','small ghost')}</div>
 ${RULES.slots.map((row,i)=>`<section class="shard-line"><strong>${SHARD_ROWS[i]}</strong>${row.map(k=>{
   const s=RULES.shards[k],on=r.shards?.[i]===k;
   return `<button type="button" class="shard-opt ${on?'chosen':''}" data-act="shardPick" data-i="${i}" data-key="${k}" aria-pressed="${on}" ${read?'disabled':''}>${shardPic(k,35)}<span>${s[0]}${s[2]?` <b>${s[2]}</b>`:''}<small>${s[1]}</small></span>${on?icon('CircleCheck',17):''}</button>`;
 }).join('')}</section>`).join('')}<div class="page-hint">${icon('Diamond',15)} 碎片在「符文碎片」页单独统计，不会拆分同一套主副系符文。</div></div>`;
}


function timelineStrip(r,read=false){
 const build=r.build||[];
 if(!build.length)return `<div class="build-empty">${icon('Clock',19)} ${read?'未记录完整购买顺序':'按买成的先后，点击下方的成品鞋和大装。'}</div>`;
 return `<div class="path-sequence">${build.map((x,i)=>`${i?icon('ChevronRight',15):''}<div class="step ${hasBig(x.id)?'':'boot-step'}"><span>${i+1}</span>${pic('items',x.id,34)}<div>${h(nameOf('items',x.id))}<small>${x.at!=null?duration(Math.floor(x.at/1000)):hasBig(x.id)?'大装':'成品鞋'}</small></div>${read?'':ib('dropStep','X','从顺序中移除',dataAttr('i',i))}</div>`).join('')}</div>`;
}
function orderPane(r,read){
 const build=r.build||[],src=r.buildSource,pending=['partial','image'].includes(src),known=certainMagic(r),order=pending?orderGuess(build):orderOf(r);
 const options=unique([...(r.items||[]).map(canonical).filter(k=>hasBoot(k)||hasBig(k)),'3009']);
 const source=({image:'购装截图 · 待确认',partial:'时间线 · 待确认',timeline:'购买时间线',manual:'本人确认'})[src]||'尚未填写';
 const cls=pending?'gold':verified(r)?'mint':'muted';
 const choice=(act,opts,picked,lock=false)=>`<div class="choice-row">${Object.entries(opts).map(([k,label])=>`<button type="button" data-act="${act}" data-v="${k}" class="${picked===k?'chosen':''}" aria-pressed="${picked===k}" ${read||lock?'disabled':''}>${label}</button>`).join('')}</div>`;
 return `<div class="order-editor ${read?'read-only':''}"><div class="pane-title"><div><h3>成装顺序</h3><p>首件指第一件非鞋大装。小件、工资装及其任务升级不算。</p></div><span class="tag ${cls}">${source}</span></div>
 ${pending?`<div class="hints">${icon('CircleAlert')}<span>${orderGuess(build)?'识别为「'+ORDER_NAMES[orderGuess(build)]+'」。':''}请先核对，未确认的顺序不计入统计。</span>${read?'':btn('confirmBuild','确认顺序','Check','small tint')}</div>`:''}
 ${timelineStrip(r,read)}
 ${read?'':`<div class="step-picks"><small>添加成装</small>${options.map(k=>`<button type="button" data-act="step" data-key="${k}" title="添加${h(nameOf('items',k))}">${pic('items',k,28)}${k==='3009'?'三速鞋':''}${icon('Plus',11)}</button>`).join('')}${btn('pick','其他成装','Search','small quiet','data-kind="build"')}<div class="side-fill"></div>${build.length?btn('resetBuild','重排','RotateCcw','small ghost'):''}</div>`}
 <div class="order-field"><h4>${pic('items','3009',24)}三速鞋与首件大装<small>${read?ORDER_NAMES[order]:'只记得先后也能直接标记'}</small></h4>${choice('setOrder',ORDER_NAMES,order)}</div>
 <div class="order-field"><h4>${pic('runes','8304',24)}神奇之鞋<small>${known?'已根据符文树确定':'符文不全时可单独标记'}</small></h4>${choice('setMagic',MAGIC,magicOf(r),!!known)}</div>
 <div class="order-field"><h4>对线感受<small>可选，用于单独比较难打的局</small></h4>${choice('setPressure',PRESSURE,r.pressure||'')}</div></div>`;
}
function loadoutPage(r,read=false){
 const tab=modal.tab;
 return `<div class="loadout-page">${buildBanner(r,read)}${tab==='tree'?treePane(r,read):tab==='shard'?shardsPane(r,read):orderPane(r,read)}</div>`;
}
function setTab(tab){
 if(!modal||!['review','detail'].includes(modal.type))return;
 clearTimeout(toastTimer);$('#toast').className='';
 modal.tab=tab;tooltip(null);
 if(modal.type==='detail')detail(modal.r.uid,tab);
 else drawReview();
}
function setBuild(r,build,confirm=false){
 if(build.length>40){toast('一场最多记录 40 件成装。','info');return false}
 if(!confirm&&build.length&&['image','partial'].includes(r.buildSource)){
   r.build=build;r.shoeOrder='';return true;
 }
 const prior=r.shoeOrder;
 r.build=build;r.buildSource=build.length?'manual':'';
 r.shoeOrder=orderGuess(build);
 if(!r.shoeOrder&&build.length&&prior==='none'&&!build.some(e=>RULES.swift.includes(e.id)))r.shoeOrder=prior;
 if(!r.shoeOrder&&build.length&&prior==='unfinished'&&!build.some(e=>hasBig(e.id)))r.shoeOrder=prior;
 return true;
}
function pickRune(r,side,key){
 const p=runePlan(r),other=side==='main'?p.sub:p.main;
 const data=runeInfo(key);
 if(data.tree!==p[side]||data.tree===other||side==='sub'&&!data.slot)return false;
 const old=r.runes.includes(key),rest=r.runes.filter(k=>!(runeInfo(k).tree===data.tree&&runeInfo(k).slot===data.slot));
 if(!old){
  if(side==='sub'&&rest.filter(k=>runeInfo(k).tree===p.sub).length>=2){
    toast('副系已有两枚，先点一枚取消，再选择新的一行。','info');return false
  }
  if(rest.length>=6){toast('请先移除待核对的符文。','info');return false}
  rest.push(key);
 }
 r.primary=p.main;r.secondary=p.sub;r.runes=runePlan({...r,runes:rest}).ordered;
 if(certainMagic(r))r.footwear='';
 return true;
}
function loadoutAction(el){
 const {act:op,v,key,side,i}=el.dataset;
 if(op==='rowTab'){setTab(v);return true}
 if(modal?.type!=='review'||modal.saving)return false;
 const r=current().row,p=runePlan(r);
 switch(op){
  case 'setPath':{
    if(key&&key===p[side==='main'?'sub':'main']||key===p[side])return true;
    const old=p[side];r.primary=p.main;r.secondary=p.sub;
    if(old)r.runes=r.runes.filter(k=>runeInfo(k).tree!==old);
    r[side==='main'?'primary':'secondary']=key;
    if(certainMagic(r))r.footwear='';
    break
  }
  case 'runePick':if(!pickRune(r,side,key))return true;break;
  case 'removeRune':r.runes=r.runes.filter(k=>k!==key);break;
  case 'reuseRunes':{
    const x=groupRows(state.all.filter(t=>t.champ===r.champ&&t.uid!==r.uid&&t.included),'runes').find(g=>g.key===key)?.records[0];
    if(!x)return true;
    const plan=runePlan(x);r.runes=plan.ordered;r.primary=plan.main;r.secondary=plan.sub;r.footwear='';break
  }
  case 'shardPick':r.shards[+i]=r.shards[+i]===key?'':key;break;
  case 'clearShards':r.shards=['','',''];break;
  case 'step':setBuild(r,[...r.build,{id:key,at:null}]);break;
  case 'dropStep':setBuild(r,r.build.filter((_,j)=>j!==+i));break;
  case 'resetBuild':setBuild(r,[]);break;
  case 'confirmBuild':setBuild(r,r.build,true);break;
  case 'setOrder':{
    const calc=orderGuess(r.build);
    if(v&&(calc&&calc!==v||v==='none'&&r.build.some(e=>RULES.swift.includes(e.id))||v==='unfinished'&&r.build.some(e=>hasBig(e.id)))){
      toast('标记与上方成装顺序不一致，请先调整顺序或点「重排」。','info');return true
    }
    if(v==='none'&&r.items.some(k=>RULES.swift.includes(canonical(k)))){
      toast('终局装备里有三速鞋，请先核对装备。','info');return true
    }
    if(v&&['image','partial'].includes(r.buildSource)){
      toast('请先核对上方成装，点「确认顺序」或「重排」后再标记。','info');return true
    }
    r.shoeOrder=v;if(v||!r.build.length)r.buildSource=v?'manual':'';
    break
  }
  case 'setMagic':if(!certainMagic(r))r.footwear=v;break;
  case 'setPressure':r.pressure=v;break;
  default:return false;
 }
 modal.dirty=true;drawReview(true);return true;
}
