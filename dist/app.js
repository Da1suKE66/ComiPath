'use strict';
const tabs=[['list','Store','摊位'],['route','Navigation','行程'],['orders','ShoppingBag','购物'],['shikishi','Palette','色纸']];
const hallChoices=[...allHalls.map(h=>[h,h+'馆']),['待定','位置待定']];
const kinds=[['circle','社团'],['company','企业']];
const groupOptions=[['day','按日期'],['hall','按展馆'],['none','不分组']];
const moreFields=['paper','books','type','way','photo','notes','source'];
function setup(){
  if(GUIDE.demo){
    $('.brand small').textContent='演示';
    document.title='ComiPath · 演示版';
  }
  $('#help').innerHTML=icon('CircleHelp');
  rebuildPlaces();startActivities();syncLabel();render();
}
function setSharedDay(day){
  if(day!==filter.day){
    floor.id='';
    listY=0;
  }
  filter.day=routeDay=orderDay=businessDay=paperFilter.day=day;
}
function render(){
  $('#nav').innerHTML=tabs.map(([id,ic,title])=>btn('tab',id,icon(ic)+'<span>'+title+'</span>',page===id?'active':'',title,page===id?'aria-current="page"':'')).join('');
  document.body.dataset.page=page;
  if(page==='shikishi')renderShikishi();
  if(page==='list')renderList();
  if(page==='orders')renderOrders();
  if(page==='route')renderRoute();
}
let listY=0;
function go(tab,reset=false){
  if(page==='list'&&listMode==='table')listY=window.scrollY;
  if(reset)listY=0;
  mapObserver?.disconnect();
  const resume=tab==='route'&&routePlot?.activeId;
  $('#notice').classList.remove('show');
  page=tab;
  render();
  window.scrollTo(0,tab==='list'&&listMode==='table'?listY:0);
  if(resume&&$('#routeMap')&&resume===routePlot.activeId&&resume!==routePlot.stops[0]?.b.id)revealRouteStop();
}
function changeListMode(mode){
  if(mode===listMode){window.scrollTo(0,0);return}
  if(listMode==='table')listY=window.scrollY;
  if(mode==='discover'&&listMode!=='discover'&&filter.q.trim())setDiscoverQuery(filter.q,filter.kind);
  if(mode==='map'&&listMode==='table'&&!floor.id){
    const first=[...document.querySelectorAll('tr.booth')].find(r=>r.getBoundingClientRect().top>=105&&r.getBoundingClientRect().top<innerHeight-72);
    if(first&&window.scrollY>150&&hasPoint(byId[first.dataset.row]))floor.id=first.dataset.row;
  }
  listMode=mode;renderList();
  window.scrollTo(0,mode==='table'?listY:0);
  if(mode==='table'&&floor.id){
    const row=$('[data-row="'+floor.id+'"]');
    if(row&&(row.getBoundingClientRect().top<65||row.getBoundingClientRect().bottom>innerHeight-75))row.scrollIntoView({block:'center'});
  }
}
function titleRow(title,amt,tabs){
  return `<section class="titleRow"><h2>${title} ${amt===null?'':`<span class="count" id="count">${amt}</span>`}</h2>${tabs}</section>`;
}
function searchbox(id,value,placeholder){
  return `<div class="searchbox">${icon('Search')}<input type="search" id="${id}" aria-label="${placeholder}" value="${esc(value)}" placeholder="${placeholder}" autocomplete="off"></div>`;
}
function renderList(){
  mapObserver?.disconnect();
  const browse=listMode==='discover',map=listMode==='map',extra=moreFields.filter(k=>filter[k]).length;
  document.body.dataset.listMode=listMode;
  const header=`<div class="deskHead">
    <div class="deskTitle"><h2>${browse?'全场目录':'我的摊位'}${browse?'':' <span class="count" id="count"></span>'}</h2>
    ${browse?'':btn('newDesk','',icon('Plus')+'添加摊位','primary')}</div>
    ${dayTabs(filter.day)}</div>
    <div class="deskModes" aria-label="摊位视图">${[['table','List','清单'],['map','Map','地图'],['discover','Search','全场目录']].map(([id,ic,label])=>
       btn('listMode',id,icon(ic)+label,'','',`aria-pressed="${id===listMode}"`)).join('')}
    <div id="deskTotals"></div></div>`;
  if(browse){
    $('#screen').innerHTML=header+'<div id="discoverRoot"></div>';
    renderDiscover();return;
  }
  $('#screen').innerHTML=header+`<div class="tablebox">
    <div class="toolbar deskToolbar">
      ${searchbox('query',filter.q,'画师、社团、企业、摊号或商品')}
      ${select('摊位类型','data-filter="kind"',kinds,filter.kind,'全部类型','kindSelect')}
      ${select('展馆','data-filter="hall"',hallChoices,filter.hall,'全部展馆','hallselect')}
      ${btn('more','',icon('SlidersHorizontal')+'筛选'+(extra||filter.prio?' <b>'+(extra+Number(!!filter.prio))+'</b>':''),'outline filterBtn'+(extra||filter.prio?' ison':''))}
      ${markFilters(filter)}
      ${map?'':select('分组方式','id="grouping"',groupOptions,grouping,'','grouping','Layers')}
    </div>
    <div class="applied" id="applied" hidden></div><div id="rows"></div>
  </div>`;
  const input=$('#query');
  input.setAttribute('autocapitalize','none');input.spellcheck=false;
  if(matchMedia('(max-width:510px)').matches)input.placeholder=innerWidth<360?'名称、摊号、商品':'画师、企业、摊号或商品';
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)input.blur()};
  updateList();
}
function deskSummary(){
  const plannedDay=planned(filter.day),visited=plannedDay.filter(b=>rec(b.id).done).length;
  const todo=shoppingLines(filter.day).reduce((n,i)=>n+i.qty-boughtQty(i),0);
  $('#deskTotals').innerHTML=btn('tab','route',icon('Navigation')+`到访 <b>${visited} / ${plannedDay.length}</b>`,'link','查看行程')+
    btn('seeShopping',filter.day,icon('ShoppingBag')+`自购待买 <b>${todo}</b>`,'link','查看自购清单');
}
function tableRow(b,includeDay){
  const r=rec(b.id),name=esc(b.name),circle=esc(b.circle),a=b.artists[0],extra=r.goods?.length||0;
  const books=[['fresh','新'],['old','旧'],['set','SET']].filter(([k])=>known(r[k+'Item']?.price)).map(([k,l])=>l+' '+money(r[k+'Item'].price)).join(' · ');
  const paper=[r.way,known(r.paperItem?.price)?money(r.paperItem.price)+(r.way===randomPaper?'/抽':''):''].filter(Boolean).join(' · ');
  const news=shikishiFor(b);
  const marker=(status,sub,label,k,photos)=>btn('edit',b.id,
    `<span class="status ${status==='有'?'yes':status==='无'?'no':''}"><i></i><span class="mobileLabel">${label} </span>${status||'待确认'}${photos?icon('Images'):''}</span>${status==='有'&&sub?`<small>${esc(sub)}</small>`:''}`,'commodity'+(k==='paper'&&status==='有'&&r.way===randomPaper?' miniDraw':''),'编辑'+b.name+'的'+label,`data-focus="${k}"`);
  const company=b.kind==='company',cart=items(r),bill=totals(cart);
  const goodLabel=company&&cart.length?
    `<span>${bill.qty} 件</span><small>${shoppingCost(bill)}</small>`:
    extra?`<span>${extra} 项</span><small>${esc([...new Set(r.goods.map(i=>i.name||i.type))].join('、'))}</small>`:icon('Plus')+'添加';
  const char=Array.from(b.name)[0].toUpperCase(),tone=((Number(b.code.slice(1,3))||0)*3+char.charCodeAt(0))%7;
  return `<tr class="booth${b.id===floor.id?' wasSelected':''}" data-row="${b.id}">
    <td class="fav">${markButtons(b)}</td>
    <td class="addr">${locationTag(b,true,true)}${includeDay?`<small>Day ${b.day} · 12/${28+b.day}</small>`:!filter.day?`<span class="deskDay">D${b.day}</span>`:''}</td>
    <td class="who">${btn('edit',b.id,`<span class="avatar av${tone}">${esc(char)}</span><span class="label"><strong>${rowBadge(b)}${name}</strong><small>${circle&&circle!==name?circle:company?(esc(a.handle)||'企业摊位'):b.kind&&name===esc(a.handle)?'非关注摊位':esc(a.handle)}</small></span>`,'identity',b.name+' · '+(b.circle||a.handle))}</td>
    <td class="prior">${priority(b)}${planTags(b)}${r.done&&r.inPlan?'<small>已到访</small>':''}</td>
    <td class="paper">${company?btn('companyBuy',b.id,icon('Plus')+'自购','link','添加自购 · '+b.name):marker(news.length&&(!r.paper||r.paper==='待确认')?'未登记':r.paper,paper,'色纸','paper',r.photos?.some(z=>z.kind==='paper'))}${news.length?btn('paperFind',b.day+b.code,'专栏 · '+esc(shikishiLabel(news[0])),'newsLink','查看色纸公告 · '+b.name):''}</td>
    <td class="books">${company?btn('addOrder',b.id,icon('Plus')+'代购','link','添加代购 · '+b.name):marker(r.books,books,'刊物','books')}</td>
    <td class="goods">${btn('edit',b.id,goodLabel,'goodsBtn'+(extra||company&&cart.length?' filled':''),'编辑自购商品 · '+b.name,`data-focus="${extra?'goods':company&&cart.length?cart[0].key==='paper'?'paper':'books':'add'}"`)}</td>
    <td class="note">${btn('edit',b.id,(r.note?esc(r.note):'—')+(r.photos?.some(p=>p.kind==='general')?icon('Images'):''),'noteBtn',r.note||'添加备注',`data-focus="note" data-empty="${!r.note&&!r.photos?.some(p=>p.kind==='general')}"`)}</td>
    <td class="actions"><div>${planToggle(b)}${taskShortcut(b)}
      ${company&&companyDates(b).size<3?btn('companyMore',b.id,icon('CalendarDays'),'iconbtn','加日期 · '+b.name):''}
      ${!hasPoint(b)?btn('placeEdit',b.id,icon('MapPin'),'iconbtn','填写位置'):''}${btn('edit',b.id,icon('SquarePen'),'iconbtn','编辑 '+b.name)}</div></td>
  </tr>`;
}
function updateList(){
  const found=filtered();
  $('#count').textContent=found.length;
  deskSummary();
  const chips=Object.entries(filter).filter(([k,v])=>v&&!['day','hall','kind','liked','bookmarked','inPlan'].includes(k)).map(([k,v])=>[k,({day:'Day '+v,hall:v+'馆',prio:v,paper:'色纸 · '+v,books:'刊物 · '+v,type:v,way:v,photo:'有图片',notes:'有备注',liked:'喜欢',bookmarked:'收藏',inPlan:'计划内',source:v==='temp'?'非关注摊位':v==='followed'?'关注摊位':'本次新增',q:'搜索 · '+v})[k]]);
  const hasFilter=Object.keys(filter).some(k=>k!=='day'&&filter[k]);
  $('#applied').hidden=!hasFilter||(!chips.length&&Object.entries(filter).filter(([k,v])=>v&&k!=='day').length===1);
  if(hasFilter)$('#applied').innerHTML=(filter.q?btn('listMode','discover',icon('Search')+'查全场','link'):'')+chips.map(([k,v])=>btn('removeFilter',k,'<span>'+esc(v)+'</span>'+icon('X'),'chip','移除 '+v)).join('')+btn('clear','','清空筛选','link');
  if(listMode==='map'){renderMap(found);return}
  if(!found.length){
    $('#rows').innerHTML=zero('没有符合条件的摊位',filter.liked||filter.bookmarked?'红心标记喜欢的画师，星标收藏本期品书。可取消部分筛选再试。':'换个关键词，或取消一部分筛选条件。',btn('listMode','discover',icon('Search')+'查全场目录','primary')+btn('clear','','清空筛选','link'));return
  }
  const groups=grouping==='day'?days:grouping==='hall'?[...allHalls,'待定']:[null];
  const body=groups.map(key=>{
    const booths=key?found.filter(b=>b[grouping]===key):found;
    if(!booths.length)return '';
    const head=grouping==='day'?`<b class="dayflag d${key}">DAY ${key}</b> 12 月 ${28+key} 日 <span>${weekdays[key]}</span>`:`<b class="hall h${String(key)[0]}">${key==='待定'?'位置待定':key+'馆'}</b>`;
    return `<tbody>${key?`<tr class="grouprow"><th colspan="9" scope="rowgroup"><div>${head}<small>${booths.length} 个摊位</small></div></th></tr>`:''}
      ${booths.map(b=>tableRow(b,grouping!=='day')).join('')}</tbody>`;
  }).join('');
  $('#rows').innerHTML=`<table aria-label="摊位清单"><colgroup>${['fav','addr','who','prior','paper','books','goods','note','actions'].map(c=>`<col class="${c}">`).join('')}</colgroup>
    <thead><tr>${['喜欢 / 收藏','摊位号','画师 / 社团 / 企业','到访偏好','色纸 / 自购','刊物 / 代购','商品','备注','行程与任务'].map(t=>'<th scope="col">'+t+'</th>').join('')}</tr></thead>${body}</table>`;
}
function filtersDialog(){
  const field=(k,label,items)=>`<div class="field"><span>${label}</span>${select(label,`name="${k}"`,items,filter[k],'全部')}</div>`;
  showSmall(dialogHead('筛选摊位')+`<form id="filters">
    <div class="filtergrid">
      ${field('hall','展馆',hallChoices)}${field('prio','优先级',[...priorities,'未设置'])}
      ${field('paper','色纸',states)}${field('way','色纸获取方式',ways)}
      ${field('books','刊物',states)}${field('type','谷子种类',types)}
      ${field('source','摊位来源',[['followed','关注摊位'],['temp','非关注摊位'],['new','新增 · '+UPDATE.added.length]])}
      ${field('kind','摊位类型',kinds)}
      <label class="tick"><input type="checkbox" name="photo"  ${filter.photo?'checked':''}>有图片</label>
      <label class="tick"><input type="checkbox" name="notes" ${filter.notes?'checked':''}>有备注</label>
    </div>
    <div class="foot">${btn('resetMore','','重置','outline')}<button class="primary">应用筛选</button></div>
  </form>`);
  const form=$('#filters');
  form.onchange=e=>{
    if(e.target.name==='way'&&e.target.value)form.elements.paper.value='有';
    if(e.target.name==='paper'&&e.target.value!=='有')form.elements.way.value='';
  };
  form.onsubmit=e=>{
    e.preventDefault();const data=new FormData(form);
    for(const k of [...moreFields,'prio','hall','kind'])filter[k]=k==='photo'||k==='notes'?data.has(k):data.get(k);
    $('#small').close();renderList();
  }
}

function newDesk(){
  showSmall(dialogHead('添加摊位')+`<div class="addChoices">
    ${[['discover','Search','查全场目录','搜索社团、企业或色纸公告'],['tempAdd','Store','添加非关注摊位','输入摊位号、画师名或 X 账号'],['companyAdd','Building2','添加企业摊位','按企业编号添加，可一次选多天']].map(([act,ic,name,hint])=>
      btn('addChoice',act,icon(ic)+'<span>'+name+'<small>'+hint+'</small></span>'+icon('ChevronRight'))).join('')}
  </div>`);
}
function showInfo(){
  showSmall(dialogHead('关于逛展手帐')+`<div class="info">
    <div class="eventCover"><div class="winter"></div><strong>Comic Market <em>109</em></strong><small>东京 Big Sight</small></div><p>2026 年 12 月 29 日至 31 日。日期在摊位、行程、购物、色纸之间同步，时间均为日本时间。</p>
    <h3>选摊位</h3><p>红心表示喜欢，星标收藏本期品书。点「加入计划」安排到访，两个标记互不影响。清单和地图共用筛选；点摊位号定位、点名称编辑。切到全场目录可查询 ${Object.keys(C109_CIRCLES).length.toLocaleString('en-US')} 条社团记录和 ${Object.keys(CORPORATE.entries).length} 个企业摊位，也能手动添加并按天管理。</p>
    <h3>安排行程</h3><p>顺序、时间要求和重要程度可同时设置；首摊固定在第 1 站。代购默认有自动标记。没有偏好的计划可在待安排中加入路线。虚线连接同日同馆的相邻站，表示站序。到访与每项任务可以分别勾选。</p>
    <h3>购物与签名</h3><p>社团和企业的自购数量大于 0 即计入购物，取消计划仍保留商品。空白价格为待询价，免费填 0。代购单按摊位或委托编号管理，另算预算。私签和代签可在签名任务中查看。签名时间仅供行程参考，需另设提醒。</p>
    <h3>色纸与活动</h3><p>X 喜欢和书签属于公告来源，独立于手帐标记。保存资料从 0 件开始。赌迷你色纸按每抽价格与抽数计入。可从时钟导出 .ics，锁屏或关闭网页时需要导入日历并开启通知。</p>
    <h3>本地存档</h3><p>进度和个人图片保存在当前 JSON。更换设备或清除浏览器数据前，请下载副本。旧版星标会转为喜欢并保留计划。</p>
    <h3>数据来源</h3><p>${GUIDE.demo?'演示版使用虚构摊位、活动和示意图，不能用于现场导航。':'当前底册包含 '+baseRows.length+' 个社团摊位，变动请以社团最新公告为准。'}</p>
    <p>地图按桌号定位。a、b 共用一张桌子，左右顺序请在现场核对。</p>
    <div class="sources">${sourceLink('https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf','C109 官方配置图')}${sourceLink('https://comicmarket-labo.com/zh-hant/c109/','Comic Market Labo')}</div>
  </div>`);
}
function refreshData(){
  updateBell();
  if(page==='orders')renderOrders();
  if(page==='route')renderRoute();
  if(page==='list'){
    if(+$('.deskHead .daytabs .current').dataset.id!==filter.day)renderList();
    else if(listMode==='discover')renderDiscover();
    else updateList();
  }
  if(page==='shikishi')renderShikishi();
  if($('#taskSheet').open)renderTasks();
}
document.addEventListener('input',e=>{
  if(e.target.id==='query'){filter.q=e.target.value;updateList()}
  if(e.target.id==='paperQuery'){paperFilter.q=e.target.value;updateShikishi()}

});
document.addEventListener('change',e=>{
  const el=e.target,d=el.dataset;
  if(d.shikishi){paperFilter[d.shikishi]=el.value;updateShikishi()}
  if(d.filter){filter[d.filter]=el.value;renderList()}
  if(el.id==='grouping'){grouping=el.value;updateList()}
  if(d.visit&&byId[d.visit]){rec(d.visit).done=el.checked;persist();refreshData()}
  if(d.bought||d.boughtQty)changePurchased(el);
});
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');
  if(!el)return;
  const {act,id,focus,hall}=el.dataset;
  switch(act){
    case 'tab':
      if(page===id){window.scrollTo(0,0);break}
      go(id);break;
    case 'day':setSharedDay(+id);renderList();break;
    case 'listMode':changeListMode(id);break;
    case 'newDesk':newDesk();break;
    case 'addChoice':
      $('#small').close();
      if(id==='discover')changeListMode('discover');else tripAction(id,'',el);
      break;
    case 'pickPlan':pickPlan(id);break;
    case 'joinPlan':togglePlan(id);break;
    case 'tasks':showTasks(id);break;
    case 'closeTasks':$('#taskSheet').close();break;
    case 'routeDay':setSharedDay(+id);renderRoute(true);break;
    case 'routeFocus':case 'routePin':focusRouteStop(id);break;
    case 'routeUp':case 'routeDown':case 'routeReset':routeAction(act,id);break;
    case 'dayList':setSharedDay(+id);filter={...emptyFilter(),day:+id,hall:hall||''};listMode='table';go('list',true);break;
    case 'markFilter':filter[id]=!filter[id];renderList();break;
    case 'mark':{
      const key=el.dataset.mark,on=!rec(id)[key];
      const report=savePlan(id,{...rec(id),[key]:on});
      refreshData();
      notify(report||(key==='liked'?(on?'已标记喜欢':'已取消喜欢'):(on?'已收藏本期品书':'已取消收藏本期品书')));break;
    }
    case 'clear':filter={...emptyFilter(),day:filter.day};renderList();break;
    case 'removeFilter':filter[id]=emptyFilter()[id];if(id==='paper')filter.way='';renderList();break;
    case 'more':filtersDialog();break;
    case 'resetMore':for(const f of $('#filters').elements){if(f.tagName==='SELECT')f.value='';else if(f.type==='checkbox')f.checked=false}break;
    case 'info':showInfo();break;
    case 'json':openJSON();break;
    case 'closeSmall':$('#small').close();break;
    case 'edit':openEdit(id,focus);break;
    case 'locate':if(page==='route'&&$('#routeMap')&&!el.closest('dialog'))focusRouteStop(id);else openLocation(id,el);break;
    default:if(act.startsWith('paper'))shikishiAction(act,id,el);else if(act.startsWith('map'))mapAction(act,id);else tripAction(act,id,el);
  }
});
for(const dlg of document.querySelectorAll('dialog')){
  dlg.addEventListener('click',e=>{if(e.target!==dlg)return;
    if(dlg.dataset.writing)return;
    const r=dlg.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){
      if(dlg.id==='editor')requestClose();else dlg.close();
    }});
}
window.addEventListener('storage',e=>{
  if(!e.newValue)return;
  if(e.key===storageKey&&!jsonSync.busy&&!jsonSync.dirty){
    plan=upgradeRecords(JSON.parse(e.newValue));rebuildPlaces();refreshData();
  }
  if(e.key===jsonStateKey&&!jsonSync.busy&&!jsonSync.dirty){
    const remote=JSON.parse(e.newValue);
    if(remote.dirty)return;
    if(remote.id===jsonSync.target?.id)jsonSync.stamp=remote.stamp;
    else{
      jsonSync.target=jsonSync.handle=null;
      startJSON().then(refreshData);
    }
  }
});
window.addEventListener('beforeunload',e=>{
  if(jsonSync.busy){e.preventDefault();e.returnValue=''}
});
startJSON().then(setup);
