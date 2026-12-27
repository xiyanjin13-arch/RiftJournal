'use strict';
const $=(s,p=document)=>p.querySelector(s), $$=(s,p=document)=>[...p.querySelectorAll(s)];
const h=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const icon=(name,size=17,extra='')=>`<svg class="ico ${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[name]||''}</svg>`;
const btn=(action,label,glyph='',cls='',more='')=>`<button type="button" class="btn ${cls}" data-act="${action}" ${more}>${glyph?icon(glyph):''}${label}</button>`;
const ib=(action,glyph,title,more='',cls='')=>`<button type="button" class="ib ${cls}" aria-label="${h(title)}" title="${h(title)}" data-act="${action}" ${more}>${icon(glyph,17)}</button>`;
const keys=Object.keys, unique=a=>Array.from(new Set(a)), hasNumber=x=>x!==''&&x!=null&&Number.isFinite(+x);
const intFmt=x=>hasNumber(x)?Number(x).toLocaleString('zh-CN'):'—';
const dec=(x,p=2)=>hasNumber(x)?Number(x).toFixed(p):'—';
const pct=(x,p=1)=>hasNumber(x)?(x*100).toFixed(p).replace(/\.0$/,'')+'%':'—';
const ratio=(n,d)=>d?n/d:n?Infinity:null, showRatio=x=>x===Infinity?'完美':dec(x);
const dataAttr=(k,v)=>`data-${k}="${h(v)}"`;
const today=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const timeOf=r=>r.played?r.played.replace('T',' '):r.whenHint?'截图时 '+r.whenHint:'日期未填';
const shortDate=r=>r.played?r.played.substring(5).replace('T',' '):r.whenHint?'截图时 '+r.whenHint:'日期未填';
const duration=s=>s!=null&&s!==''?`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`:'';
const sources={image:'战绩截图',window:'Akari 窗口',akari:'Akari 索引',client:'本机客户端',manual:'手动录入',file:'战绩文件',demo:'示例'};
const scoreSources={akari15:'按 Akari 1.5 单局公式复算',manual:'手动填写',screen:'从截图读取',reported:'对局文件提供',demo:'示例评分'};
const modes=['单双排位','灵活排位','匹配','快速模式','极地大乱斗','海克斯大乱斗','斗魂竞技场','无限火力','自定义','人机','其他'];
const roles=['上路','打野','中路','下路','辅助'];
const filtersBlank=()=>({champ:'',role:'',mode:'',days:'',from:'',to:'',patch:'',item:'',rune:''});
const state={route:'overview',all:[],demo:false,examples:[],filters:filtersBlank(),filtersOpen:false,shardGroup:'shard0',orderMagic:'all',orderPressure:'',firstItem:'',pendingPage:1,homeRune:'core',homeGear:'item',query:'',status:'all',page:1,marked:new Set(),group:'core',sort:'n',asc:false,minGames:1,compareSearch:'',pairs:[],comparePage:1,pairOnly:true,preview:'core',tableSort:'date',tableAsc:false};
let CAT, serial=0,toastTimer,modal=null,menu=null,zoom=null,confirmBox=null;
const requests=new Map();
const host=window.chrome?.webview;
if(host)host.addEventListener('message',e=>{
 let msg=e.data;if(typeof msg==='string')msg=JSON.parse(msg);
 const task=requests.get(msg.id);if(!task)return;
 requests.delete(msg.id);clearTimeout(task.timer);
 if(msg.ok)task.resolve(msg.value);else task.reject(new Error(msg.error||'操作未完成'));
});
function api(op,args={},ms=80000){
 if(!host)return Promise.reject(new Error('请用桌面版打开峡谷手记'));
 return new Promise((resolve,reject)=>{
  const id=++serial;
  const timer=setTimeout(()=>{requests.delete(id);reject(new Error('处理超时，请缩小图片范围或重新打开软件'))},ms);
  requests.set(id,{resolve,reject,timer});
  host.postMessage({op,id,args});
 });
}
function toast(text,kind='ok',ttl=3600){
 clearTimeout(toastTimer);
 const el=$('#toast');el.className='visible '+kind;
 el.innerHTML=icon(kind==='error'?'CircleAlert':kind==='info'?'Info':'CircleCheck',18)+`<span>${h(text)}</span>`;
 toastTimer=setTimeout(()=>el.className='',ttl);
}
function fail(e){toast(e?.message||'操作未完成','error',6000)}
async function refresh(){state.all=await api('list')}
function activeRows(){return state.demo?state.examples:state.all}
function getItem(kind,key){return CAT[kind]?.[key]}
function nameOf(kind,key){return getItem(kind,key)?.name||(key?'#'+key:'未填写')}
function pic(kind,key,size=28,classes=''){
 const row=getItem(kind,key);
 if(!row)return `<span class="pic blank ${classes}" style="--sz:${size}px" title="${key?'未知编号 '+h(key):'未填写'}">${key?'?':''}</span>`;
 const x=(row.i%CAT.cols)*size,y=Math.floor(row.i/CAT.cols)*size;
 const title=kind==='champions'?row.title+' · '+row.name:row.name;
 return `<span role="img" aria-label="${h(title)}" class="pic ${kind} ${classes}" title="${h(title)}" style="--sz:${size}px;background-position:-${x}px -${y}px;background-size:${size*CAT.cols}px auto"></span>`;
}
const coreOf=r=>r.runes?.find(k=>CAT.runes[k]?.slot===0)||'';
const canonical=id=>CAT.items[id]?.canonical||id;
const resultMark=r=>`<span class="result ${r.result}">${({win:'胜利',loss:'失败',remake:'重开'})[r.result]||'待确认'}</span>`;
const triplet=r=>`<span class="triplet">${r.k??'–'} <i>/</i> <em>${r.d??'–'}</em> <i>/</i> ${r.a??'–'}</span>`;
function itemStrip(items,size=26,fill=true){
 const a=items||[];
 return `<span class="strip">${Array.from({length:fill?6:a.length},(_,i)=>pic('items',a[i],size)).join('')}</span>`;
}
function runeStrip(r,size=25){return `<span class="strip rune-strip">${pic('runes',coreOf(r),size)}${pic('runes',runePlan(r).sub,size-4)}</span>`}
function labelText(title,tip){return `<span class="labelText">${title} ${tip?`<span tabindex="0" data-tip="${h(tip)}">${icon('CircleHelp',14)}</span>`:''}</span>`}
function select(options,current,attrs='',cls=''){
 return `<select class="input ${cls}" ${attrs}>${options.map(o=>{const [val,title]=Array.isArray(o)?o:[o,o];return `<option value="${h(val)}" ${String(current)===String(val)?'selected':''}>${h(title)}</option>`}).join('')}</select>`;
}
const seg=(options,selected,op)=>`<div class="seg">${options.map(([value,label])=>`<button type="button" data-act="${op}" data-v="${h(value)}" class="${selected===value?'on':''}" aria-pressed="${selected===value}">${h(label)}</button>`).join('')}</div>`;
function showFocus(sel,pos=null){
 const el=$(sel);if(el){el.focus({preventScroll:true});if(pos!==null&&el.setSelectionRange)el.setSelectionRange(pos,pos)}
}
function ask(title,description,action='确认',kind='primary'){
 return new Promise(resolve=>{
  confirmBox=resolve;
  $('#overlay').innerHTML=`<div class="veil higher"><section class="dialog small-dialog" role="alertdialog" aria-label="${h(title)}"><div class="dialog-body"><h2>${h(title)}</h2><p>${h(description)}</p><div class="actions end">${btn('reject','取消')+btn('approve',h(action),'',kind)}</div></div></section></div>`;
  showFocus('[data-act="reject"]');
 })
}
function answer(yes){const done=confirmBox;confirmBox=null;$('#overlay').innerHTML='';if(done)done(yes)}
function noRows(txt='没有符合条件的对局',more=''){
 return `<div class="no-rows">${icon('ListFilter',29)}<strong>${h(txt)}</strong>${more}</div>`;
}
function sumOf(arr,key){return arr.reduce((v,r)=>v+(r[key]||0),0)}
function summary(rows){
 const n=rows.length,w=rows.filter(r=>r.result==='win').length;
 const k=sumOf(rows,'k'),d=sumOf(rows,'d'),a=sumOf(rows,'a');
 const rated=rows.filter(r=>hasNumber(r.score));
 return {n,w,l:n-w,k,d,a,wr:n?w/n:null,kd:ratio(k,d),kda:ratio(k+a,d),rated:rated.length,score:rated.length?sumOf(rated,'score')/rated.length:null};
}
function filtered(rows){
 const f=state.filters,now=new Date();now.setDate(now.getDate()-Math.max(0,Number(f.days)-1));
 const start=f.days==='custom'?f.from:f.days?today(now):'',end=f.days==='custom'?f.to:f.days?today():'';
 return rows.filter(r=>{
    if(['champ','role','mode','patch'].some(k=>f[k]&&r[k]!==f[k]))return false;
    const date=r.played?.slice(0,10);
    if((start&&(!date||date<start))||(end&&(!date||date>end)))return false;
    if(f.item&&!r.items?.some(x=>canonical(x)===f.item))return false;
    if(f.rune&&!r.runes?.includes(f.rune)&&r.secondary!==f.rune&&runePlan(r).main!==f.rune)return false;
    return true;
 });
}
function newest(a,b){return (b.played||'').localeCompare(a.played||'')||(b.created||0)-(a.created||0)}
function included(){return filtered(personalRows(activeRows())).filter(r=>r.included&&['win','loss'].includes(r.result)).sort(newest)}
function paginate(n,page,size,op){
 const last=Math.max(1,Math.ceil(n/size));
 return `<div class="pager"><span>共 ${n} 条</span><div class="actions">${ib(op,'ChevronLeft','上一页',`data-v="${page-1}" ${page<=1?'disabled':''}`)}<b>${page} / ${last}</b>${ib(op,'ChevronRight','下一页',`data-v="${page+1}" ${page>=last?'disabled':''}`)}</div></div>`;
}
function makeExamples(){
 const out=[];
 let seed=65;const rand=n=>{seed=(seed*1664525+1013904223)>>>0;return Math.floor(n*seed/4294967296)};
 const setup=[['37','8214','8300',['8226','8210','8237','8304','8347']],['37','8465','8200',['8463','8473','8453','8226','8210']],['117','8214','8400',['8226','8210','8237','8473','8453']],['267','8214','8100',['8226','8210','8237','8139','8106']],['37','8229','8300',['8226','8210','8237','8304','8347']]];
 for(let i=0;i<36;i++){
  const [champ,core,secondary,minor]=setup[[0,1,2,0,3,1,4,0,2,3,1,0][i%12]];
  const date=new Date();date.setDate(date.getDate()-Math.floor(i/2));date.setHours(i%2?19:21,rand(55));
  const result=i===0||i!==1&&rand(10)<(core==='8214'?6:5)?'win':'loss';
  const items=[i%3?'3870':'3877',i%4===1?'6617':'6620',i%3?'3158':'3009',rand(2)?'6616':'3504',i%4?'3107':'3222',i%5?'6621':'3040'].slice(0,i===0?6:4+rand(3));
  const k=rand(5)+1,d=rand(6)+(result==='win'?1:4),a=rand(12)+(result==='win'?13:6);
  out.push({uid:'demo-'+i,source:'demo',included:true,champ,mode:i%7?'单双排位':'灵活排位',role:'辅助',runes:[core,...minor],secondary,items,score:+(3.2+rand(295)/100+(result==='win'?2.7:0)).toFixed(2),scoreType:'demo',k,d,a,result,damage:11000+rand(20000),cs:22+rand(24),gold:9200+rand(4000),kp:48+rand(34),duration:1500+rand(990),patch:CAT.version.split('.').slice(0,2).join('.'),played:today(date)+'T'+date.toTimeString().slice(0,5),note:''});
 }
 return demoBuilds(out);
}
