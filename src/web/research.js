'use strict';
function demoBuilds(rows){
 // This branch is only used by the isolated demo; never supply missing personal data here.
 const inventory=['6617','6620','3107','6616','3504'];
 const marks=['before','after','none','before','after','none','after','before','','unfinished','before','after'];
 let n=0;
 return rows.map((r,i)=>{
    const udyr=i%6===2;
    if(udyr)Object.assign(r,{champ:'77',role:'打野',runes:['8437','8446','8444','8451','8226','8210'],secondary:'8200',cs:157+i,k:5+i%6,a:6+i%9});
    const j=r.champ==='37'?n++:udyr?Math.floor(i/6):i;
    const tag=marks[j%marks.length],mage=r.champ==='37'&&[0,1,2,4,5].includes(j%8);
    if(r.champ==='37'){
      r.runes=mage?['8214','8226','8234','8237','8304','8347']:j%2?['8214','8226','8210','8237','8009','8017']:['8465','8463','8473','8453','8226','8234'];
      r.secondary=mage?'8300':j%2?'8000':'8200';
    }else if(udyr&&i%12===2){
       r.runes=['8437','8446','8444','8451','8304','8345'];r.secondary='8300';
    }
    const one=udyr?'6653':inventory[j%3],two=udyr?'3068':j%4===1?'3504':'6616',third=udyr?'3742':'3109',boot=tag==='none'?'3158':'3009';
    const sequence=tag==='unfinished'?[boot]:tag==='before'?[boot,one,two,third]:[one,boot,two,third];
    const stamps=[(mage?685:526)+j%5*22,840+j%4*71,1210+j%4*28,1465+j%4*33];
    const steps=sequence.map((id,u)=>({id,at:stamps[u]*1000})).filter(x=>x.at<=r.duration*1000);
    return {...r,items:[...(udyr?[]:['3877']),...steps.map(x=>x.id).sort()],build:tag?steps:[],buildSource:tag?'timeline':'',shoeOrder:tag,
      shards:j%11===9?['','','']:[udyr?'5005':j%3?'5007':'5008',j%3===1?'5008':'5010',j%4===0?'5013':j%4===1?'5011':'5001'],
      pressure:['hard','normal','easy','hard','normal','normal',''][j%7],footwear:''};
 });
}
function homeChoices(rows){
 const side=(which,title,options,mode)=>{
  const list=groupRows(rows,mode),items=list.slice(0,7),count=rows.filter(r=>groupKeys(r,mode).length).length;
  return `<section class="card choice-card"><div class="card-title"><h3>${title}</h3>${seg(options,mode,which)}</div>
  <div class="pick-summary"><span>${groupName(mode)}</span><span>场次</span><span>胜率</span><span>评分</span></div>
  <div class="choice-body">${items.map(x=>`<button class="pick-summary option" data-act="groupJump" data-kind="${mode}" data-key="${h(x.key)}">${feature(x.key,31)}<span>${x.n}</span>${winBar(x)}<span class="gold" title="${x.rated} 场有评分">${dec(x.score)}</span></button>`).join('')||noRows('暂时没有'+groupName(mode)+'记录',btn('go',which==='homeRune'?'去对局库补充':'去标记顺序','Pencil','small quiet',dataAttr('v',which==='homeRune'?'library':'order')))}</div>
  <div class="preview-foot"><span>已记录 ${count} / ${rows.length} 场</span>${btn('allGroups','全部对比 '+icon('ArrowRight',14),'','ghost small mint',dataAttr('v',mode))}</div></section>`;
 };
 return `<div class="home-choices">${side('homeRune','常用符文',[['core','基石'],['rune','单枚'],['runes','整页']],state.homeRune)}
 ${side('homeGear','常用出装',[['item','单件'],['first','首件'],['pairOrder','前两件'],['full','终局']],state.homeGear)}</div>
 <div class="privacy-note">${icon('Info',15)} 只统计已计入的个人对局。首件与前两件按确认的购买顺序统计，评分取有分数的场次。</div>`;
}
function scopeNote(mode){
 if(mode==='runes')return '只统计主系四枚、副系两枚完整的对局，碎片单独比较。';
 if(mode==='full')return '按终局物品组合分组，忽略栏位顺序。';
 if(['first','pairOrder','fullOrder'].includes(mode))return mode==='fullOrder'?'按记录的成品鞋和大装先后分组，至少两件。':'只统计已核对的大装顺序，不含鞋子和工资装。';
 if(mode.startsWith('shard'))return mode==='shardAll'?'仅统计三枚碎片都已填写的对局。':'只需本行已填写，其他两行可以为空。';
 return '同一场可属于多个组，每组内只计一次。';
}
function shardOverview(rows,mode){
 const current=mode==='shardAll'?-1:Number(mode.at(-1));
 return `<div class="shard-matrix card">${RULES.slots.map((opts,i)=>`<div class="matrix-line ${i===current?'focus':''}"><button class="row-select" data-act="shardGroup" data-v="shard${i}">${SHARD_ROWS[i]}${icon('ChevronRight',13)}</button>${opts.map(k=>{
    const sum=summary(rows.filter(r=>r.shards?.[i]===k)),s=RULES.shards[k];
    return `<button class="matrix-cell ${mode==='shard'+i&&state.pairs.includes('s'+k)?'marked':''}" data-act="matrixPick" data-v="shard${i}" data-key="s${k}" ${!sum.n?'disabled':''} title="${s[1]} · ${sum.n?'选择本行碎片进行对比':'尚未记录'}">${shardPic(k,31)}<span>${s[0]}${s[2]?` <b>${s[2]}</b>`:''}<small>${s[1]}</small></span><span class="side-fill"></span><span class="matrix-avg">${pct(sum.wr)}<small>${sum.n} 场</small></span></button>`;
 }).join('')}</div>`).join('')}</div>`;
}
function orderStudy(){
 const champ=focusedHero(),hero=included();
 const firsts=unique(hero.map(r=>bigItems(r)[0]).filter(Boolean));
 const sub=hero.filter(r=>(!state.orderPressure||r.pressure===state.orderPressure)&&(!state.firstItem||bigItems(r)[0]===state.firstItem));
 const rows=sub.filter(r=>state.orderMagic==='all'||magicOf(r)===state.orderMagic);
 const group=key=>rows.filter(r=>orderOf(r)===key);
 return {champ,hero,sub,firsts,rows,group};
}
function orderPage(){
 const s=orderStudy(),{champ,hero,rows,group,firsts,sub}=s;
 if(!hero.length)return filterBar()+noRows(activeRows().length?'没有符合条件的对局':'还没有计入的对局',activeRows().length?btn('resetFilters','清空筛选','RotateCcw'):btn('import','导入战绩','Plus','primary'));
 const selected=state.sequenceMode||(hero.some(r=>['before','after'].includes(orderOf(r)))?'swift':hero.some(r=>verified(r)&&r.build?.length>=2)?'pair':'swift');
 const tabs=sequenceTabs(selected);
 if(selected==='pair')return filterBar()+tabs+sequencePage(s);
 const early=summary(group('before')),late=summary(group('after')),unknown=group(''),no=group('none'),unfinished=group('unfinished');
 const headline=(g,letter,name,hint)=>{
   return `<button class="branch ${letter}" data-act="orderList" data-v="${letter}" ${!g.n?'disabled':''}><div class="branch-name">${letter==='before'?pic('items','3009',36):'<i class="big-item">'+icon('Box',19)+'</i>'}${icon('ArrowRight',16)}${letter==='after'?pic('items','3009',36):'<i class="big-item">'+icon('Box',19)+'</i>'}<div><strong>${name}</strong><small>${hint}</small></div></div><div class="branch-numbers"><strong>${pct(g.wr)}</strong><span>${g.n} 场<small>${g.w} 胜 ${g.l} 负</small></span></div>${bar(g.wr)}</button>`
 };
 const diff=early.n&&late.n?(early.wr-late.wr)*100:null;
 const note=diff===null?'两种顺序都需要已确认的样本。':`先出三速鞋的胜率比首件后出${diff>0?'高 '+dec(diff,1)+' 个百分点':diff<0?'低 '+dec(-diff,1)+' 个百分点':'相同'}。`;
 const cellTable=(key,records)=>{
   const g=summary(records);
   return `<tr data-act="orderList" data-v="${key}" class="${!g.n?'zero':''}"><td><strong>${ORDER_NAMES[key]}</strong></td><td><b>${g.n}</b> <small class="muted">${g.w} 胜 ${g.l} 负</small></td><td>${winBar(g)}</td><td>${showRatio(g.kd)}</td><td>${showRatio(g.kda)}</td><td class="gold">${dec(g.score)} <small class="muted">${g.rated} 场</small></td><td>${g.n?ib('orderList','ListChecks','查看组内对局',dataAttr('v',key)):''}</td></tr>`;
 };
 const magicOpts=[['all','全部'],['yes','带神奇之鞋'],['no','未带'],['','未知']].map(([key,name])=>[key,name+' '+(key==='all'?sub.length:sub.filter(r=>magicOf(r)===key).length)]);
 return filterBar()+tabs+` <section class="card study"><div class="card-title"><div class="actions">${pic('items','3009',32)}<h3>${h(nameOf('champions',champ))} · 三速鞋时机</h3></div><div class="actions">
 ${select([['','全部首件'],...firsts.map(k=>[k,nameOf('items',k)])],state.firstItem,'id="orderFirst" aria-label="首件大装"')}
 ${select([['','全部对线感受'],['hard','对线吃力'],['normal','对线平稳'],['easy','对线轻松']],state.orderPressure,'id="orderPressure" aria-label="对线感受"')}</div></div>
 <div class="magic-bar">${pic('runes','8304',25)}${seg(magicOpts,state.orderMagic,'orderMagic')}<span class="side-fill"></span><small>当前 ${rows.length} 场 · ${unknown.length} 场顺序未知</small></div>
 <div class="branches">${headline(early,'before','先出三速鞋','轻灵之靴 → 首件大装')}${headline(late,'after','首件后出三速鞋','首件大装 → 轻灵之靴')}</div>
 <div class="study-note">${icon('Info',15)}<span>${note}${Math.min(early.n,late.n)<5?'样本偏少，暂时不宜下结论。':'这是历史表现差异，局势也会影响出装。'}</span></div>
 <div class="table-wrap"><table class="group-grid order-grid"><thead><tr><th>购买情况</th><th>场次</th><th>胜率</th><th>K / D</th><th>KDA</th><th>Akari 均分</th><th></th></tr></thead><tbody>${cellTable('before',group('before'))}${cellTable('after',group('after'))}${cellTable('none',no)}${unfinished.length?cellTable('unfinished',unfinished):''}${unknown.length?cellTable('',unknown):''}</tbody></table></div></section>
 ${footwearBreakdown(s)}${pendingSection(unknown)}
 <div class="privacy-note">${icon('Info',15)} 首件不含鞋、工资装和散件。未出、未完成首件与顺序未知的场次不参与上方两组比较。</div>`;
}
function pendingSection(rows){
 if(!rows.length||state.demo)return '';
 const size=6,p=state.pendingPage=Math.max(1,Math.min(state.pendingPage,Math.ceil(rows.length/size)));
 return `<section class="card pending"><div class="card-title"><div class="actions"><h3>补充三速鞋时机</h3><span class="tag">${rows.length} 场</span></div><small class="muted">可只标记先后，终局栏位不当作购买顺序</small></div>
 ${rows.slice((p-1)*size,p*size).map(r=>`<div class="pending-line">${pic('champions',r.champ,31)}<span>${h(shortDate(r))}</span>${resultMark(r)}${triplet(r)}${itemStrip(r.items,23)}<small>${MAGIC[magicOf(r)]}</small>${btn('editOrder',r.build?.length&&!verified(r)?'核对顺序':'标记时机','Pencil','small quiet',dataAttr('id',r.uid))}</div>`).join('')}${rows.length>size?paginate(rows.length,p,size,'pendingPage'):''}</section>`;
}
function researchAction(el){
 const {act:op,v,id,key}=el.dataset;
 switch(op){
 case 'allGroups':state.group=v;go('compare');return true;
 case 'homeRune':case 'homeGear':state[op]=v;break;
 case 'matrixPick':case 'shardGroup':
    if(v!==state.shardGroup||op==='shardGroup')state.pairs=[];
    state.shardGroup=v;state.comparePage=1;state.compareSearch='';state.minGames=1;
    if(op==='matrixPick'){selectPair(key);return true}break;
 case 'orderMagic':state.orderMagic=v;state.pendingPage=1;break;
 case 'pendingPage':state.pendingPage=+v;render();$('.pending')?.scrollIntoView({block:'nearest'});return true;
 case 'orderList':case 'crossList':{
   const s=orderStudy(),cross=op==='crossList',list=cross?s.sub.filter(r=>magicOf(r)===key&&(v==='all'||orderOf(r)===v)):s.group(v);
   if(list.length){
    modal={type:'group'};
    enterDialog(dialog(nameOf('champions',s.champ)+' · '+(cross?MAGIC[key]+' · ':'')+(v==='all'?'全部对局':ORDER_NAMES[v]),`<div class="group-list">${matchesTable(list,false)}</div>`,btn('close','返回出装顺序','','primary'),'local-dialog',`共 ${list.length} 场 · 仅当前筛选结果`));
   }return true
 }
 case 'editOrder':{
    const row=state.all.find(r=>r.uid===id);
    if(row&&!state.demo){manualRecord(row);setTab('order')}return true
 }
 default:return false;
 }
 render();return true;
}


function footwearBreakdown(s){
 if(!s.sub.length || state.orderMagic!=='all')return '';
 const cells=[['before','先出三速鞋'],['after','首件后出'],['none','没出三速鞋'],['all','全部对局']];
 function row(key){
    const rows=s.sub.filter(r=>magicOf(r)===key);
    const val=k=>{
     const group=summary(k==='all'?rows:rows.filter(r=>orderOf(r)===k));
     if(!group.n)return '<td class="muted">—</td>';
     return `<td><button class="cross-count" data-act="crossList" data-v="${k}" data-key="${key}" title="查看 ${group.w} 胜 ${group.l} 负"><b>${pct(group.wr)}</b><span>${group.n} 场</span></button></td>`;
    };
    return `<tr><td>${MAGIC[key]}</td>${cells.map(x=>val(x[0])).join('')}</tr>`;
 }
 return `<section class="card cross-study"><div class="card-title"><div class="actions">${pic('runes','8304',27)}<h3>按神奇之鞋分组</h3></div><span class="muted">胜率和场次 · 点击数字查看对局</span></div><div class="table-wrap"><table><thead><tr><th>符文</th>${cells.map(x=>`<th>${x[1]}</th>`).join('')}</tr></thead><tbody>${row('yes')}${row('no')}${s.sub.some(r=>!magicOf(r))?row(''):''}</tbody></table></div><div class="cross-note">全部对局含顺序未知和未成首件的场次。只比较出鞋时机时，请看前两列。</div></section>`;
}
