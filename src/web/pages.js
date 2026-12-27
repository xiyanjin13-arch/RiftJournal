'use strict';
const pages={overview:['常用方案','LayoutDashboard'],library:['对局库','LibraryBig'],compare:['方案对比','ChartNoAxesColumn'],shards:['符文碎片','Diamond'],order:['出装顺序','ListChecks'],data:['数据管理','Database']};
function nav(){
 const all=activeRows(),n=all.filter(r=>r.included).length;
 const link=key=>`<button data-act="go" data-v="${key}" title="${pages[key][0]}" aria-label="${pages[key][0]}" class="nav ${state.route===key?'active':''}">${icon(pages[key][1],19)}<span>${pages[key][0]}</span>${key==='library'?`<span class="count">${all.length}</span>`:''}</button>`;
 $('#side').innerHTML=`<div class="logo"><img src="mark.svg" alt=""><div>峡谷手记<small>RIFT JOURNAL</small></div></div>
 <div class="nav-caption">个人复盘</div><nav>${['overview','library','compare','shards','order'].map(link).join('')}</nav>
 <div class="side-fill"></div>
 <div class="side-note ${state.demo?'testing':''}"><div>${icon(state.demo?'FlaskConical':'HardDrive',17)} ${state.demo?'示例战绩':'本机战绩库'}</div><span>${n} 场已勾选 · ${all.length-n} 场未选</span>${bar(all.length?n/all.length:0)}</div>
 ${link('data')}<div class="nav-foot"><i></i>离线识别 <span>v1.3</span></div>`;
}
function header(){
 const context=state.route==='shards'?'按行比较小符文，或查看三枚碎片的组合':state.route==='order'?'比较任意两件成装的先后，或分析三速鞋时机':state.route==='data'?'管理本机文件与统计口径':state.route==='compare'?'按符文和出装拆分自己的对局':state.route==='library'?'勾选要统计的对局，点击符文或出装进度补填':'按已勾选的个人场次排序，点击方案可加入对比';
 return `<header class="top"><div><h1>${pages[state.route][0]}</h1><p>${context}</p></div>
 <div class="actions">${state.demo?btn('toggleDemo','返回我的战绩','ArrowLeft','primary'):
  state.route==='data'?btn('toggleDemo','体验示例','FlaskConical','quiet'):
  !state.all.length&&state.route==='overview'?btn('manual','手动录入','Pencil','quiet'):
  (state.route==='library'?btn('exportVisible','导出 CSV','Download','quiet'):'')+btn('import','导入战绩','Plus','primary')}</div></header>
 ${state.demo?`<div class="notice demo">${icon('FlaskConical')} <span>示例模式 · 这里的 ${state.examples.length} 场为虚构数据，与个人战绩库隔离。</span>${btn('toggleDemo','退出示例','','ghost small')}</div>`:''}`;
}
function filterBar(){
 const all=activeRows(),f=state.filters;
 const field=(k,label,db=null,opts=null)=>{
   const choices=unique(opts||all.map(r=>r[k]).filter(Boolean)).map(key=>[key,db?nameOf(db,key):key]);
   choices.sort((a,b)=>a[1].localeCompare(b[1],'zh-CN'));
   return select([['',label],...choices],f[k],`data-filter="${k}" aria-label="${label}"`);
 };
 const extra=f.item||f.rune||f.patch||state.route==='library'&&state.libraryQueue;
 return `<div class="filters"><div class="filter-main">
 ${heroSelect()}${laneControl()}
 ${select([['','全部时间'],['7','最近 7 天'],['30','最近 30 天'],['90','最近 90 天'],['custom','自选日期']],f.days,'data-filter="days" aria-label="对局时间"')}
 ${btn('moreFilters',extra?'筛选中':'更多筛选','SlidersHorizontal','small '+(state.filtersOpen||extra?'tint':'quiet'))}
 ${Object.values(f).some(Boolean)||(state.route!=='library'&&state.focusLane)||state.route==='library'&&(state.missing||state.libraryQueue||state.libHero)?btn('resetFilters','重置','RotateCcw','small ghost'):''}
 <span class="filter-count">${state.route==='library'?`筛选到 <b>${libRows().length}</b> 场`:`${state.route==='order'?'筛选到':'统计'} <b>${included().length}</b> 场`}${defaultHint()}</span>
 </div>
 ${f.days==='custom'?`<div class="filter-main"><span>对局日期</span><input class="input" aria-label="开始日期" data-filter="from" type="date" value="${h(f.from)}"><span>至</span><input class="input" aria-label="结束日期" data-filter="to" type="date" value="${h(f.to)}"><span class="muted">未填日期的对局不参与时间筛选</span></div>`:''}
 ${state.filtersOpen?`<div class="filter-main">${state.route==='library'?select([['','全部模式'],...unique(all.map(queueOf))],state.libraryQueue||'','id="libraryQueue" aria-label="对局库模式"'):''}${field('patch','全部版本')}${field('rune','全部符文','runes',all.flatMap(r=>[...r.runes,runePlan(r).main,runePlan(r).sub].filter(Boolean)))}${field('item','全部装备','items',all.flatMap(r=>r.items.map(canonical)))}</div>`:''}</div>`;
}
function startPage(){
 return `<section class="hero" data-act="none">
 <div class="hero-art" aria-hidden="true"></div>
 <div class="hero-copy"><div class="hero-kicker"><span></span>个人战绩库</div>
 <h2>从第一场对局开始</h2><p>从 Akari 读取对局，或直接粘贴战绩截图。<br>选择自己的英雄和模式，比较不同符文和出装。</p>
 <div class="actions">${btn('local','读取 Akari','Monitor','primary large')+btn('pickImages','导入截图','ImagePlus','large')}</div>
 <div class="hero-hint">${icon('ClipboardPaste',15)} <kbd>Ctrl</kbd> + <kbd>V</kbd> 粘贴截图 <small>·</small> 也可拖入多张图片</div>
 </div></section>
 <div class="entry-links"><strong>常用方案会在你保存第一局后显示</strong><span>符文、装备和出装顺序只按你勾选的对局统计。</span>${btn('toggleDemo','用示例体验对比 '+icon('ArrowUpRight',15),'','ghost mint')}</div>
 <div class="privacy-note">${icon('ShieldCheck',15)} 截图在本机识别，保存时只记录核对后的数据。${btn('import','更多导入方式 '+icon('ChevronRight',14),'','ghost small')}</div>`;
}
function statsHome(){
 const rows=included();
 if(!activeRows().length)return startPage();
 if(!rows.length)return filterBar()+noRows('当前范围没有已勾选的胜负局，可切换英雄、模式或位置',`<div class="actions">${btn('resetFilters','清空筛选','RotateCcw')+btn('go','到对局库勾选','ListChecks','primary','data-v="library"')}</div>`);
 return filterBar()+homeChoices(rows);
}
function libRows(skipMissing=false){
 const q=state.query.trim().toLowerCase();
 const s=state.status;
 const list=filtered(activeRows()).filter(r=>{
  if(state.libHero&&r.champ!==state.libHero)return false;
   if(state.libraryQueue&&queueOf(r)!==state.libraryQueue)return false;
  if((s==='in'&&!r.included)||(s==='out'&&r.included))return false;
  if(!skipMissing&&state.missing&&!completeness(r)[state.missing])return false;
  if(!q)return true;
  const ch=CAT.champions[r.champ]||{};
  const parts=[ch.name,ch.title,ch.key,ch.alias,r.mode,r.role,orderLabel(r),MAGIC[magicOf(r)],PRESSURE[r.pressure||''],...(r.shards||[]).flatMap(x=>RULES.shards[x]||[]),...(r.build||[]).map(e=>nameOf('items',e.id)),r.items.some(x=>RULES.swift.includes(canonical(x)))?'三速鞋 轻灵之靴':'',r.note,r.game,r.patch,r.played,...r.runes.map(x=>nameOf('runes',x)),...r.items.map(x=>nameOf('items',x)),nameOf('runes',r.secondary),sources[r.source]];
  return parts.join(' ').toLowerCase().includes(q);
 });
 const field=state.tableSort;
 return list.sort((a,b)=>{
  const dir=state.tableAsc?-1:1;
  if(field==='date')return dir*newest(a,b);
  if(field==='score'&&(a.score==null||b.score==null))return (a.score==null)-(b.score==null);
  const val=r=>field==='score'?r.score:(r.k+r.a)/Math.max(1,r.d);
  return dir*(val(b)-val(a))||newest(a,b);
 });
}
function matchesTable(rows,edit=true){
 const isAll=rows.length>0&&rows.every(r=>state.marked.has(r.uid));
 const sort=(label,k)=>edit?`<button class="sort ${state.tableSort===k?'chosen':''}" data-act="sortLibrary" data-v="${k}">${label} ${icon(state.tableSort===k?state.tableAsc?'ArrowUp':'ArrowDown':'ArrowUpDown',13)}</button>`:label;
 return `<div class="table-wrap"><table class="matches-grid ${edit?'editable':''}"><thead><tr>${edit?`<th class="checks"><input type="checkbox" id="markPage" title="勾选本页" aria-label="勾选本页" ${isAll?'checked':''}></th>`:''}
 <th>英雄 / ${sort('日期','date')}</th><th>胜负</th><th>${sort('KDA','kda')}</th><th>${sort('Akari','score')}</th><th>符文树 / 碎片</th><th>终局装备</th>${edit?'<th>勾选</th>':''}<th></th></tr></thead>
 <tbody>${rows.map(r=>`<tr data-act="detail" data-id="${h(r.uid)}" class="${!r.included?'not-counted':''} ${edit&&state.marked.has(r.uid)?'marked':''}">
 ${edit?`<td class="checks"><input type="checkbox" aria-label="选择${h(nameOf('champions',r.champ))}的对局" data-mark="${h(r.uid)}" ${state.marked.has(r.uid)?'checked':''}></td>`:''}
 <td><div class="champ-line">${pic('champions',r.champ,39)}<div><strong>${h(nameOf('champions',r.champ))}</strong><span class="meta" title="${h(timeOf(r))}">${h(shortDate(r))}</span></div></div></td>
 <td><div>${resultMark(r)}<span class="meta">${h(r.mode||'未分组')} · ${h(r.role||(hasLanes(queueOf(r))&&roleDefault(r.champ)?roleDefault(r.champ)+'*':'位置未知'))}</span></div></td>
 <td>${triplet(r)}<span class="meta">${showRatio(ratio(r.k+r.a,r.d))} KDA</span></td>
 <td><b class="${hasNumber(r.score)?'gold':'muted'}" title="${h(scoreSources[r.scoreType]||'无评分')}">${dec(r.score)}</b></td>
 <td>${completenessCells(r,edit)}</td><td>${itemStrip(r.items,25)}<button class="meta order-progress" data-act="${edit&&!state.demo?'editOrder':'detail'}" data-id="${h(r.uid)}">${orderLabel(r)}</button></td>
 ${edit?`<td><button type="button" role="switch" class="toggle ${r.included?'on':''}" aria-checked="${r.included}" aria-label="${r.included?'取消勾选':'勾选对局'}" data-act="toggle" data-id="${h(r.uid)}" ${r.result==='remake'?'disabled title="重开局不计入"':''}><span></span></button></td>`:''}
 <td>${ib('detail','ChevronRight','查看对局',dataAttr('id',r.uid))}</td></tr>`).join('')}</tbody></table></div>`;
}
function libraryPage(){
 const list=libRows(),size=12;
 const p=state.page=Math.min(state.page,Math.max(1,Math.ceil(list.length/size)));
 const marked=state.marked.size;
 return filterBar()+`<section class="card matches library">
 <div class="card-title"><div class="search">${icon('Search',16)}<input placeholder="搜索英雄、装备、备注或对局号" aria-label="搜索对局" id="searchLibrary" value="${h(state.query)}"></div>
 ${seg([['all','全部'],['in','已勾选'],['out','未勾选']],state.status,'status')}</div>
 ${missingTools()}
 ${marked?`<div class="batch">已选 ${marked} 场 ${btn('selectAcross','选择筛选结果','','small ghost')}<div class="side-fill"></div>${btn('markOut','取消勾选','CircleMinus','small')+btn('markIn','勾选对局','CircleCheck','small primary')+ib('deselect','X','取消选择')}</div>`:''}
 ${list.length?matchesTable(list.slice((p-1)*size,p*size))+paginate(list.length,p,size,'page'):noRows(activeRows().length?'没有找到相关对局':'对局库还是空的',activeRows().length?btn('resetFilters','清空筛选','RotateCcw'):btn('import','导入战绩','Plus','primary'))}</section>
 <div class="privacy-note">${icon('Info',15)} * 为未填位置时采用的英雄默认位置。统计页只使用筛选范围内勾选的胜负局。 </div>`;
}
function comparePage(){
 const shards=state.route==='shards',mode=analysisGroup();
 const all=included(),groups=groupRows(all,mode),q=state.compareSearch.trim().toLowerCase();
 let filtered=groups.filter(g=>g.n>=state.minGames&&searchFeature(g.key).includes(q));
 const key=state.sort;
 filtered.sort((a,b)=>a[key]==null||b[key]==null?(a[key]==null)-(b[key]==null):((state.asc?1:-1)*(a[key]-b[key])||b.n-a.n));
 const n=filtered.length,size=12,p=state.comparePage=Math.max(1,Math.min(state.comparePage,Math.ceil(n/size)));
 const sort=(label,k)=>`<button class="sort ${key===k?'chosen':''}" data-act="sortCompare" data-v="${k}">${label} ${icon(key===k?state.asc?'ArrowUp':'ArrowDown':'ArrowUpDown',13)}</button>`;
 const counted=all.filter(r=>groupKeys(r,mode).length).length;
 return filterBar()+`<section class="compare-tools"><div class="actions">
 ${shards?seg(SHARD_GROUPS,mode,'shardGroup'):select(GROUPS,state.group,'id="groupBy" aria-label="比较维度"','select-strong')}
 ${select([['1','全部场次'],['3','至少 3 场'],['5','至少 5 场'],['10','至少 10 场'],['20','至少 20 场']],state.minGames,'id="minGames" aria-label="最少场次"')}
 </div><div class="search">${icon('Search',16)}<input id="searchCompare" aria-label="搜索方案" placeholder="${shards?'搜索碎片，如 8CD、移速':'搜索符文或装备'}" value="${h(state.compareSearch)}"></div></section>
 ${shards?shardOverview(all,mode):''}${comparePanel(groups)}
 <section class="card compare-card"><div class="card-title"><div class="actions"><h3>${groupName()}${shards&&mode!=='shardAll'?'碎片':''}表现</h3><span class="tag">${n} 组</span></div><span class="muted">${state.pairs.length===2?'可取消勾选后更换方案':'勾选任意两组进行对比'}</span></div>
 ${n?`<div class="table-wrap"><table class="group-grid"><thead><tr><th class="checks"></th><th>方案</th><th>${sort('场次','n')}</th><th>${sort('胜率','wr')}</th><th>${sort('K / D','kd')}</th><th>${sort('KDA','kda')}</th><th>${sort('Akari 均分','score')}</th><th></th></tr></thead><tbody>${filtered.slice((p-1)*size,p*size).map(g=>`<tr class="${state.pairs.includes(g.key)?'marked':''}" data-act="pair" data-key="${h(g.key)}">
 <td class="checks"><input type="checkbox" data-pair="${h(g.key)}" aria-label="对比 ${h(groupLabel(g.key))}" ${state.pairs.includes(g.key)?'checked':''}></td><td>${feature(g.key,30)}</td><td><strong>${g.n}</strong> <small class="muted">${g.w}胜 ${g.l}负</small></td><td>${winBar(g)}</td>
 <td>${showRatio(g.kd)}</td><td>${showRatio(g.kda)}</td><td><b class="gold">${dec(g.score)}</b> <small class="muted">${g.rated}场</small></td><td>${ib('groupDetails','ListChecks','查看组内对局',dataAttr('key',g.key))}</td></tr>`).join('')}</tbody></table></div>${paginate(n,p,size,'comparePage')}`:noRows('没有符合条件的'+groupName(),activeRows().length?btn('resetCompare','清空筛选','RotateCcw'):btn('import','导入战绩','Plus','primary'))}
 </section><div class="privacy-note">${icon('Info',15)} ${counted} / ${all.length} 场包含此维度。${scopeNote(mode)} 场次少时请谨慎比较。</div>`;
}


function dataPage(){
 const n=state.all.length;
 const field=(title,description,controls,glyph)=>`<div class="data-line"><span class="ll-icon">${icon(glyph,21)}</span><div><strong>${title}</strong><p>${description}</p></div><div class="actions">${controls}</div></div>`;
 const rt=state.demo?'disabled':'';
 return `<section class="card data-card"><h3>我的战绩库</h3>
 ${field('本机存储 · '+n+' 场','数据目录为 %LOCALAPPDATA%\\RiftJournal\\data。原截图只在核对时使用。',btn('backup','备份 JSON','DatabaseBackup','',rt||(!n?'disabled':'')),'HardDrive')}
 ${field('从备份恢复','合并已保存的记录，按记录编号和数据来源去重。保留现有修改。',btn('restore','选择备份','FileUp','',rt),'History')}
 ${field('表格导出','保存全部场次和计入状态。只导出筛选结果时，请到对局库操作。',btn('csv','导出 CSV','FileSpreadsheet','',rt||(!n?'disabled':'')),'Table2')}
 ${field('阵容位置行序','按战绩卡两侧的五行头像判断本人位置。仅影响后续截图识别，已保存的位置保持不变。',select([['mid','上、中、野、下、辅'],['jg','上、野、中、下、辅']],intakeMode(),'id="roleSequence" aria-label="阵容位置行序"'),'MapPinned')}
 ${field('示例模式','内置多位英雄的虚构对局，体验筛选和两组对比。',btn('toggleDemo',state.demo?'返回我的战绩':'体验示例','FlaskConical'),'FlaskConical')}
 </section>
 <section class="card data-card faq"><h3>识别与统计口径</h3>
 <details open><summary>怎样截取一局完整的 Akari 战绩？</summary><p>优先截取个人战绩卡的完整宽度，保留英雄头像、胜负、击杀 / 死亡 / 助攻、符文和终局装备。多局列表可一次导入。可用“补充截图”加上同一局的详尽表格、符文或构建页。构建页也可单独截图，保留本人头像与下方带时间的购买区，选中已有对局后确认顺序。完整战绩卡请保留右侧五行阵容，识别碎片时也要保留上方战绩卡。多人表请只选择本人。多列评分请核对英雄所在列。</p></details>
 <details><summary>直接读取需要什么？</summary><p>Akari 的本机索引只包含部分对局编号。点击读取客户端后，软件才通过本机 League Client API 查询当前登录账号的战绩。选择对局后才会请求缺少的详情。不同区服、客户端版本和过期战绩可能无法获取。这时可以识别 Akari 窗口、粘贴截图，或导入 LCU、SGP、Match-V5 对局 JSON。</p></details>
 <details><summary>为什么有些评分是空的？</summary><p>可读取明确标为 Akari Score、评分或 Rating 的数字，完整队伍数据可按 League Akari 1.5 单局公式复算。KDA 和个人历史综合分不会代填单局评分。均分只统计有评分的场次。修改复算依据后，需重新核实评分。</p></details>
 <details><summary>K/D、KDA 和胜率怎么计算？</summary><p>K/D 为总击杀除以总死亡，KDA 为总击杀和总助攻之和除以总死亡。分母为零且分子大于零时显示“完美”，两者均为零时显示横线。胜率只统计所选英雄和位置下勾选的胜负局，重开局除外。日期筛选排除日期未知的记录。</p></details>
 <details><summary>如何设置英雄池和比较装备顺序？</summary><p>点击「英雄池」可以搜索所有英雄。书签可固定最多四个常用头像，按固定顺序显示。为当前或已固定英雄设置默认位置后，空位置记录用 * 标出。极地大乱斗等没有常规分路的模式不使用默认位置。偏好保存在本机，不随战绩备份转移。比较两件成装时，只使用已核对序列中同时包含两件装备的对局，按各自第一次出现的先后分组。</p></details>
 <details><summary>如何判断三速鞋与首件大装的先后？</summary><p>首件为第一件非鞋大装，排除工资装、任务升级、小件和消耗品。三速鞋按轻灵之靴首次购买判断，优先读取本人时间线。构建页截图识别出的候选需要核对。只有终局装备时请在「出装顺序」里手动标记。未确认、没出鞋和未成首件分开统计。神奇之鞋根据已知符文判断，资料不足时可单独填写。对线感受由你标记。</p></details>
 <details><summary>符文树与符文碎片如何统计？</summary><p>主系四枚、副系两枚按所在行排序，六枚完整才进入整页对比。碎片单独分进攻、灵活和防御，有记录的行即可比较，三枚组合需要三行齐全。对局库可搜索 8CD 或移速，点击表内符文图标可直接编辑。旧记录缺失的数据留空。</p></details>
 <details><summary>如何理解符文和装备的差异？</summary><p>按基石、单个符文、副系、整页符文、单件、两件组合、终局全套或基石加单件比较。每局每组至多计一次。终局装备不代表购买先后，缺失的栏位不参与分组。尽量在同英雄、模式、位置和版本下比较，已有优势也会影响最终能买到的装备。</p></details>
 </section>
 <div class="about">峡谷手记 1.3 · Data Dragon ${h(CAT.version)} · 本机识别使用 PP-OCRv4。<br>本工具由玩家独立制作，与 Riot Games 及 League Akari 无隶属关系。英雄联盟相关素材归 Riot Games 所有。<br>RiftJournal isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.</div>`;
}
function render(reset=false){
 nav();
 const main=$('#main'),scroll=main.scrollTop;
 main.innerHTML=`<div class="inner">${header()}${({overview:statsHome,library:libraryPage,compare:comparePage,shards:comparePage,order:orderPage,data:dataPage}[state.route])()}</div>`;
 main.scrollTop=reset?0:scroll;
 const check=$('#markPage');
 if(check&&!check.checked&&$$('[data-mark]:checked').length)check.indeterminate=true;
 $('#tip').style.display='none';
}
