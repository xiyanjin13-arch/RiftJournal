'use strict';
function resetFiltering(){
 state.missing='';state.libHero='';state.focusLane='';state.libraryQueue='';resetStudy();
 state.filters=filtersBlank();state.filtersOpen=false;state.orderMagic='all';state.orderPressure='';state.firstItem='';state.pendingPage=1;state.query='';state.status='all';state.page=1;
 state.marked.clear();state.comparePage=1;state.pairs=[];state.compareSearch='';
}
function go(page){
 if(!pages[page])return;
 clearTimeout(toastTimer);$('#toast').className='';
 state.route=page;state.marked.clear();
 if(page==='order'){state.orderMagic='all';state.orderPressure='';state.firstItem='';state.pendingPage=1}
 if(page==='shards'||page==='compare'){state.compareSearch='';state.minGames=1}
 state.page=1;state.pairs=[];state.comparePage=1;render(true)
}
function switchDemo(){
 state.demo=!state.demo;state.hero='';state.sequenceMode='';
 if(state.demo){state.examples=makeExamples();state.demoProfile=demoPreferences()}
 resetFiltering();state.group='core';state.minGames=1;state.sort='n';state.asc=false;
 go('overview');
}
function selectPair(key){
 const i=state.pairs.indexOf(key);
 if(i>=0)state.pairs.splice(i,1);
 else if(state.pairs.length>=2){toast('已选两组，取消其中一组后可更换。','info');render();return}
 else state.pairs.push(key);
 render();
 if(state.pairs.length===2)$('.duel')?.scrollIntoView({block:'nearest'});
}
async function toggleRows(ids,enabled){
 if(!ids.length)return;
 let count=0;
 if(state.demo){
   activeRows().forEach(r=>{if(ids.includes(r.uid)&&r.included!==enabled&&r.result!=='remake'){r.included=enabled;count++}});
 }else{
   const result=await api('include',{ids,enabled});count=result.changed;await refresh();
 }
 state.marked.clear();render();
 if(count)toast(`${count} 场${enabled?'已计入统计':'已从统计中移出，记录仍保留'}`);
 else toast('没有需要调整的对局','info');
}
async function exportData(mode){
 if(state.demo)return;
 const isBackup=mode==='backup',visible=mode==='exportVisible';
 const data=await api(isBackup?'backup':'csv',visible?{ids:libRows().map(r=>r.uid)}:{});
 if(visible&&!libRows().length){toast('没有可导出的对局','info');return}
 const ok=await api('saveFile',{kind:isBackup?'json':'csv',text:isBackup?JSON.stringify(data,null,2):data},600000);
 if(ok)toast(isBackup?'战绩库已备份':'CSV 已导出');
}
async function restoreData(file){
 if(!file||state.demo)return;
 if(file.size>32*1024*1024)throw new Error('备份过大，请核对文件');
 const text=await readFile(file,true);
 let data;
 try{data=JSON.parse(text.replace(/^\uFEFF/,''))}catch{}
 if(!data||data.kind!=='rift-journal'||data.version!==1||!Array.isArray(data.records))throw new Error('请选择本软件导出的 JSON 备份');
 if(!await ask('合并备份中的 '+data.records.length+' 场记录？','重复编号将跳过，现有记录和已做的修改都会保留。','合并备份'))return;
 const info=await api('restore',{text});await refresh();render();
 toast(`已恢复 ${info.added} 场，跳过 ${info.skipped} 条重复记录`);
}
function openFile(id){const f=$(id);f.value='';f.click()}
function zoomClose(){$('#overlay').innerHTML='';zoom=null}
async function act(el){
 const {act:action,v,id,key,i}=el.dataset;
 const m=modal;
 if(loadoutAction(el)||researchAction(el))return;
 switch(action){
  case 'go':go(v);return;
  case 'toggleDemo':switchDemo();return;
  case 'resetFilters':resetFiltering();break;
  case 'resetCompare':resetFiltering();state.minGames=1;state.group='core';break;
  case 'moreFilters':state.filtersOpen=!state.filtersOpen;break;
  case 'heroes':openHeroes();return;
  case 'poolSelect':dismiss();chooseHero(v);return;
  case 'pinHero':togglePin(v);return;
  case 'sequenceMode':state.sequenceMode=v;render();return;
  case 'duoList':openSequenceList(v);return;
  case 'hero':chooseHero(v);return;
  case 'linkRow':return linkRow(id);
  case 'linkNew':openReview([{...m.g,rows:[m.g.rows[m.index]]}]);return;
  case 'missing':state.missing=v;state.marked.clear();state.page=1;break;
  case 'editShard':{const row=state.all.find(t=>t.uid===id);if(row&&!state.demo){manualRecord(row);setTab('shard')}return}
  case 'editTree':{const row=state.all.find(t=>t.uid===id);if(row&&!state.demo){manualRecord(row);setTab('tree')}return}
  case 'status':state.status=v;state.page=1;state.marked.clear();break;
  case 'sortLibrary':state.tableAsc=state.tableSort===v?!state.tableAsc:false;state.tableSort=v;state.page=1;break;
  case 'page':state.page=+v;render(true);return;
  case 'comparePage':state.comparePage=+v;render();$('.compare-card')?.scrollIntoView({block:'start'});return;
  case 'detail':detail(id);return;
  case 'edit':manualRecord(m.r);if(m.tab&&m.tab!=='base')setTab(m.tab);return;
  case 'supplementDetail':manualRecord(m.r);openFile('#images');return;
  case 'toggleDetail':dismiss();await toggleRows([m.r.uid],!m.r.included);return;
  case 'toggle':{const r=activeRows().find(r=>r.uid===id);if(r)await toggleRows([id],!r.included);return}
  case 'deselect':state.marked.clear();break;
  case 'selectAcross':state.marked=new Set(libRows().map(r=>r.uid));break;
  case 'markIn':case 'markOut':await toggleRows([...state.marked],action==='markIn');return;
  case 'pair':selectPair(key);return;
  case 'clearPair':state.pairs=[];break;
  case 'groupJump':state.group=el.dataset.kind;state.minGames=1;state.compareSearch='';state.route='compare';state.comparePage=1;state.pairs=[key];render(true);return;
  case 'groupDetails':showGroup(key);return;
  case 'sortCompare':state.asc=state.sort===v?!state.asc:false;state.sort=v;state.comparePage=1;break;
  case 'local':return localPicker();
  case 'syncLocal':return syncLocal();
  case 'localRow':toggleLocal(id,!m.selected.has(id));return;
  case 'selectLocal':
   if(m.selected.size)m.selected.clear();else localResults().filter(r=>!existing(r)).slice(0,20).forEach(r=>m.selected.add(r.game));drawLocal();return;
  case 'localContinue':return localContinue();
  case 'import':showImporter();return;
  case 'capture':return capture();
  case 'pickImages':case 'extra':if(canImport())openFile('#images');return;
  case 'pickJson':if(canImport())openFile('#jsonFile');return;
  case 'manual':manualRecord();return;
  case 'close':return requestClose();
  case 'approve':answer(true);return;
  case 'reject':answer(false);return;
  case 'pick':showMenu(el);return;
  case 'choose':if(menu)assignChoice(menu.kind,menu.slot,key);return;
  case 'closeMenu':closeMenu();return;
  case 'result':{
    const r=current().row;
    if(r.result!==v&&r.scoreType==='akari15'){r.score=null;r.scoreType=''}
    r.result=v;m.dirty=true;drawReview(true);return
  }
  case 'chooseScore':{
    const r=current().row,c=r.scoreOptions[+i];
    if(c.champ&&r.champ&&c.champ!==r.champ||['k','d','a'].some(k=>hasNumber(c[k])&&hasNumber(r[k])&&r[k]!==c[k])){
      if(!await ask('这列与本局信息不一致','请确认选择的是本人。继续只会填入这列的评分，并保留已填写的对局信息。','仅填评分'))return;
    }else{
      if(c.champ&&!r.champ)r.champ=c.champ;
      ['k','d','a'].forEach(k=>{if(hasNumber(c[k])&&!hasNumber(r[k]))r[k]=c[k]});
    }
    r.score=c.value;r.scoreType='screen';m.dirty=true;drawReview(true);return
  }
  case 'reviewAll':{
    const clear=m.entries.some(e=>e.selected);
    m.entries.forEach(e=>e.selected=!clear&&!e.one&&!e.duplicate&&!e.maybe&&rowReady(e.row));
    if(!clear&&!m.entries.some(e=>e.selected))toast('多人表或疑似重复项请逐条确认。','info');
    drawReview(true);return
  }
  case 'queue':m.index=+i;drawReview();return;
  case 'saveReview':return saveReview();
  case 'switchImage':{const e=current();if(!e.extra)e.extra=e.src;e.src=e.src===e.original?e.extra:e.original;e.title=e.src===e.original?'主截图':'补充截图';drawReview(true);return}
  case 'undoExtra':{const e=current();if(e.before){Object.assign(e,e.before);e.before=null;e.extra=null;m.tab='base';drawReview(true)}return}
  case 'zoom':openZoom();return;
  case 'zoomClose':zoomClose();return;
  case 'zoomPlus':case 'zoomMinus':{
    zoom.factor=Math.max(.25,Math.min(6,zoom.factor*(action==='zoomPlus'?1.3:1/1.3)));
    const img=$('.zoom-area img');img.style.maxWidth=img.style.maxHeight='none';img.style.width=Math.round(zoom.factor*img.naturalWidth)+'px';return
  }
  case 'exportVisible':case 'backup':case 'csv':return exportData(action);
  case 'restore':openFile('#restore');return;
  default:return;
 }
 render();
}
document.addEventListener('click',e=>{
 if(e.target.closest('input,select,textarea,summary'))return;
 const target=e.target.closest('[data-act]');
 if(target&&!target.disabled)act(target).catch(fail);
});
document.addEventListener('change',e=>{
 const t=e.target,d=t.dataset;
 if(d.laneHero){setHomeLane(d.laneHero,t.value);return}
 if(t.id==='focusQueue'){prefs().mode=t.value;state.focusLane='';resetStudy();writeProfile();render();return}
 if(t.id==='libraryQueue'){state.libraryQueue=t.value;state.page=1;state.marked.clear();render();return}
 if(t.id==='duoA'||t.id==='duoB'){setSequenceChoice(t.id,t.value);return}
 if(t.id==='focusLane'){state.focusLane=t.value;resetStudy();state.comparePage=state.pendingPage=1;render();return}
 if(t.id==='lineupSelect'){modal.index=Number(t.value);drawLink();return}
 if(t.id==='roleSequence'){try{localStorage.setItem('akari.rank.order',t.value);toast('已设置新截图行序为 '+layoutLabel())}catch{fail(new Error('行序保存失败'))}return}
 if(t.id==='orderFirst'||t.id==='orderPressure'){state[t.id==='orderFirst'?'firstItem':'orderPressure']=t.value;state.pendingPage=1;render();return}
 if(d.filter){state.firstItem='';state.pendingPage=1;state.filters[d.filter]=t.value;if(d.filter==='days'){state.filters.from='';state.filters.to=''}state.page=state.comparePage=1;state.pairs=[];state.marked.clear();render();return}
 if(d.field){if(t.tagName==='SELECT')editField(t);return}
 if(d.mark){if(t.checked)state.marked.add(d.mark);else state.marked.delete(d.mark);render();return}
 if(d.pair){selectPair(d.pair);return}
 if(d.q!==undefined){markForReview(+d.q,t.checked);return}
 if(d.local){toggleLocal(d.local,t.checked);return}
 switch(t.id){
  case 'images':case 'jsonFile':loadFiles(t.files).catch(fail);break;
  case 'restore':restoreData(t.files[0]).catch(fail);break;
  case 'inStats':current().row.included=t.checked;modal.dirty=true;drawReview(true);break;
  case 'markPage':$$('[data-mark]').forEach(el=>t.checked?state.marked.add(el.dataset.mark):state.marked.delete(el.dataset.mark));render();break;
  case 'groupBy':state.group=t.value;state.pairs=[];state.compareSearch='';state.comparePage=1;render();break;
  case 'minGames':state.minGames=+t.value;state.pairs=[];state.comparePage=1;render();break;
  case 'pairOnly':state.pairOnly=t.checked;render();break;
 }
});
function textChange(t){
 const pos=t.selectionStart;
 if(t.id==='poolQuery'){modal.q=t.value;drawPool();$('#poolList').scrollTop=0;return}
 if(t.id==='pickSearch'){fillChoices(t.value);return}
 if(t.id==='searchLibrary'){state.query=t.value;state.page=1;state.marked.clear();render()}
 else if(t.id==='searchCompare'){state.compareSearch=t.value;state.comparePage=1;render()}
 else if(t.id==='searchLocal'){modal.search=t.value;drawLocal()}
 else return;
 showFocus('#'+t.id,pos);
}
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.field){editField(t);return}if(!e.isComposing)textChange(t)});
document.addEventListener('compositionend',e=>textChange(e.target));
document.addEventListener('toggle',e=>{if(e.target.id==='moreForm'&&modal?.type==='review')modal.more=e.target.open},true);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
   e.preventDefault();
   if(confirmBox)answer(false);else if(zoom)zoomClose();else if(menu)closeMenu();else if(modal)requestClose().catch(fail);
 }else if(e.key==='Enter'&&e.target.id==='pickSearch'){$('.menu-opt')?.click();e.preventDefault()}
 else if(e.ctrlKey&&e.key.toLowerCase()==='o'&&!modal){e.preventDefault();showImporter()}
 else if(e.ctrlKey&&e.key==='Enter'&&modal?.type==='review'&&!menu&&!confirmBox){e.preventDefault();saveReview().catch(fail)}
 else if(e.key==='Tab'&&(menu||modal||zoom||confirmBox)){
   const parent=confirmBox||zoom?$('#overlay'):menu?$('#popover'):$('#modal');
   const tabbable=$$('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]',parent).filter(el=>el.getClientRects().length);
   if(!tabbable.length)return;
   if(!parent.contains(document.activeElement)||e.shiftKey&&document.activeElement===tabbable[0]||!e.shiftKey&&document.activeElement===tabbable.at(-1)){e.preventDefault();tabbable[e.shiftKey?tabbable.length-1:0].focus()}
 }
});
document.addEventListener('paste',e=>{
 if(zoom||confirmBox||menu||modal?.type==='heroes')return;
 const files=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));
 if(files.length){e.preventDefault();loadFiles(files).catch(fail)}
});
let dragDepth=0;
document.addEventListener('dragenter',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();dragDepth++;$('#drop').classList.add('on')}});
document.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'});
document.addEventListener('dragleave',e=>{e.preventDefault();if(--dragDepth<=0){dragDepth=0;$('#drop').classList.remove('on')}});
document.addEventListener('drop',e=>{e.preventDefault();dragDepth=0;$('#drop').classList.remove('on');if(!zoom&&!confirmBox&&!menu&&modal?.type!=='heroes')loadFiles(e.dataTransfer.files).catch(fail)});
function tooltip(el){
 const tip=$('#tip');if(!el){tip.style.display='none';return}
 tip.textContent=el.dataset.tip;tip.style.display='block';const box=el.getBoundingClientRect();
 tip.style.left=Math.max(12,Math.min(innerWidth-tip.offsetWidth-16,box.left+box.width*.5-tip.offsetWidth*.5))+'px';
 tip.style.top=(box.top>tip.offsetHeight+12?box.top-tip.offsetHeight-8:box.bottom+8)+'px';
}
document.addEventListener('mouseover',e=>tooltip(e.target.closest('[data-tip]')));
document.addEventListener('focusin',e=>tooltip(e.target.closest('[data-tip]')));
document.addEventListener('scroll',()=>tooltip(null),true);
window.addEventListener('resize',()=>{if(menu)closeMenu()});
async function init(){
 [CAT,RULES]=await Promise.all(['catalog','rules'].map(async k=>(await fetch(k+'.json')).json()));
 if(RULES.version!==CAT.version)throw new Error('静态数据版本不匹配，请完整解压新版文件');
 CAT.shards=Object.fromEntries(Object.entries(RULES.shards).map(([k,s])=>[k,{name:s[0]}]));
 state.examples=makeExamples();
 await refresh();loadProfile();render(true);
}
init().catch(e=>{$('#main').innerHTML=`<div class="boot">无法打开本机战绩库<br>${h(e.message)}<br>${btn('retry','重新读取','RefreshCw')}</div>`;$('[data-act="retry"]').onclick=()=>location.reload()});
