'use strict';
// X announcements live in the offline catalogue. Only the user's own choices go into plan.
const emptyPaperFilter=()=>({day:0,scope:'active',type:'',origin:'',q:''});
let paperFilter=emptyPaperFilter();
const paperGroups=[['active','已确认'],['pending','待确认'],['closed','已截止 / 暂停'],['mine','我的记录']];
const paperOrigins={both:'X 喜欢 · 书签',like:'X 喜欢',bookmark:'X 书签'};
const paperTypes={'抽选与随机':['抽选',randomPaper],'直售与先着':['直售','先着']};
const paperIndex=new Map();
for(const row of shikishiNews){
  for(const key of row.desks){
    if(!paperIndex.has(key))paperIndex.set(key,[]);
    paperIndex.get(key).push(row);
  }
}
function shikishiFor(b){
  return b.kind==='company'?[]:paperIndex.get(b.day+b.code)||[];
}
function japanDate(){
  return new Date(Date.now()+9*3600000).toISOString().slice(0,10);
}
function shikishiStatus(n,today=japanDate()){
  return n.until&&n.until<today?'closed':n.status||'active';
}
function shikishiLabel(n){
  const state=shikishiStatus(n);
  return state==='active'?[n.type,...(n.also||[])].join(' / '):state==='pending'?'待确认':n.when==='已暂停'?'已暂停':'已截止';
}
function paperMethod(n,type){
  if(!type)return n.type;
  const options=paperTypes[type]||[type];
  return [n.type,...(n.also||[])].find(way=>options.includes(way));
}
function shikishiPrice(n){
  return n.price||(known(n.yen)?money(n.yen)+(n.type===randomPaper?' / 抽':''):'');
}
function shikishiLinks(n){
  if(!n.post)return '';
  const link=id=>'https://x.com/'+n.handle+'/status/'+id;
  return '<div class="sources">'+sourceLink(link(n.post),'X 原帖')+(n.extra?sourceLink(link(n.extra),'补充帖'):'')+
    (n.fan?sourceLink(n.fan,'FANBOX'):'')+(n.reserve?sourceLink(n.reserve,'预约页'):'')+
    (n.originHandle?sourceLink('https://x.com/'+n.originHandle,'互动副号 @'+n.originHandle):'')+'</div>';
}
// Keep gallery images outside the editable photo store. Use a short URL per image
// so changing a filter never rebuilds several megabytes of HTML from base64.
function paperPhotoUrl(key){
  const data=paperEmbedded[key];
  if(!data)return 'shikishi/'+key+'.jpg';
  if(!data.startsWith('data:'))return data;
  const binary=atob(data.slice(data.indexOf(',')+1));
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
  return paperEmbedded[key]=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
}
function paperGallery(n){
  const pictures=shikishiPhotos[n.handle];
  if(!pictures?.length)return '';
  const cells=pictures.slice(0,2).map(([key,label],i)=>{
    const more=i===1&&pictures.length>2?'<b>'+icon('Images')+'共 '+pictures.length+' 张</b>':'';
    const name=n.name+' · '+label;
    const body='<img loading="lazy" decoding="async" src="'+paperPhotoUrl(key)+'" alt="'+esc(name)+'">'+more+
      '<span>'+esc(label)+icon('Maximize2')+'</span>';
    return btn('paperPhoto',n.handle,body,'paperThumb','放大查看 '+name,'data-photo="'+i+'"');
  });
  return '<div class="paperGallery">'+cells.join('')+'</div>';
}
function paperPhotoLink(n,key){
  const post=key.split('-')[0];
  return post.startsWith('fan')?n.fan:'https://x.com/'+n.handle+'/status/'+post;
}
function openPaperPhoto(handle,start){
  const n=shikishiNews.find(row=>row.handle===handle),pictures=shikishiPhotos[handle];
  if(!n||!pictures?.[start])return;
  const box=$('#paperViewer');
  const multi=pictures.length>1;
  box.innerHTML=`<div class="paperViewerHead">
      <strong id="paperViewerTitle">${esc(n.name)}</strong>
      <button type="button" class="iconbtn" data-zoom></button>
      <button type="button" class="iconbtn" data-exit aria-label="关闭大图" autofocus>${icon('X')}</button>
    </div>
    <div class="paperStage" tabindex="0"><img alt=""></div>
    <div class="paperViewerFoot">
      ${multi?'<button type="button" class="iconbtn" data-prev aria-label="上一张">'+icon('ChevronLeft')+'</button>':''}
      <div aria-live="polite"></div>
      ${multi?'<button type="button" class="iconbtn" data-next aria-label="下一张">'+icon('ChevronRight')+'</button>':''}
    </div>`;
  const stage=$('.paperStage',box),image=$('img',stage),zoom=$('[data-zoom]',box);
  let index=start,touch;
  function scale(on,point){
    const bounds=image.getBoundingClientRect();
    const x=point?(point.clientX-bounds.left)/bounds.width:.5;
    const y=point?(point.clientY-bounds.top)/bounds.height:.5;
    stage.classList.toggle('zoomed',on);
    zoom.title=on?'适应窗口':'放大图片';
    zoom.setAttribute('aria-label',zoom.title);
    zoom.innerHTML=icon(on?'ZoomOut':'ZoomIn');
    image.style.width=on?Math.max(image.naturalWidth,bounds.width*2)+'px':'';
    stage.scrollLeft=on?x*image.offsetWidth-stage.clientWidth/2:0;
    stage.scrollTop=on?y*image.offsetHeight-stage.clientHeight/2:0;
  }
  function show(i){
    index=(i+pictures.length)%pictures.length;
    const [key,label]=pictures[index];
    scale(false);
    image.alt=n.name+' · '+label;
    image.src=paperPhotoUrl(key);
    $('.paperViewerFoot div',box).innerHTML='<strong>'+esc(label)+'</strong>'+
      (multi?'<span>'+(index+1)+' / '+pictures.length+'</span>':'')+
      sourceLink(paperPhotoLink(n,key),'图源');
  }
  image.onclick=e=>scale(!stage.classList.contains('zoomed'),e);
  zoom.onclick=()=>scale(!stage.classList.contains('zoomed'));
  $('[data-exit]',box).onclick=()=>box.close();
  if(multi){
    $('[data-prev]',box).onclick=()=>show(index-1);
    $('[data-next]',box).onclick=()=>show(index+1);
    box.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key)||stage.classList.contains('zoomed'))return;
      e.preventDefault();show(index+(e.key==='ArrowLeft'?-1:1));
    };
    stage.ontouchstart=e=>{touch=e.touches.length===1&&!stage.classList.contains('zoomed')?e.touches[0]:null};
    stage.ontouchend=e=>{
      if(!touch)return;
      const end=e.changedTouches[0],dx=end.clientX-touch.clientX,dy=end.clientY-touch.clientY;
      if(Math.abs(dx)>Math.max(45,Math.abs(dy)*1.5))show(index+(dx<0?1:-1));
      touch=null;
    };
  }
  box.onclose=()=>{box.onkeydown=null;box.replaceChildren()};
  show(start);box.showModal();
}
function shikishiBrief(n){
  return '<div class="paperBrief"><strong>'+[shikishiLabel(n),n.name,n.title,shikishiPrice(n),n.when].filter(Boolean).map(esc).join(' · ')+
    '</strong>'+paperGallery(n)+'<p>'+esc(n.note)+'</p>'+shikishiLinks(n)+'</div>';
}
function paperDesk(key){
  const day=Number(key[0]),code=key.slice(1),entry=circleAt(day,code),pos=parseDesk(code);
  if(!entry||!pos?.hall)return null;
  const existing=existingCircle(day,code);
  return {...entry,...pos,day,key,existing};
}
function paperPersonal(b){
  const r=rec(b.id);
  return r.paper==='有'||r.goods?.some(i=>i.type==='色纸');
}
function canRememberPaper(n,b){
  if(!n||!b||shikishiStatus(n)!=='active'||!n.desks.includes(b.key))return false;
  if(!b.existing)return true;
  const r=rec(b.existing.id);
  return !paperPersonal(b.existing)&&(!r.paper||r.paper==='待确认')&&!r.way&&!r.paperItem?.qty&&!r.paperItem?.bought&&!known(r.paperItem?.price);
}
function paperMatches(q,n,b){
  if(!q)return true;
  const addr=orderAddress(q);
  if(addr)return !addr.error&&(!addr.day||b.day===addr.day)&&addr.kind===(b.kind==='company'?'company':'temp')&&b.code.startsWith(addr.code);
  const word=q.normalize('NFKC').replaceAll('ミニ色紙','迷你色纸').replaceAll('色紙','色纸').replaceAll('直筆','直笔').replaceAll('抽選','抽选');
  return normalize(b.hall+b.code).includes(normalize(q))||searchNames(word,[n?.title,n?.type,...(n?.also||[]),n?.note,n?.when])||
    searchNames(q,[n?.name,n?.handle&&'@'+n.handle,n?.originHandle&&'@'+n.originHandle,b.name,b.circle,b.handle])||
    (!!b.id&&matches(b,q));
}
function paperResults(f,today=japanDate()){
  const {day,scope,type,origin,q}=f;
  if(scope==='mine'){
    return all.filter(b=>(!day||day===b.day)&&paperPersonal(b)&&(!type||rec(b.id).paper==='有'&&paperMethod({type:rec(b.id).way},type))&&
      (paperMatches(q,null,b)||shikishiFor(b).some(n=>paperMatches(q,n,b)))).sort(visitOrder);
  }
  const result=[];
  for(const n of shikishiNews){
    if(scope!==shikishiStatus(n,today)||type&&!paperMethod(n,type)||origin&&n.origin!=='both'&&origin!==n.origin)continue;
    const desks=n.desks.map(paperDesk).filter(b=>b&&(!day||day===b.day)&&paperMatches(q,n,b));
    if(desks.length)result.push({n,desks});
  }
  // Show advance registration first, followed by event day and hall.
  return result.sort((a,b)=>(a.n.until||'9999').localeCompare(b.n.until||'9999')||
    a.desks[0].day-b.desks[0].day||halls.indexOf(a.desks[0].hall)-halls.indexOf(b.desks[0].hall)||
    a.desks[0].code.localeCompare(b.desks[0].code,'ja'));
}
function renderShikishi(){
  const f=paperFilter;
  $('#screen').innerHTML=titleRow('色纸专栏',0,dayTabs(f.day,'paperDay'))+
    `<section class="paperBox">
      <div id="paperScopes" aria-label="色纸信息分类"></div>
      <div class="paperToolbar">
        ${searchbox('paperQuery',f.q,'画师、摊位、角色或 @账号')}
        ${select('色纸获取方式','data-shikishi="type"',[...Object.keys(paperTypes),...ways],f.type,'全部方式','','Palette')}
        ${f.scope==='mine'?'':select('X 互动来源','data-shikishi="origin"',[['like','X 喜欢'],['bookmark','X 书签']],f.origin,'喜欢或书签')}
        ${btn('paperClear','','重置','link')}
      </div>
    </section>
    <div class="paperInfo" id="paperInfo"></div>
    <div id="paperCards"></div>`;
  updateShikishi();
}
function updateShikishi(){
  const f=paperFilter,items=paperResults(f),mine=f.scope==='mine';
  $('#count').textContent=items.length;
  $('#paperScopes').innerHTML=paperGroups.map(([key,label])=>{
    const count=paperResults({...f,scope:key,type:'',origin:'',q:''}).length;
    return btn('paperScope',key,label+' <b>'+count+'</b>','', '',`aria-pressed="${key===f.scope}"`);
  }).join('');
  const explanation={active:'日本时间 · 保存资料时数量为 0，不自动加入行程。',pending:'仅预告、制作中或发放方式未核实。请留意画师后续公告。',closed:'申请已截止或暂停，仅供核对已有预约。'};
  $('#paperInfo').innerHTML=mine?'这里汇总你在色纸栏或其他谷子中登记的色纸。':
    '<span>X 喜欢与书签 · '+shikishiAsOf+' 核对</span><span>'+explanation[f.scope]+'</span>';
  $('#paperCards').innerHTML=items.length?'<div class="paperGrid">'+items.map(mine?myPaperCard:shikishiCard).join('')+'</div>':
    zero(mine?'没有符合条件的色纸记录':'没有匹配的画师',mine?'可在已确认的公告中保存资料，或在摊位编辑页填写色纸。':'试试其他日期、分类或获取方式。',btn('paperClear','','重置筛选','outline'),'Palette');
}
function paperDayLabel(b){
  return `<b class="dayflag d${b.day}">D${b.day} · 12/${28+b.day}</b>`;
}
function shikishiDeskRow(n,b){
  const saved=b.existing,canAdd=canRememberPaper(n,b);
  const label=b.hall+' '+b.code;
  const link=btn('paperMap',b.key,icon('MapPin')+esc(label),'paperMap','定位 '+n.name+' '+label);
  const handle=`data-handle="${esc(n.handle)}"`,artist='D'+b.day+' '+n.name;
  const action=canAdd?btn('paperSave',b.key,icon('Save')+'保存资料','paperSave','保存资料 · '+artist,handle):
    saved?btn('edit',saved.id,icon('SquarePen')+(paperPersonal(saved)?'我的记录':'编辑摊位'),'link','编辑色纸 · '+n.name,'data-focus="paper"'):sourceLink(b.catalog,'目录');
  const reminder=saved&&n.time&&shikishiStatus(n)==='active'?btn('paperAlarm',b.key,icon('Clock3')+esc(n.time),'link paperReminder','设提醒 · '+artist,handle):'';
  const visit=saved?planToggle(saved):btn('paperJoin',b.key,icon('Plus')+'加入计划','joinPlan','加入计划 · '+artist,handle);
  const task=saved?taskShortcut(saved):btn('paperNewTask',b.key,'添加并设任务','rowTask','添加摊位并设任务 · '+artist,handle);
  return `<div class="paperDesk">${paperDayLabel(b)}${link}${reminder}
    <div class="paperActions">${action}${visit}${task}</div></div>`;
}
function shikishiCard({n,desks}){
  const state=shikishiStatus(n),draw=n.type==='抽选'||n.type===randomPaper;
  const badge=shikishiLabel(n);
  const when=state==='closed'?'':n.when;
  return `<article class="paperCard ${state==='active'?(draw?'draw':'sale'):state}">
    <div class="paperTop"><span>${icon(draw?'Tickets':'Palette')}${esc(badge)}</span>
      ${when?'<b>'+icon('Clock3')+esc(when)+'</b>':''}<small>${paperOrigins[n.origin]}</small></div>
    <h3>${esc(n.name)}</h3><a class="paperAuthor" ${GUIDE.demo?'':'href="https://x.com/'+esc(n.handle)+'"'} target="_blank" rel="noopener noreferrer">@${esc(n.handle)}</a>
    ${paperGallery(n)}
    <div class="paperWhat"><strong>${esc(n.title)}</strong><b>${esc(shikishiPrice(n))}</b></div>
    <p>${esc(n.note)}</p>
    ${shikishiLinks(n)}
    <footer>${desks.map(b=>shikishiDeskRow(n,b)).join('')}</footer>
  </article>`;
}
function myPaperCard(b){
  const r=rec(b.id),rows=(r.goods||[]).filter(g=>g.type==='色纸');
  const line=(name,item={})=>`<div class="paperWhat"><strong>${esc(name)} × ${item.qty||0}${item.bought?' · 已购':boughtQty(item)?' · 已购 '+boughtQty(item):''}</strong><b>${money(item.price)}</b></div>`;
  return `<article class="paperCard sale"><div class="paperTop">${paperDayLabel(b)}${locationTag(b)}</div>
    <h3>${esc(b.name)}</h3>
    ${shikishiFor(b).map(paperGallery).join('')}
    ${r.paper==='有'?line(r.way||'色纸',r.paperItem):''}
    ${rows.map(g=>line(g.name||'色纸',g)).join('')}
    <p>${esc([r.way===randomPaper&&r.jackpot,r.note,...rows.map(g=>g.note)].filter(Boolean).join(' · '))}</p>
    ${shikishiFor(b).map(n=>shikishiLinks(n)).join('')}
    <footer><div class="paperDesk">${btn('alarms',b.id,icon('Clock3')+'时间提醒','link')}
    ${btn('edit',b.id,icon('SquarePen')+'编辑记录','link','','data-focus="'+(r.paper==='有'?'paper':'goods')+'"')}
    <div class="paperActions personal">${planToggle(b)}${taskShortcut(b)}</div></div></footer>
  </article>`;
}
// Never change a plan just by reading an announcement or by opening the map.
function rememberPaper(n,b,type=paperFilter.type){
  if(!canRememberPaper(n,b))return;
  const way=paperMethod(n,type);
  if(!way)return;
  const id=b.existing?.id||'temp-'+uid(),prev=rec(id);
  const r={...prev,paper:'有',way,paperItem:{price:way===n.type?n.yen??'':'',qty:0,bought:false}};
  if(!b.existing)r.custom={kind:'temp',day:b.day,hall:b.hall,code:b.code,circle:b.circle,name:n.name,xAccount:'@'+n.handle};
  if(way===randomPaper)r.jackpot=prev.jackpot||'直笔色纸';
  const message=savePlan(id,r);
  refreshData();notify(message||'已保存资料 · 数量为 0，可在「我的记录」修改');
  return id;
}
function previewPaperMap(b){
  const dialog=$('#small'),priorView=view,priorObserver=mapObserver,priorSurface=$('#surface');
  const corp=b.kind==='company'||companyHalls.includes(b.hall);
  showSmall(dialogHead((b.day?'D'+b.day+' · ':'')+esc(b.hall+' '+b.code))+
    '<div class="paperPreview">'+mapPane(b.hall,true)+'<small>'+esc(b.circle||b.name)+' · '+(corp?'按企业摊位号定位':'按桌号定位，a / b 共桌')+'</small></div>');
  mountMapPane(b.hall,dialog);
  const center=()=>{Object.assign(view,{z:b.hall==='东7'?6:4.5,cx:b.x/100,cy:b.y/100});layoutMap()};
  mapPart('pins').innerHTML=`<div class="pin active ${b.x>77?'sideLabel':''}" style="left:${b.x}%;top:${b.y}%"><span></span><b>${esc(b.code)}</b></div>`;
  $('[data-act="mapCenter"]',dialog).onclick=e=>{e.stopPropagation();center()};
  center();
  const observer=mapObserver;
  dialog.addEventListener('close',()=>{
    observer.disconnect();
    if(mapObserver===observer){
      view=priorView;mapObserver=priorObserver;
      if(priorSurface?.isConnected)priorObserver?.observe(priorSurface);
    }
    if($('.paperPreview',dialog))dialog.innerHTML='';
  },{once:true});
}
function shikishiAction(act,id,el){
  const f=paperFilter;
  if(act==='paperPhoto'){openPaperPhoto(id,+el.dataset.photo);return}
  if(act==='paperDay'){setSharedDay(+id);renderShikishi();return}
  if(act==='paperScope'){f.scope=id;f.type=f.origin=f.q='';renderShikishi();return}
  if(act==='paperClear'){paperFilter={...emptyPaperFilter(),day:f.day};renderShikishi();return}
  const list=paperIndex.get(id)||[],n=list.find(row=>row.handle===el.dataset.handle)||list[0];
  if(!n)return;
  const b=paperDesk(id);
  if(act==='paperFind'){
    setSharedDay(b.day);
    paperFilter={...emptyPaperFilter(),day:b.day,scope:shikishiStatus(n),q:b.code};go('shikishi');return;
  }
  if(act==='paperJoin')discoverAdd(id,n);
  if(act==='paperNewTask'){
    const key=discoverAdd(id,n,false);
    if(key)showTasks(key);
  }
  if(act==='paperSave')rememberPaper(n,b);
  if(act==='paperMap')previewPaperMap(b);
  if(act==='paperAlarm'&&b.existing&&n.time){
    alarmScope=b.existing.id;
    alarmForm(b.existing.id);
    const fields=$('#tripForm').elements;
    fields.title.value=n.name+' · '+n.when;fields.time.value=n.time;
    fields.note.value=n.note;
  }
}
