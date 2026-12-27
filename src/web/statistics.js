'use strict';
const GROUPS=[['core','基石符文'],['rune','任意符文'],['secondary','副系'],['item','单件装备'],['two','两件组合'],['full','整套出装'],['setup','基石 + 装备'],['runes','整页符文'],['first','首件大装'],['pairOrder','前两件大装顺序'],['fullOrder','成装顺序（含鞋）']];
const SHARD_GROUPS=[['shard0','进攻'],['shard1','灵活'],['shard2','防御'],['shardAll','三枚组合']];
const analysisGroup=()=>state.route==='shards'?state.shardGroup:state.group;
const groupName=(key=analysisGroup())=>[...GROUPS,...SHARD_GROUPS].find(([k])=>k===key)?.[1]||'方案';
function groupKeys(r,mode){
 const core=coreOf(r),items=unique((r.items||[]).map(canonical)).sort(),keys=[];
 if(mode==='core')return core?['r'+core]:[];
 if(mode==='rune')return unique(r.runes||[]).map(k=>'r'+k);
 if(mode==='secondary'){const sub=runePlan(r).sub;return sub?['r'+sub]:[]}
 if(mode==='item')return items.map(k=>'i'+k);
 if(mode==='two'){
    items.forEach((x,i)=>items.slice(i+1).forEach(y=>keys.push('i'+x+'|i'+y)));return keys;
 }
 if(mode==='setup')return core?items.map(k=>'r'+core+'|i'+k):[];
 if(mode==='full')return items.length?[(r.items||[]).map(canonical).sort().map(i=>'i'+i).join('|')]:[];
 if(mode==='runes'){
    const page=runePlan(r);
    return page.complete?[page.ordered.map(k=>'r'+k).join('|')]:[];
 }
 if(mode==='shardAll')return r.shards?.length===3&&r.shards.every(Boolean)?[r.shards.map(x=>'s'+x).join('|')]:[];
 if(mode.startsWith('shard')){const v=r.shards?.[+mode.at(-1)];return v?['s'+v]:[]}
 if(mode==='first'||mode==='pairOrder'||mode==='fullOrder'){
   const list=mode==='fullOrder'?(verified(r)?r.build.map(e=>canonical(e.id)):[]):bigItems(r).slice(0,mode==='first'?1:2);
   return list.length>=(mode==='first'?1:2)?[list.map(x=>'o'+x).join('|')]:[];
 }
 return [];
}
function featureNames(key){
 return key.split('|').map(x=>[({i:'items',o:'items',s:'shards',r:'runes'})[x[0]],x.slice(1)]);
}
function groupLabel(key){return featureNames(key).map(([db,k])=>nameOf(db,k)).join(key.startsWith('o')?' → ':' + ')}
function searchFeature(key){
 return featureNames(key).flatMap(([kind,k])=>[nameOf(kind,k),...(kind==='shards'?(RULES.shards[k]||[]):[]),kind==='items'&&RULES.swift.includes(k)?'三速鞋':'']).join(' ').toLowerCase();
}
function feature(key,size=28,compact=false){
 const parts=featureNames(key),text=groupLabel(key),page=parts.length===6&&key.startsWith('r'),ordered=key.startsWith('o'),combo=key.startsWith('s')&&parts.length>1;
 const images=parts.map(([db,k],i)=>(page&&i===4?'<i class="path-divider"></i>':i&&ordered?icon('ChevronRight',12):'')+(db==='shards'?shardPic(k,size):pic(db,k,parts.length>3?Math.min(24,size):size))).join('');
 return `<span title="${h(text)}" class="feature ${page?'full-page':''}"><span class="strip">${images}</span>${parts.length>3||compact||ordered&&parts.length>1||combo?'':`<span>${h(text)}</span>`}</span>`;
}
function groupRows(rows,mode){
 const groups=new Map();
 for(const r of rows){
   for(const k of new Set(groupKeys(r,mode))){
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(r);
   }
 }
 return Array.from(groups,([key,records])=>({key,records,...summary(records)})).sort((a,b)=>b.n-a.n||b.wr-a.wr);
}
function bar(val,cls=''){
 return `<span class="meter ${cls}"><i style="width:${Math.max(0,Math.min(100,(val||0)*100))}%"></i></span>`;
}
function winBar(s){
 return `<span class="win-bar">${bar(s.wr,s.wr<.5?'sub':'')}<strong>${pct(s.wr)}</strong></span>`;
}
function comparePanel(groups){
 const selected=state.pairs.map(k=>groups.find(g=>g.key===k)).filter(Boolean);
 if(!selected.length)return '';
 if(selected.length===1)return `<div class="pair-lead card"><div class="actions">已选 ${feature(selected[0].key,25)} <span class="muted">再选一组即可对比</span></div>${btn('clearPair','取消选择','X','ghost small')}</div>`;
 const [u,v]=selected,set=new Set(u.records.map(r=>r.uid)),shared=new Set(v.records.filter(r=>set.has(r.uid)).map(r=>r.uid));
 const count=g=>summary(g.records.filter(r=>!state.pairOnly||!shared.has(r.uid)));
 const a=count(u),b=count(v);
 const metric=(label,left,right,fmt=dec,delta=false)=>{
  const leftwins=left!=null&&right!=null&&left>right,rightwins=left!=null&&right!=null&&right>left;
  const sum=hasNumber(left)&&hasNumber(right)?left+right:0;
  let info='';
  if(delta&&hasNumber(left)&&hasNumber(right))info=` <small>A − B　${left>right?'+':''}${delta==='pct'?((left-right)*100).toFixed(1)+' 个百分点':dec(left-right)}</small>`;
  return `<div class="duel-metric"><b class="${leftwins?'mint':''}">${fmt(left)}</b><div class="duel-line"><span style="width:${sum?100*left/sum:0}%"></span><i style="width:${sum?100*right/sum:0}%"></i></div><div>${label}${info}</div><strong class="${rightwins?'violet':''}">${fmt(right)}</strong></div>`;
 };
 return `<section class="card duel"><div class="card-title"><h3>两组对比</h3><div class="actions">${shared.size?`<label class="tickbox"><input type="checkbox" id="pairOnly" ${state.pairOnly?'checked':''}> 排除重叠的 ${shared.size} 场</label>`:''}${btn('clearPair','重选','RotateCcw','ghost small')}</div></div><div class="duel-head"><div><b>A</b>${feature(u.key,29)}<small>${a.n} 场 · ${a.w} 胜 ${a.l} 负</small></div><div><b>B</b>${feature(v.key,29)}<small>${b.n} 场 · ${b.w} 胜 ${b.l} 负</small></div></div>
 ${metric('胜率',a.wr,b.wr,pct,'pct')}${metric('K / D',a.kd,b.kd,showRatio,true)}${metric('KDA',a.kda,b.kda,showRatio,true)}${metric(`评分均值（${a.rated} / ${b.rated} 场）`,a.score,b.score,dec,true)}
 ${!a.n||!b.n?'<p class="warn-text">排除重叠后有一组没有样本，可切换上面的选项或更换方案。</p>':Math.min(a.n,b.n)<5?'<p class="warn-text">有一组少于 5 场，结果容易受单场发挥影响。</p>':''}</section>`;
}
