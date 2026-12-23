'use strict';
let routeDay=0,routePlot=null,journeyView='route',journeyClock;
// Keep the designated first stop ahead of manual positions, including old saves.
// A position alone is sufficient to schedule a visit without inventing a priority.
const firstStop=b=>!!b&&rec(b.id).prio==='首摊';
function routeStops(day=0){
  const rank=b=>firstStop(b)?0:rec(b.id).routeIndex||Number.MAX_SAFE_INTEGER;
  return planned(day).filter(b=>rec(b.id).prio||rec(b.id).routeIndex)
    .sort((a,b)=>a.day-b.day||rank(a)-rank(b));
}
function setRouteOrder(list){
  list.forEach((b,index)=>rec(b.id).routeIndex=index+1);
}
function appendStop(id){
  const b=byId[id],r=rec(id);
  if(!b||!r.inPlan||r.prio||r.routeIndex)return false;
  setRouteOrder([...routeStops(b.day),b]);
  return true;
}
function moveStop(id,offset){
  const booth=byId[id];
  if(!booth||Math.abs(offset)!==1)return false;
  const list=routeStops(booth.day),i=list.findIndex(b=>b.id===id),j=i+offset;
  if(i<0||!list[j]||firstStop(booth)||firstStop(list[j]))return false;
  [list[i],list[j]]=[list[j],list[i]];
  setRouteOrder(list);
  return true;
}
function resetRoute(day){
  for(const b of all)if(b.day===day)delete rec(b.id).routeIndex;
}
function routeAction(act,id){
  if(act==='routeReset')resetRoute(+id);
  else if(act==='journeyAppend'){
    if(!appendStop(id))return;
  }
  else if(!moveStop(id,act==='routeUp'?-1:1))return;
  if(act!=='routeReset')routePlot.activeId=id;
  persist();renderRoute();
  if(act==='routeReset'){notify('已恢复 Day '+id+' 的优先级顺序');return}
  const row=revealRouteStop();
  if($('#routeCanvas')&&view?.z>1)centerRouteStop();
  const current=row?.querySelector('[data-act="'+act+'"]:enabled')||row?.querySelector('.shiftStop:enabled');
  current?.focus({preventScroll:true});
}
function journeyEvents(day){
  const events=schedule(day).map(a=>({day:a.b.day,b:a.b,time:a.time,when:a.when,
    key:'alarm-'+a.id,title:a.title,done:a.done,alarm:a}));
  for(const s of signRows(day)){
    events.push({day:s.day,b:s.b,time:s.time,when:s.time?alarmTime(s.day,s.time):Infinity,
      key:s.key,title:(s.owner==='proxy'?'代购签名':'私签')+' · '+signLabel(s),done:s.status!=='待签',sign:s});
  }
  return events.sort((a,b)=>a.day-b.day||a.when-b.when);
}
// Each dated booth occurs once. Keep unscheduled plans and out-of-plan tasks
// discoverable without silently adding either to the numbered itinerary.
function journeyData(day){
  const events=journeyEvents(day),progress=new Map(),times=new Map();
  const stats={mine:0,proxy:0,signs:0,alarms:0,unvisited:0};
  for(const e of events){
    if(e.done)continue;
    stats[e.sign?'signs':'alarms']++;
    if(!e.time||!e.b)continue;
    if(!times.has(e.b.id))times.set(e.b.id,[]);
    times.get(e.b.id).push(e.time+' '+(e.sign?'签名':e.title));
  }
  const scheduled=routeStops(day),visits=planned(day),numbers=new Map(),counts=[0,0,0,0];
  for(const b of scheduled)numbers.set(b.id,++counts[b.day]);
  const waiting=visits.filter(b=>!numbers.has(b.id)),outside=[];
  for(const b of all){
    if((day&&day!==b.day)||!plan[b.id])continue;
    const r=rec(b.id),p=boothProgress(b);
    progress.set(b.id,p);
    if(r.inPlan&&!r.done)stats.unvisited++;
    if(!r.inPlan&&p.total)outside.push(b);
    stats.mine+=p.mine;stats.proxy+=p.proxy;
  }
  const open=b=>!rec(b.id).done||progress.get(b.id).total>0;
  const byDay=(day?[day]:days).map(d=>{
    const here=b=>b.day===d;
    return {day:d,visits:visits.filter(here),scheduled:scheduled.filter(here),
      waiting:waiting.filter(here),outside:outside.filter(here),events:events.filter(e=>e.day===d)};
  });
  const next=byDay.flatMap(g=>[...g.scheduled,...g.waiting]).find(b=>!rec(b.id).done);
  return {events,progress,times,numbers,stats,open,next,byDay,visits,waiting,outside};
}
function routeLine(b,list,data){
  const r=rec(b.id),num=data.numbers.get(b.id),p=data.progress.get(b.id);
  const summary=[b.kind==='company'?'企业':b.kind==='temp'?'非关注':'',p.mine?'自购待买 '+p.mine+' 件':'',
    p.proxy?'代购待买 '+p.proxy+' 件':'',p.signs?'待签 '+p.signs+' 项':'',p.alarms?'提醒 '+p.alarms+' 项':''].filter(Boolean);
  const times=data.times.get(b.id);
  const shift=(act,text,iconName,disabled)=>btn(act,b.id,icon(iconName),'iconbtn shiftStop',text+' '+b.name,disabled?'disabled':'');
  const name=hasPoint(b)?btn('routeFocus',b.id,esc(b.name),'visitname','定位 '+b.name):btn('edit',b.id,esc(b.name),'visitname');
  const moves=num&&journeyView==='route'?`<div class="routeMoves">${shift('routeUp','上移','ChevronLeft',num===1||firstStop(list[num-2]))}${shift('routeDown','下移','ChevronRight',num===list.length||firstStop(b))}</div>`:'';
  const arrange=num?'':r.inPlan?btn('journeyAppend',b.id,'排到末尾','link','排到 Day '+b.day+' 末尾 · '+b.name):
    btn('journeyInclude',b.id,'加入计划','link','加入 Day '+b.day+' 计划 · '+b.name);
  const position=stopLabel({b,num});
  const tags=planTags(b);
  return `<li class="routeStop${r.done?(p.total?' hasWork':' visited'):''}${num?'':' unplaced'}" data-stop="${esc(b.id)}">
    <div class="routeStep">${btn('routeFocus',b.id,'<span>'+stopMarker({b,num})+'</span>','','查看 Day '+b.day+' '+position+' · '+b.name)}</div>
    <div class="routePlace">
      <div class="routeAddress">${locationTag(b,hasPoint(b))}${name}</div>
      ${tags?'<div class="journeyTags">'+tags+'</div>':''}
      ${summary.length?'<small class="journeyWork">'+esc(summary.join(' · '))+'</small>':''}
      ${times?.length?'<small class="routeTime">'+icon('Clock3')+esc(times.join(' · '))+'</small>':''}
      ${r.note?'<small>'+esc(r.note)+'</small>':''}
      ${!hasPoint(b)?'<small>暂无坐标</small>':''}
    </div>
    <div class="routePriority">${r.inPlan?priority(b):''}${btn('edit',b.id,icon('Pencil')+'编辑','link routeEdit','编辑 '+b.name)}</div>
    <div class="routeControls">
      ${r.inPlan?`<label class="tick"><input type="checkbox" data-visit="${esc(b.id)}" aria-label="${esc(b.name)}已到访" ${r.done?'checked':''}>已到访</label>`:''}
      ${btn('tasks',b.id,'任务','journeyTasks','任务 · '+b.name)}${arrange}${moves}
    </div>
  </li>`;
}
function journeyDate(day){
  return `<div class="routeDate"><b class="dayflag d${day}">DAY ${day}</b><h3>12 月 ${28+day} 日 · ${weekdays[day]}</h3></div>`;
}
function chooseByHall(day){
  const booths=all.filter(b=>b.day===day);
  const links=[...allHalls,'待定'].map(h=>{
    const n=booths.filter(b=>b.hall===h).length;
    if(!n)return '';
    const label=h==='待定'?'位置待定':h+'馆';
    return btn('dayList',day,label+' <b>'+n+'</b>','chip','Day '+day+' '+label+' '+n+' 摊','data-hall="'+h+'"');
  }).join('');
  return `<details class="journeyHalls"><summary>按馆选摊位 · ${booths.length} 摊</summary>
    <div class="hallLinks">${btn('dayList',day,'全部展馆','chip')}${links}</div></details>`;
}
function routeSection(group,data){
  const {day,visits,scheduled,waiting,outside,events}=group,open=journeyView==='open';
  const custom=scheduled.some(b=>rec(b.id).routeIndex),done=visits.filter(b=>rec(b.id).done).length;
  const side=events.filter(e=>!e.b&&!e.done);
  const rows=(list,label='')=>{
    if(!list.length)return '';
    return (label?`<h4 class="journeyGroup">${label} · ${list.length}</h4>`:'')+
      '<ol>'+list.map(b=>routeLine(b,scheduled,data)).join('')+'</ol>';
  };
  const stops=rows(open?scheduled.filter(data.open):scheduled)+rows(open?waiting.filter(data.open):waiting,'待安排')+
    (open?rows(outside,'未加入计划')+(side.length?'<h4 class="journeyGroup">独立约见</h4>'+side.map(journeyEventRow).join(''):''):'');
  if(!stops&&open)return '';
  const empty=btn('dayList',day,icon('Plus')+'选择摊位','link');
  if(!stops)return `<section class="panel routeSection emptyRoute">${journeyDate(day)}<div><small>当天还没有安排摊位</small>${empty}</div>${chooseByHall(day)}</section>`;
  const hint=[custom?'手动排序':'按优先级排列',firstStop(scheduled[0])?'首摊固定在第 1 站':'',
    custom&&scheduled.some(b=>!rec(b.id).prio)?'重排后无优先级的站点回到待安排':''].filter(Boolean);
  return `<section class="panel routeSection">
    <div class="routeHeader">${journeyDate(day)}
      ${visits.length?`<span class="routeProgress">已到访 <b>${done} / ${visits.length}</b></span>`:''}
      ${!open&&scheduled.length?'<small>'+hint.join(' · ')+'</small>':''}
      ${!open&&custom?btn('routeReset',day,icon('RotateCcw')+'按优先级重排','link','恢复 Day '+day+' 的优先级顺序'):''}
    </div>
    ${stops}${open?'':chooseByHall(day)}
  </section>`;
}
// Keep the original sequence number when switching halls. Do not draw a line
// across a different day, an intervening hall or a stop without coordinates.
function routeMapData(list,activeId='',fallback='',numbers=null){
  const next=[0,0,0,0],groups=new Map();
  const stops=list.map(b=>{
    const stop={b,num:numbers?numbers.get(b.id):++next[b.day],key:b.day+b.hall};
    if(hasPoint(b)){
      if(!groups.has(stop.key))groups.set(stop.key,[]);
      groups.get(stop.key).push(stop);
    }
    return stop;
  });
  const active=stops.find(s=>s.b.id===activeId)||stops.find(s=>hasPoint(s.b))||stops[0];
  const day=active?.b.day||routeDay||1;
  if(!groups.size)for(const hall of Object.keys(GUIDE.maps))groups.set(day+hall,[]);
  let key=active&&hasPoint(active.b)?active.key:groups.has(fallback)?fallback:groups.keys().next().value;
  if(active&&!hasPoint(active.b)){
    const sameDay=[...groups.keys()].filter(k=>Number(k[0])===day);
    key=Object.hasOwn(GUIDE.maps,active.b.hall)?active.key:sameDay.includes(fallback)?fallback:sameDay[0]||day+'东1';
    if(!groups.has(key))groups.set(key,[]);
  }
  return {stops,groups,activeId:active?.b.id||'',key,numbers};
}
function routeMapMarks(rows){
  const desks=new Map(),lines=[];
  for(const [i,{b,num,key}] of rows.entries()){
    const prev=rows[i-1];
    const pos=b.x+','+b.y;
    if(!desks.has(pos))desks.set(pos,[]);
    desks.get(pos).push(rows[i]);
    if(num&&prev?.num&&prev.key===key&&prev.num+1===num&&(b.x!==prev.b.x||b.y!==prev.b.y))
      lines.push(`M ${prev.b.x} ${prev.b.y} L ${b.x} ${b.y}`);
  }
  return {desks,lines};
}
function routeOverlay({desks,lines},focus){
  const path=lines.join(' '),id=focus?.id;
  const origin=hasPoint(focus)?`style="--target:${focus.x}% ${focus.y}%"`:'';
  const trace=lines.length?`<svg class="routeTrace" ${origin} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path d="${path}" vector-effect="non-scaling-stroke"/><path d="${path}" vector-effect="non-scaling-stroke"/></svg>`:'';
  const markers=Array.from(desks.values(),group=>{
    const i=group.findIndex(s=>s.b.id===id),active=i>=0;
    const b=group[0].b,next=group[(i+1)%group.length].b;
    const label=group.map(s=>stopLabel(s)+' '+s.b.code+' '+s.b.name).join(' / ');
    const numbers=group.map(stopMarker).join('·');
    const visited=group.every(s=>rec(s.b.id).done&&!boothProgress(s.b).total);
    return btn('routePin',next.id,numbers,'routePin'+(active?' active':'')+(visited?' visited':'')+(group.every(s=>!s.num)?' unplaced':''),
      label+(group.length>1?'，点击切换同桌摊位':''),`aria-pressed="${active}" style="left:${b.x}%;top:${b.y}%"`);
  });
  return trace+markers.join('');
}
function centerRouteStop(){
  const b=byId[routePlot.activeId];
  if(!hasPoint(b))return;
  const minZoom=b.hall==='东7'?4:3;
  const z=view.z>2?view.z:view.ah<355?minZoom*1.4:minZoom;
  Object.assign(view,{z,cx:b.x/100,cy:b.y/100});
  layoutMap();
}
function revealRouteStop(){
  const row=$('.routeStop[aria-current="step"]');
  if(!row)return;
  const list=$('#routeList'),rect=row.getBoundingClientRect();
  if(!$('#routeMap')){
    row.scrollIntoView({block:'nearest'});
  }else if(matchMedia('(max-width:820px)').matches){
    const map=$('#routeMap'),bounds=map.getBoundingClientRect(),style=getComputedStyle(map);
    const bottom=$('nav').getBoundingClientRect().top-8;
    if(style.position==='sticky'){
      // Once the title scrolls away, the sticky map sits directly under the header.
      const top=parseFloat(style.top)+bounds.height+8;
      if(rect.top<bounds.bottom+8||rect.bottom>bottom)window.scrollBy(0,rect.top-top);
    }else if(bounds.top<0||bounds.bottom>bottom){
      window.scrollBy(0,bounds.top-$('.mast').offsetHeight);
    }
  }else{
    const bounds=list.getBoundingClientRect();
    if(rect.top<bounds.top||rect.bottom>bounds.bottom)list.scrollTop+=rect.top-bounds.top-(bounds.height-rect.height)/2;
  }
  return row;
}
function focusRouteStop(id,fit=false){
  const {stops}=routePlot,stop=stops.find(s=>s.b.id===id);
  if(!stop)return;
  routePlot.activeId=id;
  if(hasPoint(stop.b))routePlot.key=stop.key;
  else routePlot=routeMapData(stops.map(s=>s.b),id,routePlot.key,routePlot.numbers);
  updateRouteMap(fit);
  if(!fit)centerRouteStop();
  revealRouteStop();
}
function stopLabel(s){
  return s.num?'第 '+s.num+' 站':rec(s.b.id).inPlan?'待安排':'未加入计划';
}
function stopMarker(s){
  return s.num||(rec(s.b.id).inPlan?'待':'外');
}
function updateRouteMap(fit=false){
  const {stops,groups,activeId,key}=routePlot,rows=groups.get(key)||[];
  for(const row of document.querySelectorAll('.routeStop')){
    if(row.dataset.stop===activeId)row.setAttribute('aria-current','step');else row.removeAttribute('aria-current');
  }
  if(!$('#routeMap'))return;
  const hall=key.slice(1),index=stops.findIndex(s=>s.b.id===activeId),active=stops[index];
  const marks=routeMapMarks(rows);
  const options=[...groups].sort(([a],[b])=>Number(a[0])-Number(b[0])).map(([k,group])=>
    [k,'D'+k[0]+' · '+k.slice(1)+'馆'+(group.length?' · '+group.length+' 摊':'')]);
  $('#routeMapHead').innerHTML=select('切换路线展馆','id="routeHall"',options,key,'','routeHall','Map')+
    (marks.lines.length?'<small class="routeLegend">虚线仅表示站序</small>':'<small class="routeHint">拖动平移 · <span>滚轮</span><span>双指</span>缩放</small>');
  $('#routeHall').onchange=e=>{
    const k=e.target.value,target=groups.get(k)[0];
    if(target)focusRouteStop(target.b.id,true);
    else{routePlot.key=k;updateRouteMap(true)}
  };
  const host=$('#routeCanvas');
  if(host.dataset.hall!==hall){
    host.classList.toggle('corpMap',companyHalls.includes(hall));
    host.dataset.hall=hall;host.innerHTML=mapPane(hall);
    mountMapPane(hall);
  }else if(fit)mapAction('mapFit');
  $('#pins').innerHTML=routeOverlay(marks,active?.b);
  $('[data-act="mapCenter"]').disabled=!hasPoint(active?.b);
  const control=(delta,label,glyph)=>{
    const target=stops[index+delta],hint=target?label+' · D'+target.b.day+' '+stopLabel(target)+' '+placeAddress(target.b):label;
    return btn('routeFocus',target?.b.id||'',icon(glyph),'iconbtn',hint,target?'':'disabled');
  };
  $('#routeMapFoot').innerHTML=active?`
    <div class="routeCurrent" aria-live="polite">
      ${active.num?'<b>'+active.num+'</b>':''}
      <div><strong>D${active.b.day} · ${esc(placeAddress(active.b))}</strong>
      <small>${hasPoint(active.b)?'':'暂无坐标 · '}${active.num?'':stopLabel(active)+' · '}${esc(active.b.name)}</small></div>
    </div>
    ${btn('tasks',active.b.id,'任务','journeyTasks','任务 · '+active.b.name)}
    <div class="routeNext">${control(-1,'上一站','ChevronLeft')}${control(1,'下一站','ChevronRight')}</div>`:
    `<small>选择摊位以查看位置。</small>`;
}
function journeyEventRow(event){
  const {sign:s,alarm:a,b,title,key,time,done}=event;
  const details=s?[s.meeting,s.owner==='proxy'&&buyerLabel(s),s.product+' × '+s.qty,s.inscription&&'To '+s.inscription,s.note]:
    [a.lead?'提前 '+a.lead+' 分钟提醒':'准时提醒',a.note];
  const place=b?placeAddress(b)+' · '+b.name:'独立约见';
  const copy=`<strong>${esc(title)}</strong><span>${esc(place)}</span><small>${esc(details.filter(Boolean).join(' · '))}</small>`;
  const edit=s?btn('editSign',s.key,copy,'journeyDescription','修改 '+title):
    btn('editAlarm',b.id,copy,'journeyDescription','修改 '+title,entryKey(b.id,a.index));
  const status=s?select('签名进度 '+signLabel(s),'data-sign-key="'+esc(s.key)+'"',signStates,s.status,'','orderState state'+signStates.indexOf(s.status)):
    btn('toggleAlarm',b.id,icon(done?'CircleCheck':'Circle')+(done?'已完成':'完成'),'journeyDone',
      (done?'重新启用':'完成')+' '+title,entryKey(b.id,a.index));
  return `<article class="journeyEvent${done?' eventDone':''}" data-event="${esc(key)}" tabindex="-1">
    <div class="journeyTime">${time?esc(time):'待定'}</div>${edit}
    <div class="journeyActions">
      ${b&&hasPoint(b)&&(rec(b.id).inPlan||boothProgress(b).total)?btn('journeyLocate',b.id,icon('MapPin'),'iconbtn','定位 '+b.name):''}
      ${b?btn('tasks',b.id,'任务','journeyTasks','任务 · '+b.name):''}${status}
    </div>
  </article>`;
}
function journeyTimeline(groups){
  const cards=groups.filter(g=>g.events.length).map(({day,events})=>`
    <section class="panel routeSection">
      <div class="routeHeader">${journeyDate(day)}<span class="routeProgress">未完成 <b>${events.filter(e=>!e.done).length} / ${events.length}</b></span></div>
      ${events.map(journeyEventRow).join('')}
    </section>`).join('');
  return `<div class="journeyTimeTools"><small>日本时间 JST · 签名约定需另设提醒</small>
    ${btn('alarms','',icon('Clock3')+'管理提醒','link')}${btn('seeSigns',routeDay,icon('PencilLine')+'签名清单','link')}</div>`+
    (cards||`<section class="panel">${zero('还没有时间安排','添加活动提醒或签名约见后，会按日期和时间排列。',btn('addAlarm','','添加提醒','primary'),'Clock3')}</section>`);
}
function upcomingEvent(events,now=Date.now()){
  const timed=events.filter(e=>e.time&&!e.done);
  return timed.find(e=>e.when+60000>now)||timed[0];
}
function renderJourneyShortcuts(data){
  clearTimeout(journeyClock);
  const host=$('#journeyShortcuts');
  if(!host)return;
  const {next,events,numbers}=data,now=Date.now(),event=upcomingEvent(events,now);
  const jump=(act,id,glyph,label,text)=>btn(act,id,icon(glyph)+'<b>'+label+'</b><span>'+esc(text)+'</span>'+icon('ChevronRight'),'journeyJump',label+' '+text);
  const stall=next?jump('journeyLocate',next.id,'Navigation',numbers.has(next.id)?'下一站':data.waiting.length+' 摊待安排',
    'D'+next.day+' '+placeAddress(next)+' · '+next.name):'';
  const soon=event?jump('journeyEvent',event.key,'Clock3',event.when+60000<=now?'时间已过':'接下来',
    'D'+event.day+' '+event.time+' · '+event.title):'';
  host.innerHTML=stall+soon;
  if(event&&event.when+60000>now){
    journeyClock=setTimeout(()=>{
      if(host.isConnected)renderJourneyShortcuts(data);
    },Math.min(event.when+60000-now,2147483647));
  }
}
function journeyHeading(data){
  const {unvisited,mine,proxy,signs,alarms}=data.stats;
  const modes=[['route','按路线'],['time','按时间'],['open','未完成']];
  const tabs=modes.map(([id,label])=>btn('journeyView',id,label,'','',`aria-pressed="${journeyView===id}"`)).join('');
  const counts=[['待到访',unvisited,'摊'],['待购',mine+proxy,'件'],['待签',signs,'项'],['提醒',alarms,'项']];
  const summary=counts.map(([label,n,unit])=>`<span>${label} <b>${n}</b> ${unit}</span>`).join('');
  const waiting=data.next&&!data.numbers.has(data.next.id)?0:data.waiting.length;
  return titleRow('行程',null,dayTabs(routeDay,'routeDay'))+`
    <div class="journeyBar">
      <div class="journeyModes" role="group" aria-label="行程视图">${tabs}</div>
      <div class="journeySummary">${summary}</div>
    </div><div id="journeyShortcuts"></div>`+
    (journeyView==='route'&&(waiting||data.outside.length)?`<div class="journeyNotes">
      ${waiting?btn('journeyLocate',data.waiting[0].id,waiting+' 摊待安排'+icon('ChevronRight'),'link'):''}
      ${data.outside.length?btn('journeyView','open',data.outside.length+' 摊有任务但未加入计划'+icon('ChevronRight'),'link'):''}
    </div>`:'');
}
function openJourneyStop(id){
  const b=byId[id];
  if(!b)return;
  if(routeDay&&routeDay!==b.day)return;
  const target=!rec(id).inPlan?'open':journeyView==='open'&&(!rec(id).done||boothProgress(b).total)?'open':'route';
  if(journeyView!==target){journeyView=target;renderRoute(true)}
  focusRouteStop(id);
}
function journeyClick(e){
  const button=e.target.closest('[data-act^="journey"]');
  if(!button)return;
  e.stopPropagation();
  const {act,id}=button.dataset;
  if(act==='journeyView'){
    journeyView=id;renderRoute(true);
  }else if(act==='journeyLocate')openJourneyStop(id);
  else if(act==='journeyAppend')routeAction(act,id);
  else if(act==='journeyInclude'){
    const warning=savePlan(id,{...rec(id),inPlan:true});
    refreshData();notify(warning||'已加入到访计划');
  }else if(act==='journeyEvent'){
    journeyView='time';renderRoute(true);
    const row=Array.from(document.querySelectorAll('.journeyEvent')).find(el=>el.dataset.event===id);
    if(row){row.focus({preventScroll:true});row.scrollIntoView({block:'center'})}
  }
}
function renderRoute(reset=false){
  const data=journeyData(routeDay);
  const timeline=journeyView==='time',open=journeyView==='open';
  const list=timeline?[]:data.byDay.flatMap(g=>{
    const visits=[...g.scheduled,...g.waiting];
    return open?[...visits.filter(data.open),...g.outside]:visits;
  });
  const withMap=list.some(hasPoint);
  const oldKey=routePlot?.key,activeId=reset?'':routePlot?.activeId;
  const keep=activeId&&list.some(b=>b.id===activeId);
  routePlot=routeMapData(list,keep?activeId:data.next?.id,reset?'':oldKey,data.numbers);
  const layout=timeline?'time':withMap?'board':'plain';
  if($('#journey')?.dataset.layout!==layout){
    mapObserver?.disconnect();
    const board=withMap?`<aside id="routeMap" class="panel" aria-label="行程地图">
      <div id="routeMapHead"></div><div id="routeCanvas"></div><div id="routeMapFoot"></div>
    </aside>`:'';
    $('#screen').innerHTML=`<div id="journey" data-layout="${layout}">
      <div id="routeTitle"></div>
      <div class="${withMap?'routeBoard':'journeyPlain'}">${board}
        <div id="routeList" role="region" aria-label="行程列表"></div>
      </div></div>`;
    $('#journey').onclick=journeyClick;
  }
  $('#routeTitle').innerHTML=journeyHeading(data);
  renderJourneyShortcuts(data);
  const sidebar=$('#routeList'),top=reset?0:sidebar.scrollTop;
  sidebar.innerHTML=timeline?journeyTimeline(data.byDay):data.byDay.map(g=>routeSection(g,data)).join('')||
    `<section class="panel">${zero('没有未完成事项','该日期下没有待到访摊位、待购商品、签名或提醒。',btn('journeyView','route','查看路线','outline'),'CircleCheck')}</section>`;
  sidebar.scrollTop=top;
  if(!timeline)updateRouteMap(reset||oldKey!==routePlot.key||activeId!==routePlot.activeId);
}
