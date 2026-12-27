'use strict';
const intakeMode=()=>{try{return localStorage.getItem('akari.rank.order')==='jg'?'jg':'mid'}catch{return 'mid'}};
const laneNames=()=>intakeMode()==='jg'?['上路','打野','中路','下路','辅助']:['上路','中路','打野','下路','辅助'];
const layoutLabel=()=>laneNames().map(k=>k==='打野'?'野':k[0]).join(' · ');
function adaptRole(r){
 if(r.roleRow&&laneNames()[r.roleRow-1])r.role=laneNames()[r.roleRow-1];
 return r;
}
function roleHint(r){
 return r.roleRow?`<div class="role-note">${icon('MapPinned',15)} 阵容第 ${r.roleRow} 行 · 推断为${laneNames()[r.roleRow-1]}<span>${layoutLabel()}</span>可在位置栏修改</div>`:'';
}
function completeness(r){
 const p=runePlan(r),n=p.a.filter(Boolean).length+Math.min(2,p.b.filter(Boolean).length);
 const count=RULES.slots.reduce((sum,slot,i)=>sum+Number(slot.includes(r.shards?.[i])),0);
 return {tree:!p.complete,shard:count<3,n,count,role:!r.role,order:!recordedOrder(r)};
}
function completenessCells(r,edit){
 const a=completeness(r),canEdit=edit&&!state.demo;
 const link=(title,bad,act,label)=>`<button class="fill-label ${bad?'missing':''}" data-act="${canEdit?act:'detail'}" data-id="${h(r.uid)}" title="${h(title)}">${label}</button>`;
 const treeTip=a.n===6&&a.tree?'主副系有冲突，请核对':a.tree?'符文树还缺 '+(6-a.n)+' 枚':'符文树完整';
 const shardTip=a.shard?SHARD_ROWS.filter((k,i)=>!r.shards?.[i]).join('、')+'碎片待补':'符文碎片完整';
 return `<div class="rune-info"><button class="rune-jump" data-act="${canEdit?'editTree':'detail'}" title="点选符文树" data-id="${h(r.uid)}">${runeStrip(r,23)}</button><div class="fill-labels">${link(treeTip,a.tree,'editTree',a.n===6&&a.tree?'符文待核对':'符文 '+a.n+'/6')}${link(shardTip,a.shard,'editShard','碎片 '+a.count+'/3')}</div></div>`;
}
function missingTools(){
 const filteredRows=libRows(true).map(completeness);
 return `<div class="missing-tools"><span>${icon('ListFilter',14)} 待补信息</span>${[['','全部'],['tree','符文树'],['shard','符文碎片'],['role','位置'],['order','出装顺序']].map(([key,name])=>{
    const n=key?filteredRows.filter(a=>a[key]).length:filteredRows.length;
    return `<button data-act="missing" data-v="${key}" aria-pressed="${(state.missing||'')===key}">${name}<b>${n}</b></button>`;
 }).join('')}<small>点击表内进度可直接补填</small></div>`;
}
function attachOnly(groups){
 if(groups.length!==1||!groups[0].rows.length)return false;
 const g=groups[0];
 if(!g.rows.every(r=>['build','roster'].includes(r.layout)))return false;
 for(const r of g.rows)adaptRole(r);
 if(!state.all.length)return false;
 modal={type:'link',g,index:0};
 drawLink();
 return true;
}
function drawLink(){
 const {g,index}=modal,row=g.rows[index],build=row.layout==='build',guess=orderGuess(row.build||[]);
 const rows=state.all.filter(r=>!row.champ||r.champ===row.champ).sort(newest);
 const score=r=>(r.items||[]).filter(k=>row.build?.some(e=>canonical(k)===e.id)).length;
 if(build)rows.sort((a,b)=>score(b)-score(a));
 const caption=build?`读到 ${row.build.length} 件成装${guess?' · '+ORDER_NAMES[guess]:''}`:`阵容第 ${row.roleRow} 行 · ${row.role}`;
 const summary=`<section class="associate-top"><div class="actions">${row.champ?pic('champions',row.champ,35):''}<strong>${row.champ?h(nameOf('champions',row.champ)):'英雄待核对'}</strong><span class="mint">${caption}</span><div class="side-fill"></div>
 ${g.rows.length>1?select(g.rows.map((a,i)=>[String(i),'图中第 '+(i+1)+' 局 · '+nameOf('champions',a.champ)+' · '+a.role]),String(index),'id="lineupSelect" aria-label="选图中对局"'):''}</div>
 ${build?timelineStrip(row,true):`<div class="lineup-preview"><canvas id="previewCanvas"></canvas></div>`}
 <div class="link-explain">${build?'截图缺少胜负和 KDA，按终局装备重合数排列。请核对英雄和时间。':'行序为 '+layoutLabel()+'。按截图从上到下选择场次，核对后只补本人位置。'}</div></section>`;
 const content=`<div class="associate-list">${rows.map(r=>`<button class="associate-row" data-act="linkRow" data-id="${r.uid}">${pic('champions',r.champ,32)}<span>${h(shortDate(r))}<small>${h([r.mode,r.role].filter(Boolean).join(' · '))}</small></span>${resultMark(r)}${triplet(r)}${itemStrip(r.items,22)}<small>${build?(verified(r)?'已有记录':'相同 '+score(r)+' 件'):h(r.role||'位置待补')}</small>${icon('ChevronRight',15)}</button>`).join('')||noRows('库中没有相同英雄，可完整录入一局')}</div>`;
 enterDialog(dialog(build?'将出装顺序补到哪一局？':'将位置补到哪一局？',summary+content,btn('linkNew','作为新对局补全','Pencil','quiet')+'<div class="side-fill"></div>'+btn('close','取消'),'review-dialog link-dialog','选择记录后先核对，点保存修改后才会写入。'));
 if(!build){const cv=$('#previewCanvas'),im=new Image();im.onload=()=>{const [x,y,right,b]=row.bounds;cv.width=im.width*(right-x);cv.height=im.height*(b-y);cv.getContext('2d').drawImage(im,x*im.width,y*im.height,cv.width,cv.height,0,0,cv.width,cv.height)};im.src=g.src}
}
async function linkRow(id){
 const {g,index}=modal,q=g.rows[index],r=state.all.find(t=>t.uid===id);
 if(!r||q.champ&&q.champ!==r.champ)return;
 if(q.build?.length&&(r.build?.length||r.shoeOrder)&&!await ask('替换这局的出装记录？','这局已有出装信息。替换后还可以取消编辑，原记录将在保存修改后更新。','替换并核对'))return;
 if(q.role&&r.role&&r.role!==q.role&&!await ask('替换已有位置？','当前为'+r.role+'，截图推断为'+q.role+'。','使用截图位置'))return;
 manualRecord(r);
 const e=current();
 e.src=g.src;e.title='补充截图';e.before={row:structuredClone(e.row),src:'',title:'',original:''};
 if(q.build?.length){
    Object.assign(e.row,{build:structuredClone(q.build),buildSource:'image',shoeOrder:''});
    modal.tab='order';
 }else Object.assign(e.row,{role:q.role,roleRow:q.roleRow,bounds:q.bounds,layout:'roster'});
 modal.dirty=true;drawReview();
}
