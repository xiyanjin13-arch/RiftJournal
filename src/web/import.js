'use strict';
function dialog(title,content,footer='',cls='',eyebrow=''){
 return `<div class="veil"><section role="dialog" aria-modal="true" aria-label="${h(title)}" class="dialog ${cls}">
 <div class="dialog-header"><div><h2>${h(title)}</h2>${eyebrow?`<p>${h(eyebrow)}</p>`:''}</div><div class="side-fill"></div>${ib('close','X','关闭')}</div>
 ${content}${footer?`<div class="dialog-footer">${footer}</div>`:''}</section></div>`;
}
function enterDialog(markup){$('#modal').innerHTML=markup;$('#tip').style.display='none';document.body.classList.add('dialog-open')}
function dismiss(){closeMenu();modal=null;$('#modal').innerHTML='';document.body.classList.remove('dialog-open')}
async function requestClose(){
 if(!modal)return;
 if(modal.saving){toast('请等待保存完成','info');return}
 if((modal.type==='review'&&(!modal.editing||modal.dirty)||modal.type==='busy')&&!await ask('退出本次导入？','未保存的核对内容将丢失，现有战绩不受影响。','退出'))return;
 dismiss();
}
function canImport(){
 if(state.demo){toast('请先退出示例模式，再导入自己的战绩。','info');return false}
 return true;
}
function showImporter(){
 if(!canImport())return;
 modal={type:'picker'};
 const tile=(glyph,title,note,act)=>`<button type="button" class="import-option" data-act="${act}"><span class="ll-icon">${icon(glyph,21)}</span><div><strong>${title}</strong><span>${note}</span></div>${icon('ChevronRight',18)}</button>`;
 enterDialog(dialog('导入战绩',`<div class="dialog-body picker-body">
 <button type="button" data-act="pickImages" class="upload-box">${icon('ImagePlus',32)}<strong>选择截图，或拖到这里</strong><span><kbd>Ctrl</kbd> + <kbd>V</kbd> 粘贴 · PNG、JPG、WebP、BMP · 支持多张</span></button>
 <div class="import-options">${tile('Monitor','读取 Akari','从本机索引和客户端勾选对局','local')+tile('ScanLine','识别 Akari 窗口','读取当前窗口中显示的战绩卡','capture')+tile('FileJson','打开对局文件','支持 LCU、SGP 和 Match-V5 JSON','pickJson')+tile('Pencil','手动录入','自行填写一场对局','manual')}</div>
 <div class="mini-note">${icon('ShieldCheck',16)} 只在本机处理。确认保存前，不会写入战绩库。</div></div>`,'','picker-dialog'));
}
function newRecord(){
 return {champ:'',result:'',k:null,d:null,a:null,score:null,scoreType:'',mode:'',role:'',items:[],runes:[],primary:'',secondary:'',shards:['','',''],build:[],buildSource:'',shoeOrder:'',footwear:'',pressure:'',played:'',whenHint:'',duration:null,patch:'',game:'',server:'',cs:null,damage:null,gold:null,kp:null,note:'',source:'manual',included:true,hints:[]};
}
function manualRecord(raw={}){
 if(!canImport())return;
 const edit=!!raw.uid;
 if(!edit&&!raw.champ)raw={mode:(state.route==='library'&&state.libraryQueue)|| (modes.includes(prefs().mode)?prefs().mode:''),champ:state.route==='library'?state.libHero||focusedHero():focusedHero(),...raw};
 openReview([{rows:[{...newRecord(),...raw}],chooseOne:false}],edit,true);
}
function existing(r){
 if(!r.signature&&!r.game)return null;
 return state.all.find(t=>r.signature&&r.signature===t.signature||!!r.game&&r.game===t.game&&(r.server===t.server||!t.server||!r.server));
}
function similar(r,others=state.all){
 if(!r.champ||!hasNumber(r.k)||!hasNumber(r.d)||!hasNumber(r.a))return;
 return others.find(t=>t.champ===r.champ&&t.result===r.result&&t.k===r.k&&t.d===r.d&&t.a===r.a&&
   (!r.game||!t.game||t.game===r.game)&&(!r.played||!t.played||t.played===r.played)&&(!r.duration||!t.duration||Math.abs(t.duration-r.duration)<4));
}
function openReview(groups,editing=false,manual=false){
 if(!editing){for(const g of groups)for(const r of g.rows)adaptRole(r)}
 const entries=[],signatures=new Set(),seenRows=[];
 groups.forEach((group,gi)=>{
    group.rows.forEach((data,i)=>{
      const row={...newRecord(),...data,shards:[...(data.shards||["","",""])],build:structuredClone(data.build||[]),items:[...(data.items||[])],runes:[...(data.runes||[])],hints:[...(data.hints||[])]};
      let duplicate=false,maybe=null;
      if(!editing){
       duplicate=!!existing(row)||!!(row.signature&&signatures.has(row.signature));
       maybe=!duplicate&&(similar(row)||similar(row,seenRows));
       if(!group.chooseOne){seenRows.push(row);if(row.signature)signatures.add(row.signature)}
      }
      entries.push({row,group:gi,one:!!group.chooseOne,src:group.src||'',title:group.label||'',selected:!duplicate&&!maybe&&!group.chooseOne&&(!['roster','build'].includes(row.layout)||groups.length===1&&group.rows.length===1),duplicate,maybe});
    });
 });
 if(!entries.length){dismiss();toast('没有可核对的对局','info');return}
 modal={type:'review',entries,index:Math.max(0,entries.findIndex(e=>e.selected)),editing,manual,dirty:false,more:manual&&!editing};
 drawReview();
}
function readFile(f,asText=false){
 return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('无法读取文件'));asText?r.readAsText(f):r.readAsDataURL(f)})
}
function busy(title,note,i=0,n=0){
 enterDialog(dialog(title,`<div class="dialog-body busy"><div class="spinner"></div><strong>${h(note)}</strong>${n?bar((i-1)/n):''}<span>${n?'第 '+i+' / '+n+' 个文件 · ':''}只在本机处理</span></div>`,'','busy-dialog'));
}
async function loadFiles(input,supplement=false){
 if(!canImport())return;
 const files=[...input];if(!files.length)return;
 if(modal?.type==='busy'||modal?.saving)return;
 if(modal?.type==='detail'&&files.length===1&&/^image\//.test(files[0].type))manualRecord(modal.r);
 if(modal?.type==='review'||supplement){
    if(files.length!==1||!/image\//.test(files[0].type)&&!/\.(png|jpe?g|bmp|webp)$/i.test(files[0].name)){toast('核对时请一次补充一张截图。','info');return}
    if(files[0].size>22*1024*1024){toast('每张截图上限 22 MB','error');return}
    return supplementImage(await readFile(files[0]));
 }
 if(files.length>40||files.reduce((n,f)=>n+f.size,0)>120*1024*1024){toast('每次最多 40 个文件、合计 120 MB，请分批导入。','info');return}
 const job=modal={type:'busy'},groups=[],errors=[];
 const pairable=new Map(),timelineFiles=new Set(),matches=new Map();
 if(files.filter(f=>/\.json$/i.test(f.name)).length>1){
   for(const f of files){
     if(!/\.json$/i.test(f.name)||f.size>22*1024*1024)continue;
     try{
       const j=JSON.parse(await readFile(f,true)),k=j?.metadata?.matchId;
       if(!k||!j.info)continue;
       if(Array.isArray(j.info.frames)){pairable.set(k,f)}
       else if(Array.isArray(j.info.participants))matches.set(f,k);
     }catch{}
   }
   for(const k of matches.values())if(pairable.has(k))timelineFiles.add(pairable.get(k));
 }
 for(const [i,f] of files.entries()){
    if(modal!==job)return;
    if(timelineFiles.has(f))continue;
    const json=/\.json$/i.test(f.name);
    busy(json?'解析对局文件':'识别战绩截图',f.name||'剪贴板图片',i+1,files.length);
    try{
     if(f.size>22*1024*1024)throw new Error('单个文件超过 22 MB');
     const data=await readFile(f,json);
     if(json){
       const other=pairable.get(matches.get(f));
       const text=other?'['+data.replace(/^\uFEFF/,'')+','+(await readFile(other,true)).replace(/^\uFEFF/,'')+']':data;
       const parsed=await api('json',{text});groups.push(...parsed.map(g=>({...g,label:f.name})));
     }else{
       if(!/^data:image\//i.test(data))throw new Error('请选择截图或对局 JSON');
       const result=await api('analyze',{data:data.split(',')[1]});
       groups.push({...result,src:data,label:f.name});
     }
    }catch(err){errors.push(err.message)}
 }
 if(modal!==job)return;
 if(groups.length){if(!attachOnly(groups))openReview(groups)}else showImporter();
 if(errors.length)toast(errors.length+' 个文件未导入。'+errors[0],'error',6500);
}
async function capture(){
 if(!canImport()||modal?.saving)return;
 const job=modal={type:'busy'};
 busy('识别 Akari 窗口','正在读取可见的战绩卡');
 try{
  const data=await api('capture');
  if(modal!==job)return;
  const parsed=await api('analyze',{data});
  if(modal!==job)return;
  parsed.rows.forEach(r=>r.source='window');
  const groups=[{...parsed,src:'data:image/png;base64,'+data,label:'Akari 窗口'}];if(!attachOnly(groups))openReview(groups);
 }catch(err){if(modal===job){showImporter();fail(err)}}
}
function current(){return modal.entries[modal.index]}
function coreSlot(r){return r.runes.findIndex(k=>CAT.runes[k]?.slot===0)}
function rowReady(r){
 return !!r.champ&&!!r.result&&[r.k,r.d,r.a].every(n=>hasNumber(n)&&Number.isInteger(+n)&&n>=0&&n<=999);
}
function checkRow(r){
 if(!r.champ)return '请先选择英雄';
 if(!r.result)return '请选择胜负';
 if(!rowReady(r))return '请核对击杀、死亡、助攻，均应为非负整数';
 if(hasNumber(r.score)&&(r.score<0||r.score>100))return '评分应在 0 到 100 之间';
 if(hasNumber(r.kp)&&(r.kp<0||r.kp>100))return '参团率应在 0 到 100 之间';
 if(r.badDuration)return '时长请按 分钟:秒 填写，例如 32:08';
 if(r.shoeOrder==='none'&&r.items.some(k=>RULES.swift.includes(canonical(k))))return '终局装备里有三速鞋，和「未出三速鞋」不一致，请核对出装顺序。';
 if(r.game&&!/^\d{1,21}$/.test(r.game))return '对局编号应为数字';
 return '';
}
function renderQueue(){
 const rows=modal.entries,single=rows.length===1;
 if(single)return '';
 const count=rows.filter(r=>r.selected).length;
 return `<div class="review-queue"><div class="queue-title"><strong>已选 ${count} / ${rows.length}</strong>${btn('reviewAll',count?'清空':'全选','','ghost small')}</div><div class="queue-list">${rows.map((e,i)=>{
 const r=e.row;
 return `<div class="queue-row ${modal.index===i?'on':''}" data-act="queue" data-i="${i}"><input type="checkbox" data-q="${i}" aria-label="勾选第 ${i+1} 条" ${e.selected?'checked':''} ${e.duplicate?'disabled':''}>${pic('champions',r.champ,31)}<div><strong>${h(r.playerHint||nameOf('champions',r.champ))}</strong><div>${e.duplicate?'<span class="muted">已存在</span>':!rowReady(r)?'<span class="warn-text">待补全</span>':triplet(r)}</div></div></div>`;
 }).join('')}</div></div>`;
}
function entryImage(e){
 if(!e.src)return '';
 const r=e.row;
 return `<div class="review-shot"><div class="shot-caption"><span>${icon('ScanLine',15)} ${h(e.title||'原始截图')}</span>
 <div class="actions">${e.original?btn('switchImage',e.src===e.original?'看补充图':'看主图','','ghost small'):''}${btn('zoom','查看原图','ZoomIn','ghost small')}</div></div>
 <button class="shot" type="button" data-act="zoom" aria-label="放大截图"><canvas id="previewCanvas"></canvas></button></div>`;
}
function drawPreview(){
 const cv=$('#previewCanvas');if(!cv)return;
 const entry=current(),img=new Image();
 img.onload=()=>{
  const b=(entry.src===entry.original||!entry.original)?entry.row.bounds:null;
  const w=img.naturalWidth,hh=img.naturalHeight;
  let [x,y,x2,y2]=b?[Math.max(0,b[0]*w-3),Math.max(0,b[1]*hh-4),Math.min(w,b[2]*w+10),Math.min(hh,b[3]*hh+4)]:[0,0,w,hh];
  if(!b||entry.row.layout==='detail'||x2<=x||y2<=y)[x,y,x2,y2]=[0,0,w,hh];
  cv.width=Math.min(2000,Math.round(x2-x));cv.height=Math.max(1,Math.round(cv.width*(y2-y)/(x2-x)));
  cv.getContext('2d').drawImage(img,x,y,x2-x,y2-y,0,0,cv.width,cv.height);
 };
 img.src=entry.src;
}
function openZoom(){
 const e=current();
 zoom={factor:1};
 $('#overlay').innerHTML=`<div class="veil higher zoom-veil"><div class="zoom-controls">${ib('zoomMinus','ZoomOut','缩小')+ib('zoomPlus','ZoomIn','放大')+ib('zoomClose','X','关闭原图')}</div><div class="zoom-area"><img src="${e.src}" alt="原始截图"></div></div>`;
}
function numericField(name,title,value,placeholder='',cap=999,decimal=false){
 return `<label class="field"><span>${title}</span><input type="number" data-field="${name}" value="${h(value)}" min="0" max="${cap}" step="${decimal?'0.01':'1'}" placeholder="${h(placeholder)}" class="input"></label>`;
}
function reviewFields(e){
 const r=e.row;
 if(modal.tab&&modal.tab!=='base')return loadoutPage(r);
 const hints=[...(r.hints||[])];
 if(e.duplicate)hints.unshift('这局已经导入或在同批文件中重复，已跳过');
 if(e.maybe)hints.unshift('已有相似记录，若确认是另一局可单独勾选');
 if(e.one)hints.unshift('同一张表只选本人一行');
 const tips=unique(hints.filter(line=>!verified(r)||!line.includes('成装候选')&&!line.includes('购买记录可能')));
 const selects=(key,label,choices)=>`<label class="field"><span>${label}</span>${select([['','未填写'],...unique([...choices,r[key]].filter(Boolean))],r[key],`data-field="${key}"`)}</label>`;
 return `<div class="form-content">
 ${e.src?entryImage(e):''}
 ${roleHint(r)}
 ${r.build?.length&&['image','partial'].includes(r.buildSource)?`<button type="button" class="scan-found" data-act="rowTab" data-v="order">${icon('ListChecks',16)} 识别到 ${r.build.length} 件成装 ${itemStrip(r.build.slice(0,7).map(x=>x.id),23,false)} <span>${ORDER_NAMES[orderGuess(r.build)]} · 点击核对</span>${icon('ChevronRight',15)}</button>`:''}
 ${tips.length?`<div class="hints">${icon('CircleAlert',16)}<span>${h(tips.join(' · '))}</span></div>`:''}
 <div class="form-row id-row">
 <div class="field"><span>英雄 <i>*</i></span><button type="button" class="pick-button hero-pick" data-act="pick" data-kind="champ">${r.champ?pic('champions',r.champ,27):icon('UserRound',16)}<span>${h(r.champ?nameOf('champions',r.champ):'选择英雄')}</span>${icon('ChevronsUpDown',14)}</button></div>
 <div class="field"><span>对局结果 <i>*</i></span><div class="results">${[['win','胜利'],['loss','失败'],['remake','重开']].map(([v,t])=>`<button class="${v} ${r.result===v?'selected':''}" type="button" data-act="result" data-v="${v}" aria-pressed="${r.result===v}">${t}</button>`).join('')}</div></div>
 ${selects('mode','模式',modes)}<label class="field"><span>位置</span>${select([['',hasLanes(queueOf(r))&&roleDefault(r.champ)?roleDefault(r.champ)+'（默认）':'未填写'],...unique([...roles,r.role].filter(Boolean))],r.role,'data-field="role"')}</label></div>
 <div class="form-row combat-row">
 ${numericField('k','击杀 <i>*</i>',r.k,'–')+numericField('d','死亡 <i>*</i>',r.d,'–')+numericField('a','助攻 <i>*</i>',r.a,'–')}
 <div class="ratio live" id="ratio">${liveRatio(r)}</div>
 ${numericField('score','Akari 评分',r.score,'未显示则留空',100,true)}</div>
 ${r.scoreOptions?.length?`<div class="score-options"><span>选择本人评分列</span>${r.scoreOptions.map((c,i)=>`<button type="button" class="btn small ${c.value===r.score?'tint':''}" data-act="chooseScore" data-i="${i}">${c.champ?pic('champions',c.champ,22):'第 '+c.index+' 列'} ${dec(c.value)}</button>`).join('')}</div>`:''}
 <div class="hint-line" id="scoreSource">${h(scoreSources[r.scoreType]||'评分只取截图中明确标注的分数。缺少时可用详尽表格补充。')}</div>
 ${kitPreview(r)}${gearPreview(r)}
 <details class="more-form" id="moreForm" ${modal.more?'open':''}><summary>时间与其他数据 <span>${h(r.played?.replace('T',' ')||r.whenHint||'')} ${duration(r.duration)}</span>${icon('ChevronDown',15)}</summary>
 <div class="form-row extra-row"><label class="field"><span>对局日期和时间</span><input type="datetime-local" class="input" data-field="played" value="${h(r.played?.length===10?r.played+'T00:00':r.played)}"></label>
 <label class="field"><span>时长（分:秒）</span><input class="input" data-field="duration" maxlength="6" value="${h(r.rawDuration??duration(r.duration))}" placeholder="32:08"></label>
 <label class="field"><span>版本</span><input class="input" data-field="patch" value="${h(r.patch)}" maxlength="16" placeholder="如 16.24"></label>
 <label class="field"><span>对局编号</span><input class="input" data-field="game" inputmode="numeric" value="${h(r.game)}" maxlength="21" placeholder="可选" ${['akari','client','file'].includes(r.source)&&r.game?'readonly':''}></label></div>
 <div class="form-row other-row">${numericField('cs','补刀',r.cs,'',9999)+numericField('kp','参团率 (%)',r.kp,'',100,true)+numericField('damage','英雄伤害',r.damage,'',99999999)+numericField('gold','经济',r.gold,'',9999999)}</div>
 <label class="field"><span>复盘备注</span><input class="input" data-field="note" maxlength="600" placeholder="对线情况、装备成型时间或这局的想法" value="${h(r.note)}"></label></details>
 </div>`;
}
function liveRatio(r){
 const ok=[r.k,r.d,r.a].every(hasNumber);
 return `<div><span>K/D</span><b>${ok?showRatio(ratio(r.k,r.d)):'—'}</b></div><div><span>KDA</span><b>${ok?showRatio(ratio(r.k+r.a,r.d)):'—'}</b></div>`;
}


function drawReview(keep=false){
 const m=modal,e=current(),r=e.row,n=m.entries.length,selected=m.entries.filter(e=>e.selected).length,old=$('.form-scroll')?.scrollTop||0,q=$('.queue-list')?.scrollTop||0;
 const heading=m.editing?'编辑对局':m.manual?'手动录入':'核对战绩';
 const sub=(sources[r.source]||'截图')+ (r.game?' · #'+r.game:'') + (n>1?'　'+(m.index+1)+' / '+n:'');
 const saveLabel=m.editing?'保存修改':n>1?'保存所选 '+selected+' 场':r.result==='remake'||!r.included?'保存到对局库':'保存并计入';
 const left=btn('extra','补充截图','CopyPlus','small quiet',m.saving?'disabled':'')+(e.before?btn('undoExtra','撤销补充','Undo2','ghost small'):'');
 enterDialog(dialog(heading,`${rowTabs(r)}<div class="review-layout">${renderQueue()}<div class="form-scroll">${reviewFields(e)}</div></div>`,
 `<div class="actions">${left}</div><div class="side-fill"></div>
 ${n===1?(e.duplicate?'<span class="warn-text">已存在</span>':e.maybe?`<label class="tickbox"><input type="checkbox" data-q="0" ${e.selected?'checked':''}> 确认为另一局</label>`:`<label class="tickbox"><input type="checkbox" id="inStats" ${r.included&&r.result!=='remake'?'checked':''} ${r.result==='remake'?'disabled':''}> 计入统计</label>`):`<div class="actions">${ib('queue','ChevronLeft','上一条',`data-i="${m.index-1}" ${m.index===0?'disabled':''}`)}${ib('queue','ChevronRight','下一条',`data-i="${m.index+1}" ${m.index===n-1?'disabled':''}`)}</div>`}
 ${btn('saveReview',m.saving?'处理中…':saveLabel,'Check','primary',!selected||m.saving?'disabled':'')}`,
 'review-dialog '+(n>1?'multi ':'')+'tab-'+(m.tab||'base'),
 sub));
 $('.form-scroll').scrollTop=keep?old:0;
 if($('.queue-list')){
  $('.queue-list').scrollTop=q;
  $('.queue-row.on')?.scrollIntoView({block:'nearest'});
 }
 drawPreview();
}
function markForReview(index,checked){
 const e=modal.entries[index];
 if(e.duplicate)return;
 if(e.one&&checked)modal.entries.filter(t=>t.group===e.group).forEach(t=>t.selected=false);
 e.selected=checked;
 if(e.one&&checked)modal.index=index;
 drawReview(true);
}
function editField(el){
 if(modal?.type!=='review'||modal.saving)return;
 modal.dirty=true;
 const r=current().row,k=el.dataset.field;
 if(k==='duration'){
  const match=/^(\d{1,3})[:：]([0-5]\d)$/.exec(el.value.trim());
  r.rawDuration=el.value;r.badDuration=!!el.value&&!match;
  r.duration=match?+match[1]*60+Number(match[2]):null;
 }else{
  r[k]=el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
  if(k==='mode'){
     const role=$('[data-field="role"]');
     if(role)role.options[0].textContent=hasLanes(queueOf(r))&&roleDefault(r.champ)?roleDefault(r.champ)+'（默认）':'未填写';
   }
   if(k==='score'){r.scoreType=r.score!=null?'manual':'';$('#scoreSource').textContent=r.scoreType?'手动填写':'无评分'}
  if(['k','d','a'].includes(k))$('#ratio').innerHTML=liveRatio(r);
 }
 if(['k','d','a','duration','cs','damage','gold'].includes(k)&&r.scoreType==='akari15'){
  r.score=null;r.scoreType='';$('[data-field="score"]').value='';$('#scoreSource').textContent='复算依据已修改，请重新核实评分';
 }
}
function assignChoice(kind,slot,key){
 const r=current().row;
 if(kind==='champ'){
    if(r.champ!==key&&r.scoreType==='akari15'){r.score=null;r.scoreType=''}
    r.champ=key;
 }else if(kind==='build'){
    if(key)setBuild(r,[...r.build,{id:key,at:null}]);
 }else if(kind==='item'){
   if(!key){r.items.splice(slot,1)}else if(slot>=r.items.length)r.items.push(key);else r.items[slot]=key;
 }
 modal.dirty=true;
 closeMenu();drawReview(true);
}
function closeMenu(){menu=null;$('#popover').innerHTML=''}
function showMenu(button){
 const kind=button.dataset.kind,slot=Number(button.dataset.i??-1),r=current().row;
 const db=kind==='champ'?'champions':'items';
 const present=kind==='champ'?r.champ:kind==='item'?r.items[slot]:'';
 const label={champ:'英雄',item:'装备',build:'成装'}[kind];
 const choices=Object.entries(CAT[db]).filter(([k,x])=>kind==='champ'||x.canonical===k&&(kind!=='build'||hasBig(k)||hasBoot(k)));
 if(kind==='champ')choices.sort((a,b)=>a[1].name.localeCompare(b[1].name,'zh-CN'));
 else choices.sort((a,b)=>(+b[1].rift- +a[1].rift)||(b[1].gold-a[1].gold));
 menu={kind,slot,db,present,choices};
 const at=button.getBoundingClientRect(),width=Math.min(454,window.innerWidth-30),height=Math.min(390,window.innerHeight-38,Math.max(205,Math.ceil(choices.length/2)*46+115));
 const left=Math.min(window.innerWidth-width-18,Math.max(16,at.left-5));
 const top=at.bottom+height<innerHeight-14?at.bottom+6:Math.max(15,Math.min(innerHeight-height-16,at.top-height-6));
 $('#popover').innerHTML=`<div class="menu-veil" data-act="closeMenu"></div><div class="choice-menu" style="left:${left}px;top:${top}px;width:${width}px;max-height:${height}px">
 <div class="search">${icon('Search',16)}<input id="pickSearch" autocomplete="off" placeholder="搜索${label}名称、别名或编号" aria-label="搜索${label}">${ib('closeMenu','X','关闭')}</div>
 <div class="menu-list"></div>${present?btn('choose','清除当前选择','Eraser','ghost small','data-key=""'):''}</div>`;
 fillChoices('');showFocus('#pickSearch');
}
function fillChoices(query){
 const {db,present,choices}=menu;
 const key=query.toLowerCase().trim().replace(/[\s:：·]/g,'');
 const filtered=choices.filter(([k,item])=>[k,item.title,item.alias,item.name,item.key,db==='items'&&k==='3009'?'三速鞋 3速鞋 轻灵鞋':''].filter(Boolean).join(' ').toLowerCase().replace(/[\s:：·]/g,'').includes(key));
 $('.menu-list').innerHTML=filtered.map(([k,r])=>`<button data-act="choose" type="button" data-key="${k}" class="menu-opt ${k===present?'on':''}">${pic(db,k,30)}<span>${h(r.name)}${r.title?`<small>${h(r.title)}</small>`:''}</span>${k===present?icon('Check',14):''}</button>`).join('')||'<p class="muted">没有找到，试试名称的一部分</p>';
 $('.menu-list').scrollTop=0;
}
async function supplementImage(data){
 const m=modal;
 if(!m||m.type!=='review'||m.saving)return;
 const e=current(),r=e.row;
 m.saving=true;busy('补充本局数据','查找评分、符文和缺失字段');
 try{
    const parsed=await api('analyze',{data:data.split(',')[1],extra:true});
    parsed.rows.forEach(adaptRole);let candidate=parsed.rows[0];
    if(parsed.rows.length>1){
       const matches=parsed.rows.filter(x=>x.champ===r.champ&&['k','d','a'].every(k=>x[k]==null||r[k]==null||x[k]===r[k]));
       const sameRole=matches.length&&matches.every(q=>q.layout==='roster'&&q.role&&q.role===matches[0].role);
       if(matches.length!==1&&!sameRole)throw new Error('图片有多条记录，无法唯一匹配本局，请裁出本人数据后补充。');
       candidate=matches[0];
    }
    if(candidate.champ&&r.champ&&r.champ!==candidate.champ||['k','d','a'].some(k=>hasNumber(r[k])&&hasNumber(candidate[k])&&r[k]!==candidate[k]))throw new Error('新图的英雄或击杀数据与这局不一致，未合并。');
    const saved=structuredClone(r),q=candidate;
    let changes=0;
    if(q.roleRow&&!r.role)r.roleRow=q.roleRow;
    for(const k of ['champ','result','mode','role','secondary','played','k','d','a','damage','cs','gold','kp','duration']){
      if((r[k]==null||r[k]==='')&&q[k]!=null&&q[k]!==''){r[k]=q[k];changes++}
    }
    if(q.items?.length&&!r.items?.length){r.items=q.items;changes++}
    if(q.build?.length&&(!r.build?.length&&!r.shoeOrder||await ask('替换原来的出装顺序？','保留原战绩和终局装备，使用这张图的成装候选，保存前可以撤销。','替换并核对'))){
       m.tab='order';
       r.build=q.build;r.buildSource='image';r.shoeOrder='';changes++;
       r.hints=unique([...(r.hints||[]),'已识别成装候选，请到「出装顺序」核对']);
    }
    if(q.shards)q.shards.forEach((k,j)=>{if(k&&!r.shards[j]){r.shards[j]=k;changes++}});
    if(q.runes?.length){
       const c=coreOf(r);
       if(!c||!coreOf(q)||c===coreOf(q)){
         const combined=unique([...r.runes,...q.runes]).slice(0,6);
         if(combined.length>r.runes.length){
           const rp=runePlan({...r,runes:combined});
           if(!rp.extra.length&&rp.b.filter(Boolean).length<=2){r.runes=rp.ordered;r.primary=rp.main;r.secondary=rp.sub;changes++}
           else toast('有冲突的符文未自动合并，请在符文树中确认。','info')
         }
       }
    }
    if(q.scoreOptions?.length){
       r.scoreOptions=q.scoreOptions;changes++;
       const same=q.scoreOptions.filter(it=>it.champ&&it.champ===r.champ&&['k','d','a'].every(k=>!hasNumber(r[k])||!hasNumber(it[k])||r[k]===it[k]));
       if(same.length===1&&!hasNumber(r.score)){r.score=same[0].value;r.scoreType='screen'}
    }else if(hasNumber(q.score)&&!hasNumber(r.score)){r.score=q.score;r.scoreType='screen';changes++}
    else if(hasNumber(q.score)&&r.score!==q.score){r.scoreOptions=[{index:1,value:q.score}];changes++}
    if(changes){
       e.before={row:saved,src:e.src,original:e.original,title:e.title};
       e.original=e.original||e.src;e.src=data;e.extra=data;e.title='补充截图';m.dirty=true;
       toast(m.tab==='order'?'已填入购买顺序，请核对后确认。':'已补充识别到的数据，请核对后保存。');
    }else toast('未找到可补充的空白项，请核对是否为本人战绩、阵容或构建页。','info',5500);
 }catch(err){fail(err)}
 finally{m.saving=false;if(modal===m)drawReview()}
}
async function saveReview(){
 const m=modal;
 if(!m||m.saving)return;
 const chosen=m.entries.filter(e=>e.selected&&!e.duplicate);
 if(!chosen.length){toast('请先勾选要保存的对局','info');return}
 for(const entry of chosen){
   const problem=checkRow(entry.row);
   if(problem){m.index=m.entries.indexOf(entry);m.tab="base";if(entry.row.badDuration)m.more=true;drawReview();toast(problem,'error');return}
 }
 const allowed=Object.keys(newRecord()).filter(k=>k!=='hints').concat(['signature','uid','revision']);
 const sanitize=r=>Object.fromEntries(allowed.filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));
 m.saving=true;drawReview(true);
 try{
   let message='';
   const emptyBefore=!state.all.length;
   if(m.editing){
      await api('edit',{row:sanitize(chosen[0].row)});message='修改已保存';
   }else{
      const reply=await api('save',{rows:chosen.map(e=>sanitize(e.row))});
      message=`已保存 ${reply.added} 场${reply.skipped?'，跳过 '+reply.skipped+' 条重复记录':''}`;
   }
   await refresh();dismiss();
   if(!m.editing){state.missing='';state.libHero='';
   state.libraryQueue='';
   const p=prefs(),added=chosen.map(e=>e.row).filter(r=>r.included&&r.result!=='remake');
   if(emptyBefore&&added.length&&p.mode===SOLO&&!added.some(r=>queueOf(r)===SOLO))p.mode=queueOf(added[0]);
   const example=added.find(r=>p.mode==='全部模式'||queueOf(r)===p.mode);
   if(example){
     state.hero=p.last=example.champ;
     state.focusLane=example.role&&roleDefault(example.champ)&&roleDefault(example.champ)!==example.role?example.role:'';
     resetStudy();writeProfile();
   }else state.route='library';
   state.filters=filtersBlank();state.marked.clear();state.status='all';state.query='';state.page=1;state.pairs=[];if(!['overview','library'].includes(state.route))state.route='library'}
   render(!m.editing);toast(message);
 }catch(err){m.saving=false;drawReview(true);fail(err)}
}


async function localPicker(){
 if(!canImport())return;
 modal={type:'local',phase:'index',rows:[],selected:new Set(),search:'',message:'正在查找本机对局索引…',pending:true};
 const m=modal;drawLocal();
 try{
    const info=await api('akari');
    m.rows=info.rows;m.message=info.notice||`本机索引有 ${info.rows.length} 条记录，登录后只会匹配当前账号。`;
 }catch(err){m.message=err.message}
 m.pending=false;if(modal===m)drawLocal();
}
async function syncLocal(){
 const m=modal;if(m.pending)return;
 m.pending=true;m.error='';drawLocal();
 try{
    const resp=await api('recent');
    m.phase='client';m.rows=resp.rows;m.message=resp.notice;
    m.selected.clear();m.search='';
 }catch(err){m.error=err.message}
 m.pending=false;if(modal===m)drawLocal();
}
function localResults(){
 const m=modal;
 return m.rows.filter(r=>[r.game,r.server,r.recorded,r.played,r.mode,nameOf('champions',r.champ),CAT.champions[r.champ]?.title,r.source==='akari'?'akari':''].join(' ').toLowerCase().includes(m.search.trim().toLowerCase()));
}
function drawLocal(){
 const m=modal,ready=m.phase==='client',list=localResults(),pending=m.pending,size=m.selected.size;
 const title=ready?'勾选本人的对局':'读取 Akari 对局';
 const box=`<div class="local-top">
 <div class="connect-banner"><div class="ll-icon">${icon(ready?'CircleCheck':'Monitor',23)}</div><div><strong>${ready?'已读取当前登录账号':'通过本机客户端补全战绩'}</strong>
 <p>${ready?'勾选后再取对局详情和可用的购买时间线。只有确认保存的场次才会写入战绩库。':'Akari 本机索引只有编号。点击读取后，软件将通过本机 League Client API 只读查询当前登录账号的对局，不保存登录凭证。'}</p></div>
 ${btn('syncLocal',pending?'读取中…':ready?'重新读取':'读取本人战绩',pending?'LoaderCircle':ready?'RefreshCw':'ArrowRight',ready?'small':'primary',pending?'disabled':'')}</div>
 ${m.error?`<div class="hints">${icon('CircleAlert')}<span>${h(m.error)}</span></div>`:''}
 <div class="local-bar"><div class="search">${icon('Search',16)}<input id="searchLocal" value="${h(m.search)}" placeholder="${ready?'英雄、模式或对局号':'搜索对局号或模式'}" aria-label="搜索本机对局"></div>
 <span>${h(m.message||('共 '+list.length+' 场，可一次勾选 30 场'))}</span>${ready?btn('selectLocal',size?'清空':'选取前 20 场','','small ghost'):''}</div></div>`;
 let content;
 if(list.length){
   const columns=ready?['','英雄 / 模式','胜负','击杀 / 死亡 / 助攻','时间或对局号','来源']:['本机索引','所属平台','记录时间','队列','状态'];
   content=`<table><thead><tr>${columns.map(col=>`<th>${col}</th>`).join('')}</tr></thead><tbody>${list.map(r=>{
    const exists=existing(r);
    if(!ready)return `<tr><td>#${h(r.game)}</td><td>${h(r.server||'—')} · 账号 ${r.account}</td><td>${h(r.recorded||'—')}</td><td>${h(r.mode||'—')}</td><td class="muted">${exists?'已保存':'待匹配本人'}</td></tr>`;
    return `<tr data-act="localRow" data-id="${h(r.game)}" class="${m.selected.has(r.game)?'marked':''}"><td class="checks"><input type="checkbox" data-local="${h(r.game)}" aria-label="选择对局 ${h(r.game)}" ${exists?'disabled':''} ${m.selected.has(r.game)?'checked':''}></td>
      <td><div class="actions">${r.champ?pic('champions',r.champ,29):icon('Clock',17)} <span>${r.champ?h(nameOf('champions',r.champ)):'待补全'} <small class="muted">${h(r.mode)}</small></span></div></td>
      <td>${r.result?resultMark(r):'—'}</td><td>${r.indexOnly?'勾选后获取详情':triplet(r)}</td><td>${h(r.played?timeOf(r):'#'+r.game)}</td><td class="muted">${exists?'已保存':h(sources[r.source])}</td></tr>`;
   }).join('')}</tbody></table>`;
 }else content=noRows(pending?'正在读取…':m.search?'未找到符合条件的记录':'暂未发现索引，仍可读取本机客户端或使用截图');
 const old=$('.local-list')?.scrollTop||0;
 enterDialog(dialog(title,box+`<div class="local-list">${content}</div>`,`${btn('capture','识别当前 Akari 窗口','ScanLine','small quiet',pending?'disabled':'')}${btn('pickImages','导入截图','ImagePlus','small quiet',pending?'disabled':'')}<div class="side-fill"></div>${ready?btn('localContinue',pending?'正在补全…':'核对所选 '+size+' 场','ArrowRight','primary',pending||!size?'disabled':''):btn('import','其他导入方式','','ghost')}`,'local-dialog'));
 $('.local-list').scrollTop=old;
}
function toggleLocal(gid,checked){
 const m=modal,r=m.rows.find(row=>row.game===gid);
 if(!r||existing(r)||m.pending||m.phase!=='client')return;
 if(checked&&m.selected.size>=30)toast('每批最多选择 30 局','info');
 else if(checked)m.selected.add(gid);else m.selected.delete(gid);
 drawLocal();
}
async function localContinue(){
 const m=modal;if(m.pending||!m.selected.size)return;
 const list=m.rows.filter(r=>m.selected.has(r.game)),needs=list.filter(r=>r.needsDetail).map(r=>r.game);
 let details=[];
 m.pending=true;drawLocal();
 try{
   if(needs.length)details=(await api('details',{ids:needs},350000)).rows;
 }catch(err){m.error=err.message}
 if(modal!==m)return;
 const entries=[];
 for(const row of list){
   const full=details.find(r=>r.game===row.game);
   if(row.indexOnly&&!full)continue;
   const ready=full?{...full,source:row.source}:row;
   if(full&&row.shards?.length)ready.shards=row.shards.map((x,i)=>full.shards?.[i]||x);
   if(full&&hasNumber(row.score)&&!hasNumber(full.score)){ready.score=row.score;ready.scoreType=row.scoreType}
   if(!full&&row.needsDetail)ready.hints=unique([...(ready.hints||[]),'完整详情不可用，已保留本人战绩，缺少的评分可补图']);
   entries.push(ready);
 }
 m.pending=false;
 if(!entries.length){m.error=m.error||'未能取得所选场次的本人详情，请换一局或导入截图。';drawLocal();return}
 openReview([{rows:entries,chooseOne:false}]);
 if(list.length>entries.length)toast((list.length-entries.length)+' 条索引未能取得详情，未计入。','info',5400);
}
function detail(id,tab='base'){
 const r=activeRows().find(r=>r.uid===id);if(!r)return;
 modal={type:'detail',r,tab};
 const stat=(title,num)=>`<div><span>${title}</span><strong>${num}</strong></div>`;
 const panel=tab==='base'?`<div class="dialog-body detail-body">
 <div class="detail-hero">${pic('champions',r.champ,59)}<div><h2>${h(nameOf('champions',r.champ))} ${resultMark(r)}</h2><p>${h([r.mode,r.role,timeOf(r),duration(r.duration),r.patch&&'版本 '+r.patch].filter(Boolean).join(' · '))}</p></div><span class="tag ${r.included?'good':''}">${r.included?'已计入':'未计入'}</span></div>
 <div class="detail-stats">${stat('击杀 / 死亡 / 助攻',triplet(r))+stat('K / D',showRatio(ratio(r.k,r.d)))+stat('KDA',showRatio(ratio(r.k+r.a,r.d)))+stat('Akari 评分',`<b class="gold">${dec(r.score)}</b>`)}
 ${stat('英雄伤害',intFmt(r.damage))+stat('补刀',intFmt(r.cs))+stat('经济',intFmt(r.gold))+stat('参团率',hasNumber(r.kp)?r.kp+'%':'—')}</div>
 ${kitPreview(r,true)}${gearPreview(r,true)}
 <button class="order-link" data-act="rowTab" data-v="order">${icon('ListChecks',16)} ${r.build?.length&&!verified(r)?'成装顺序待核对':ORDER_NAMES[orderOf(r)]} <small>${MAGIC[magicOf(r)]}${r.pressure?' · '+PRESSURE[r.pressure]:''}</small>${icon('ChevronRight',16)}</button>
 ${r.note?`<h4>复盘备注</h4><p class="detail-note">${h(r.note)}</p>`:''}
 <p class="mini-note">${h([sources[r.source],r.game&&'#'+r.game,scoreSources[r.scoreType]||'无评分'].filter(Boolean).join(' · '))}</p>
 </div>`:`<div class="form-scroll">${loadoutPage(r,true)}</div>`;
 enterDialog(dialog('对局详情',rowTabs(r,true)+panel,state.demo?btn('close','关闭','','primary'):`${r.result!=='remake'?btn('toggleDetail',r.included?'不计入统计':'计入统计',r.included?'CircleMinus':'CircleCheck','quiet'):''}<div class="side-fill"></div>${btn('edit','编辑对局','Pencil')+btn('supplementDetail','补充截图','ImagePlus','primary')}`,'detail-dialog tab-'+tab));
}
function showGroup(key){
 const group=groupRows(included(),analysisGroup()).find(g=>g.key===key);if(!group)return;
 modal={type:'group'};
 enterDialog(dialog(groupLabel(key),`<div class="group-list">${matchesTable(group.records,false)}</div>`,btn('close','返回对比','','primary'),'local-dialog',`${group.n} 场 · ${group.w} 胜 ${group.l} 负`));
}
