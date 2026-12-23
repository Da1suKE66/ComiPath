'use strict';
const floor={day:1,hall:'东1',id:'',collapsed:false};
let view=null,mapObserver;
const inHall=b=>b.day===floor.day&&b.hall===floor.hall;
const deskKey=b=>b.kind==='company'?b.code:b.code.slice(0,3);
const deskGroup=(b,c)=>b.day===c.day&&b.hall===c.hall&&deskKey(b)===deskKey(c);
function openLocation(id,el){
  const b=byId[id];
  if(!hasPoint(b))return;
  if(page==='route'&&$('#routeMap')&&(rec(id).inPlan||boothProgress(b).total)){
    $('#taskSheet').close();openJourneyStop(id);return;
  }
  if(page!=='list'||listMode==='discover'||!filtered().includes(b))return previewPaperMap(b);
  $('#taskSheet').close();
  floor.day=b.day;floor.hall=b.hall;floor.id=id;
  if(listMode!=='map')changeListMode('map');
  else{refreshMap();prepareView()}
  showMapDetail();
}
function showMapDetail(){
  if(!matchMedia('(max-width:820px)').matches)return;
  const area=$('.maparea');
  if(area.getBoundingClientRect().bottom>innerHeight-86||area.getBoundingClientRect().top<58){
    area.scrollIntoView({block:'start'});
  }
}
function mapPane(h,preview=false){
  const key=id=>preview?'class="mini-'+id+'"':'id="'+id+'"';
  const m=GUIDE.maps[h];
  return `<div class="mapPane">
           <div ${key('surface')} tabindex="0" role="region" aria-label="${h}馆平面图，滚轮或双指缩放，拖动平移">
             <div ${key('sheet')}><img alt="C109 ${h}馆桌号配置图" draggable="false" src="${esc(m.src)}"><div ${key('pins')}></div></div>
           </div>
           <div class="mapBadge">${icon('Map')} ${h}馆 <span ${key('zoomLabel')}></span></div>
           <div class="zoomTools">
             ${btn('mapPlus','',icon('Plus'),'iconbtn','放大')}
             ${btn('mapMinus','',icon('Minus'),'iconbtn','缩小')}
             ${btn('mapFit','',icon('Scan'),'iconbtn','显示全馆')}
             ${btn('mapCenter','',icon('LocateFixed'),'iconbtn','回到所选摊位')}
           </div>
         </div>`;
}
function mapPart(id){
  return view.preview?$('.mini-'+id,view.preview):$('#'+id);
}
function mountMapPane(h,preview=null){
  mapObserver?.disconnect();
  view={ratio:GUIDE.maps[h].ratio,z:1,cx:.5,cy:.5,preview};
  layoutMap();bindMap();
  const surface=mapPart('surface');
  mapObserver=new ResizeObserver(()=>{if(surface.isConnected)layoutMap()});
  mapObserver.observe(surface);
}
// The table and map always work from the same filtered set. The canvas shows
// one date + hall at a time, even when the list spans the entire event.
function renderMap(rows,keep=false){
  const visible=rows.filter(hasPoint),selected=visible.find(b=>b.id===floor.id);
  if(floor.id&&!selected){floor.id='';if($('#browseMap'))mapAction('mapFit')}
  const allowed=filter.hall&&filter.hall!=='待定'?[filter.hall]:allHalls;
  const fallback={day:filter.day||floor.day,hall:allowed.includes(floor.hall)?floor.hall:allowed[0]};
  const target=selected||(keep?fallback:visible.find(inHall)||visible[0])||fallback;
  const old=$('#browseMap'),previous=old?.dataset.section;
  floor.day=target.day;floor.hall=target.hall;
  const h=floor.hall,section=floor.day+h;
  const options=new Map();
  for(const day of filter.day?[filter.day]:days)for(const hall of allowed)options.set(day+hall,0);
  for(const b of visible)options.set(b.day+b.hall,(options.get(b.day+b.hall)||0)+1);
  const choices=[...options].sort(([a],[b])=>a[0]-b[0]||allHalls.indexOf(a.slice(1))-allHalls.indexOf(b.slice(1))).map(([k,n])=>[k,'D'+k[0]+' · '+k.slice(1)+'馆 · '+n+' 摊']);
  if(!old||previous!==section){
    $('#rows').innerHTML=`<div class="mapLayout" id="browseMap" data-section="${section}">
      <aside class="mapindex">
        <div class="maptools"><b id="mapcount"></b>${btn('mapCollapse','',icon('List')+'收起清单','link')}</div>
        <div id="results"></div>
      </aside>
      <div class="maparea">
        <div class="mapHeader"><div id="floorPicker"></div>
          <div class="legend"><span><i></i>已收录</span><span><i></i>计划内</span><span><i></i>选中</span></div></div>
        ${mapPane(h)}
        <div id="focusCard"></div>
      </div></div>
      <p class="mapCredit">${GUIDE.demo?'示例地图 · 仅供演示':companyHalls.includes(h)?sourceLink(companySource,'C109 企业手册（修订版）'):sourceLink('https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf','C109 官方配置图 · a / b 共桌')}<span>拖动平移 · 滚轮或双指缩放</span></p>`;
    mountMapPane(h);
  }
  $('#floorPicker').innerHTML=select('切换地图日期与展馆','id="floorChoice"',choices,section);
  $('#floorChoice').onchange=e=>{
    const key=e.target.value;
    floor.id='';floor.day=+key[0];floor.hall=key.slice(1);
    renderMap(filtered(),true);
  };
  refreshMap(rows);
  if(!old||previous!==section)prepareView();
}
function refreshMap(rows=filtered()){
  const host=$('#browseMap');
  if(!host||host.dataset.section!==floor.day+floor.hall)return renderMap(rows);
  const keep=$('#results').scrollTop;
  $('#mapcount').textContent='筛选结果 · '+rows.length+' 摊';
  $('#results').hidden=floor.collapsed;
  host.classList.toggle('mapWide',floor.collapsed);
  $('[data-act="mapCollapse"]').innerHTML=icon('List')+(floor.collapsed?'展开清单':'收起清单');
  const local=rows.filter(inHall),others=rows.filter(b=>!inHall(b));
  $('#results').innerHTML=[...local,...others].map(b=>btn(hasPoint(b)?'mapFocus':'placeEdit',b.id,
    `<span class="mapcode">${esc(b.code)}</span><span class="mapname"><strong>${esc(b.name)}</strong><small>D${b.day} · ${esc(b.hall)}馆 · ${hasPoint(b)?esc(b.circle||b.artists[0].handle||'企业'):'补填位置'}</small></span>${markIcons(rec(b.id))}`,
    'mapresult'+(floor.id===b.id?' chosen':''),'定位 '+placeLabel(b))).join('');
  if(!rows.length)$('#results').innerHTML=zero('当前筛选没有结果','可查看其他展馆或去目录添加摊位。',btn('clear','','清空筛选','outline')+btn('listMode','discover','查全场目录','link'));
  $('#results').scrollTop=keep;
  const b=byId[floor.id],tableRows=b?local.filter(a=>deskGroup(b,a)):[];
  const pins=new Map();
  for(const row of local.filter(hasPoint)){
    const key=deskKey(row);
    if(!pins.has(key))pins.set(key,[]);
    pins.get(key).push(row);
  }
  $('#pins').innerHTML=Array.from(pins.values(),group=>{
    const active=group.find(a=>a.id===floor.id),p=active||group[0];
    return btn('mapFocus',p.id,`<span>${group.length>1&&!active?group.length:''}</span>${active?'<b>'+p.code+'</b>':''}`,
       'pin'+(active?(p.x>77?' active sideLabel':' active'):group.some(q=>rec(q.id).inPlan)?' planned':''),
       group.map(x=>x.code+' '+x.name).join(' / '),`style="left:${p.x}%;top:${p.y}%"`);
  }).join('');
  $('#focusCard').innerHTML=!b?`<p class="mapGuide">${icon('MousePointerClick')} ${local.some(hasPoint)?'点标记或清单查看摊位任务':'本馆暂无匹配坐标。可切换展馆或在清单中选摊。'}</p>`:
    `<div class="focused">${markButtons(b)}<div class="focusName">${locationTag(b,false)} <strong>${esc(b.name)}</strong>
        <small>${esc([rec(b.id).prio,b.circle,rec(b.id).note].filter(Boolean).join(' · '))}</small></div>
       <div class="mapTask">${planToggle(b)}${taskShortcut(b)}${btn('edit',b.id,icon('SquarePen'),'iconbtn','编辑 '+b.name)}</div></div>
       ${tableRows.length>1?`<div class="siblings">同桌摊位 ${tableRows.map(c=>btn('mapFocus',c.id,c.code+' '+esc(c.name),'chip'+(c.id===b.id?' here':''))).join('')}</div>`:''}`;
  $('[data-act="mapCenter"]').disabled=!b;
}
function revealSelection(){
  const row=$('.mapresult.chosen'),list=$('#results');
  if(row&&list){list.scrollTop=row.offsetTop-(list.clientHeight-row.offsetHeight)/2}
}
function prepareView(){
  if(floor.id){
    const b=byId[floor.id];
    Object.assign(view,{z:floor.hall==='东7'?5.5:4.3,cx:b.x/100,cy:b.y/100});revealSelection();
  }
  layoutMap();
}
function mapAction(act,id){
  switch(act){
    case 'mapCollapse':
      floor.collapsed=!floor.collapsed;refreshMap();break;
    case 'mapFocus':{
      const b=byId[id],same=inHall(b);
      floor.day=b.day;floor.hall=b.hall;floor.id=id;
      if(same){refreshMap();prepareView()}else renderMap(filtered());
      showMapDetail();
      break;
    }
    case 'mapPlus':zoomMap(1.45);break;
    case 'mapMinus':zoomMap(1/1.45);break;
    case 'mapCenter':if(page==='route')centerRouteStop();else prepareView();break;
    case 'mapFit':Object.assign(view,{z:1,cx:.5,cy:.5});layoutMap();break;
  }
}
function layoutMap(){
  const area=mapPart('surface'),sheet=mapPart('sheet');
  if(!area||!sheet)return;
  const v=view;
  v.aw=area.clientWidth;v.ah=area.clientHeight;
  if(page==='route'&&!v.preview){
    // Leave room for the zoom controls when a wide hall fills the viewport.
    const gutter=v.aw-$('.zoomTools').offsetLeft;
    const needed=(v.ah-38)*v.ratio+38+2*gutter;
    v.aw-=Math.min(gutter,Math.max(0,needed-v.aw));
  }
  const size=Math.min((v.aw-38)/v.ratio,v.ah-38)*v.z;
  v.w=size*v.ratio;v.h=size;
  v.cx=Math.min(1,Math.max(0,v.cx));v.cy=Math.min(1,Math.max(0,v.cy));
  sheet.style.width=v.w+'px';sheet.style.height=v.h+'px';
  sheet.style.transform=`translate3d(${v.aw/2-v.w*v.cx}px,${v.ah/2-v.h*v.cy}px,0)`;
  sheet.classList.toggle('zoomed',v.z>2);
  mapPart('zoomLabel').textContent=Math.round(v.z*100)+'%';
  $('[data-act="mapMinus"]',v.preview||document).disabled=v.z<=1;
  $('[data-act="mapPlus"]',v.preview||document).disabled=v.z>=10;
}
function zoomMap(factor,x=0,y=0){
  const v=view,old=v.z;
  v.z=Math.min(10,Math.max(1,v.z*factor));
  v.cx+=x/v.w*(1-old/v.z);v.cy+=y/v.h*(1-old/v.z);
  if(v.z===1)v.cx=v.cy=.5;
  layoutMap();
}
function bindMap(){
  const s=mapPart('surface'),points=new Map();
  let start,drag=false;
  function coord(e){
    const rect=s.getBoundingClientRect();
    return {x:e.clientX-rect.left-view.aw/2,y:e.clientY-rect.top-view.ah/2};
  }
  function frame(){
    const [a,b]=points.values();
    return !b?a:{x:(a.x+b.x)/2,y:(a.y+b.y)/2,dist:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  s.addEventListener('wheel',e=>{
    e.preventDefault();const c=coord(e);zoomMap(Math.exp(-Math.max(-200,Math.min(200,e.deltaY))*.0035),c.x,c.y)
  },{passive:false});
  s.onpointerdown=e=>{
    if(e.button!==0)return;
    if(!points.size)drag=false;
    points.set(e.pointerId,coord(e));start=frame();
    if(points.size>1)drag=true;
    e.target.setPointerCapture(e.pointerId);
  };
  s.onpointermove=e=>{
    if(!points.has(e.pointerId))return;
    points.set(e.pointerId,coord(e));
    const pos=frame(),dx=pos.x-start.x,dy=pos.y-start.y;
    if(!drag&&Math.hypot(dx,dy)<4)return;
    drag=true;
    view.cx-=dx/view.w;view.cy-=dy/view.h;
    if(pos.dist&&start.dist)zoomMap(pos.dist/start.dist,pos.x,pos.y);
    else layoutMap();
    start=pos;
  };
  s.onpointerup=s.onpointercancel=e=>{points.delete(e.pointerId);start=frame()};
  s.addEventListener('click',e=>{if(drag&&e.detail)e.stopPropagation()},true);
  s.ondblclick=e=>{if(!e.target.closest('button')){const c=coord(e);zoomMap(1.8,c.x,c.y)}};
  s.onkeydown=e=>{
    if(e.key==='+'||e.key==='=')zoomMap(1.4);
    else if(e.key==='-')zoomMap(1/1.4);
    else if(e.key.startsWith('Arrow')){
      e.preventDefault();
      view.cx+=({ArrowRight:1,ArrowLeft:-1}[e.key]||0)*50/view.w;
      view.cy+=({ArrowDown:1,ArrowUp:-1}[e.key]||0)*50/view.h;layoutMap();
    }
  };
}
