'use strict';
function sequenceTabs(selected){
 return `<div class="sequence-tabs">${seg([['swift','三速鞋时机'],['pair','两件装备先后']],selected,'sequenceMode')}</div>`;
}
// Only the first occurrences in confirmed sequences count. Inventory slots do not contain timestamps.
function pairDirection(row,a,b){
 if(!verified(row)||!a||!b||a===b)return '';
 const steps=row.build||[];
 const i=steps.findIndex(x=>canonical(x.id)===a),j=steps.findIndex(x=>canonical(x.id)===b);
 if(i<0||j<0||steps[i].at!=null&&steps[i].at===steps[j].at)return '';
 return i<j?'ab':'ba';
}
function pairStudy(rows){
 const count=new Map(),pairs=new Map();
 for(const row of rows){
   if(!verified(row))continue;
   const ids=unique((row.build||[]).map(x=>canonical(x.id)));
   for(const id of ids)count.set(id,(count.get(id)||0)+1);
   const sorted=ids.slice().sort();
   for(let i=0;i<sorted.length;i++)for(const b of sorted.slice(i+1)){
      const a=sorted[i],d=pairDirection(row,a,b);
      if(!d)continue;
      const key=a+'|'+b,p=pairs.get(key)||{a,b,ab:0,ba:0};p[d]++;pairs.set(key,p);
   }
 }
 const order=[...count.keys()].sort((a,b)=>count.get(b)-count.get(a));
 const best=[...pairs.values()].sort((x,y)=>Math.min(y.ab,y.ba)-Math.min(x.ab,x.ba)||y.ab+y.ba-x.ab-x.ba)[0];
 const a=count.has(state.duoA)?state.duoA:best?.a||order[0];
 const b=count.has(state.duoB)&&state.duoB!==a?state.duoB:
    best&&best.a===a?best.b:order.find(id=>id!==a);
 const groups={ab:[],ba:[],'':[]};
 for(const r of rows)groups[pairDirection(r,a,b)].push(r);
 return {order,a,b,groups};
}
function setSequenceChoice(key,id){
 const {a,b}=pairStudy(orderStudy().hero);
 state.duoA=key==='duoA'?id:id===a?b:a;
 state.duoB=key==='duoB'?id:id===b?a:b;
 render();
}
function sequencePage(study){
 const {hero}=study,{order,a,b,groups}=pairStudy(hero);
 if(!a||!b)return noRows('先在对局库核对至少两件成装的购买记录，再比较先后。',btn('go','查看对局库','LibraryBig','primary','data-v="library"'));
 const name=id=>nameOf('items',id),label=k=>k==='ab'?[a,b]:[b,a];
 const picker=(id,key)=>`<div class="actions">${pic('items',id,32)}${select(order.map(x=>[x,name(x)]),id,`id="${key}" aria-label="装备 ${key.slice(-1)}"`)}</div>`;
 const versus=k=>label(k).map(id=>`<span class="actions">${pic('items',id,27)}${h(name(id))}</span>`).join(icon('ArrowRight',16));
 const lane=k=>{
    const g=summary(groups[k]);
    return `<button class="branch ${k==='ab'?'before':'after'}" data-act="duoList" data-v="${k}" ${g.n?'':'disabled'}>
    <div class="branch-name">${versus(k)}</div><div class="branch-numbers"><strong>${pct(g.wr)}</strong><span>${g.n} 场<small>${g.w} 胜 ${g.l} 负</small></span></div>${bar(g.wr)}</button>`;
 };
 const detail=k=>{
   const g=summary(groups[k]);
   return `<tr class="${g.n?'':'zero'}" data-act="duoList" data-v="${k}"><td><strong>先出${h(name(label(k)[0]))}</strong></td><td>${g.n}</td><td>${pct(g.wr)}</td><td>${showRatio(g.kd)}</td><td>${showRatio(g.kda)}</td><td class="gold">${dec(g.score)} <small class="muted">${g.rated} 场</small></td><td>${g.n?ib('duoList','ListChecks','查看组内对局',dataAttr('v',k)):''}</td></tr>`;
 };
 const left=groups.ab.length,right=groups.ba.length;
 return `<section class="card study duo-study"><div class="card-title"><div class="actions">${picker(a,'duoA')}${icon('ArrowLeftRight')}${picker(b,'duoB')}</div><span class="muted">可比较 ${left+right} / ${hero.length} 场</span></div>
 <div class="branches">${lane('ab')}${lane('ba')}</div>
 <div class="study-note">${icon('Info',15)}<span>${Math.min(left,right)<5?'可比样本偏少。':'胜率差异也受局势影响。'}只比较两件都出过的对局，取各自首次购买，允许中间穿插其他装备。</span></div>
 <div class="table-wrap"><table class="group-grid order-grid"><thead><tr><th>购买情况</th><th>场次</th><th>胜率</th><th>K / D</th><th>KDA</th><th>Akari 均分</th><th></th></tr></thead><tbody>${detail('ab')}${detail('ba')}</tbody></table></div></section>
 <div class="privacy-note">${icon('Info',15)} 未确认、缺任一件或购买时间相同的 ${groups[''].length} 场已排除。装备列表来自当前英雄已确认的购买记录。</div>`;
}
function openSequenceList(k){
 const {a,b,groups}=pairStudy(orderStudy().hero);
 if(!groups[k]?.length)return;
 const label=(k==='ab'?[a,b]:[b,a]).map(id=>nameOf('items',id)).join(' → ');
 modal={type:'group'};
 enterDialog(dialog(label,`<div class="group-list">${matchesTable(groups[k],false)}</div>`,btn('close','返回出装顺序','','primary'),'local-dialog','共 '+groups[k].length+' 场 · 已确认的购买顺序'));
}
