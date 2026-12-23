'use strict';
const orderStates=['待购','已购','已交付','缺货','取消'];
const leads=[0,5,10,15,30,60];
let orderDay=0,orderQuery='',statusQuery='',groupOrders='booth',alarmScope='';
const allEntries=(key,day=0)=>all.filter(b=>!day||day===b.day).flatMap(b=>(rec(b.id)[key]||[]).map((item,index)=>({...item,b,index})));
const boughtOrder=o=>['已购','已交付'].includes(o.status);
function activityButtons(b){
  const r=rec(b.id),n=r.orders?.length||0,a=r.alarms?.filter(t=>!t.done).length||0;
  return btn('addOrder',b.id,icon('ListChecks')+(n?'加代购单':'添加代购单'),'link')+
    btn('alarms',b.id,icon('Clock3')+'时间提醒'+(a?' '+a:''),'link');
}
function boothPicker(id,locked){
  if(locked)return `<div class="tripLocation span2">${icon('MapPin')}${esc(placeLabel(byId[id]))}</div>`;
  return ctrl('选择摊位',inputBox('find','搜索目标摊位','','按摊位号、名称或 @账号缩小范围','','search')+select('选择摊位','name="booth" required',[],'','请选择摊位'));
}
function bindPicker(f,id){
  if(!f.find)return;
  function optionsFor(){
    const list=all.filter(b=>matches(b,f.find.value)).sort((a,b)=>Number(!!rec(b.id).inPlan)-Number(!!rec(a.id).inPlan)||a.day-b.day);
    f.booth.innerHTML=options(list.map(b=>[b.id,placeLabel(b)]),list.length===1?list[0].id:id,list.length?'请选择摊位（'+list.length+'）':'没有匹配的摊位');
  }
  f.find.oninput=optionsFor;optionsFor();
}
function saveActivity(id,key,list,added=false,custom=null){
  const row={...rec(id),[key]:list};
  if(custom)row.custom=custom;
  if(added)row.inPlan=true;
  const warning=savePlan(id,row);
  if(edit?.id===id){
    if(added)edit.fields.inPlan.checked=true;
    const prio=rec(id).prio||'';
    if(key==='orders'&&!edit.prioTouched&&['','首摊','次摊'].includes(prio))edit.fields.prio.value=prio;
    updateProfile(byId[id]);
  }
  refreshData();if(warning)notify(warning);
}
function entryKey(id,n){return `data-entry="${n}" data-booth="${esc(id)}"`}
function orderForm(id='',n=-1,preset=null){
  const prev=rec(id).orders?.[n],locked=!!id&&(!prev||edit?.id===id);
  const form=tripForm(prev?'编辑代购单':'添加代购单',orderPicker(id,locked)+
    buyerFields(prev||(page==='orders'&&orderView==='goods'?selectedBuyer(orderQuery):null))+
    ctrl('代购物品',inputBox('product','代购物品',prev?.product,'填写品名或选择常用商品','required maxlength="150" list="orderProducts"')+
      `<datalist id="orderProducts">${options(['新刊','旧刊','SET','抽选色纸',randomPaper,'挂画','立牌','挂件','抱枕','帆布画'])}</datalist>
      <small id="drawOrderHint" hidden>每抽一张随机迷你色纸。请在备注中写明大当り和抽取上限。</small>`)+
    ctrl('数量',inputBox('qty','数量',prev?.qty??1,'','min="1" max="9999" required inputmode="numeric"','number'),false)+
    ctrl('单价（日元）',inputBox('price','代购单价',prev?.price,'待询价','min="0" max="999999999" inputmode="numeric"','number'),false)+
    ctrl('购买进度',select('购买进度','name="status"',orderStates,prev?.status),false)+
    `<label class="tick"><input type="checkbox" name="paid" ${prev?.paid?'checked':''}>已收款</label>`+
    ctrl('备注（选填）',inputBox('note','代购备注',prev?.note,'款式、替代品、限购要求等'))+
    orderSignature(prev)+`<small class="span2">每项单独排队。保存后计入代购预算，不计入自购。</small>`,
    prev?'保存修改':'保存代购单',prev?()=>{
      if(!confirm(prev.signature?'删除这笔代购单及其关联的签名要求？':'删除这笔代购单？'))return;
      saveActivity(id,'orders',rec(id).orders.filter((_,i)=>i!==n));$('#trip').close();
    }:null);
  const f=form.elements,resolveTarget=bindOrderPicker(f,id,preset);
  bindBuyer(f,prev?.id);
  f.product.oninput=()=>{
    const draw=paperProduct(f.product.value).includes(randomPaper);
    $('#drawOrderHint',form).hidden=!draw;
    f.qty.previousElementSibling.textContent=draw?'计划抽数':'数量';
    f.price.previousElementSibling.textContent=draw?'每抽（日元）':'单价（日元）';
  };
  f.product.oninput();
  f.needSign.onchange=()=>{$('.signInputs',form).hidden=!f.needSign.checked};
  form.onsubmit=e=>{
    e.preventDefault();
    const {dest,custom,error}=locked?{dest:id}:resolveTarget();
    if(error)return tripError(error);
    const buyer=buyerData(f.customerNo.value,f.customer.value,prev?.id),product=paperProduct(f.product.value.trim());
    if(buyer.error)return tripError(buyer.error);
    if(!product)return tripError('请填写代购物品。');
    const order={id:prev?.id||uid(),...buyer,product,qty:+f.qty.value,price:f.price.value===''?'':Number(f.price.value),status:f.status.value,paid:f.paid.checked,note:f.note.value.trim()};
    if(f.needSign.checked)order.signature=readSignFields(f);
    const list=[...(rec(dest).orders||[])];
    if(prev&&dest===id)list[n]=order;
    else{
      if(prev)rec(id).orders.splice(n,1);
      list.push(order);
    }
    if(page==='orders'&&(!prev||dest!==id||prev.customerNo!==buyer.customerNo)){
      statusQuery='';
      if(numberQuery(orderQuery)!==buyer.customerNo)orderQuery='';
      const destDay=(custom||byId[dest]).day;
      if(orderDay&&destDay!==orderDay)setSharedDay(destDay);
    }
    saveActivity(dest,'orders',list,!prev||id!==dest,custom);
    $('#trip').close();notify(custom?'已添加 '+custom.code+' 并保存代购单':prev?'代购单已更新':'已保存代购单');
  };
}
function orderSummary(orders){
  const bill=totals(orders.filter(billable)),due=totals(orders.filter(o=>boughtOrder(o)&&!o.paid));
  const numbers=[['待购件数',totals(orders.filter(o=>o.status==='待购')).qty+' 件'],['代购总额',money(bill.sum)],['待询价',bill.pending+' 件'],['已购未收款',money(due.sum)+(due.pending?' + 待询价':'')]];
  return `<div class="orderStats">${numbers.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
}
function renderOrders(){
  if(orderView==='self')return renderShopping();
  if(orderView==='signs')return renderSignList();
  $('#screen').innerHTML=titleRow('购物',0,dayTabs(orderDay,'orderDay'))+queueTabs()+`
    <div class="orderTools">${searchbox('orderSearch',orderQuery,'输入编号、委托人、商品或摊位')}
    ${select('代购状态','id="statusQuery"',[...orderStates,'未收款'],statusQuery,'全部状态')}
    ${select('代购分组','id="groupOrders"',[['booth','按摊位'],['customer','按编号']],groupOrders,'','','Layers')}
    ${btn('addOrder','',icon('Plus')+'添加代购单','primary')}</div><div id="clientNosBar"></div><div id="orderList"></div>`;
  orderResults();
}
function orderResults(){
  const clientNo=numberQuery(orderQuery);
  const eligible=allEntries('orders',orderDay).filter(o=>
    !statusQuery||(statusQuery==='未收款'?!o.paid&&billable(o):o.status===statusQuery));
  renderClientFilters(orderQuery,eligible);
  const orders=eligible.filter(o=>clientNo?o.customerNo===clientNo:
    matchesPurchase(o.b,orderQuery,[o.customer,o.product,o.note,buyerLabel(o)]));
  $('#count').textContent=orders.length;
  const byBooth=groupOrders==='booth',groups=new Map(),buyers=byBooth?null:buyerDirectory();
  if(!byBooth)orders.sort((a,b)=>a.customerNo-b.customerNo||a.b.day-b.b.day);
  for(const o of orders){
    const k=byBooth?o.b.id:o.customerNo;
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(o);
  }
  $('#orderList').innerHTML=orderSummary(orders)+
    ([...groups].map(([key,group])=>{
      const b=group[0].b,bill=totals(group.filter(billable));
      return `<section class="panel tripPanel"><div class="tripTitle">
        ${byBooth?shoppingBooth(b):clientHeading(key,buyers.get(key))}
        <strong>${bill.qty} 件 · ${shoppingCost(bill)}</strong></div>
        ${group.map(o=>{
          const k=entryKey(o.b.id,o.index),i=o.index;
          const move=(dir,title,disabled)=>btn(dir,o.b.id,icon(dir==='moveUp'?'ChevronLeft':'ChevronRight'),'iconbtn',title+' '+o.product,k+(disabled?' disabled':''));
          return `<div class="orderLine">
            ${byBooth?`<div class="moveOrder" title="摊内排队顺序">${move('moveUp','上移',i===0)}<b>${i+1}</b>${move('moveDown','下移',i===rec(o.b.id).orders.length-1)}</div>`:''}
            <div class="orderProduct shoppingOrder">
            ${btn('editOrder',o.b.id,`<b>${byBooth?'<em class="noBadge">'+o.customerNo+'号</em> ':''}${esc(o.product)} × ${o.qty}</b>${o.signature?'<span class="inscription">签名 · '+o.signature.status+(o.signature.inscription?' · To '+esc(o.signature.inscription):'')+'</span>':''}<small>${esc([byBooth?buyerName(o):'',o.note].filter(Boolean).join(' · '))}</small>`,'orderProduct','编辑代购单 '+o.product,k)}
            ${byBooth?'':shoppingBooth(o.b)}</div>
            <div class="lineCost"><b>${known(o.price)?money(o.price*o.qty):'待询价'}</b>${known(o.price)?'<small>'+(o.product.includes(randomPaper)?'每抽 ':'单价 ')+money(o.price)+'</small>':''}</div>
            <div class="lineActions">${select('购买进度 '+o.product,k+' data-status',orderStates,o.status,'','orderState state'+orderStates.indexOf(o.status))}
            <label class="tick"><input type="checkbox" data-paid ${k} ${o.paid?'checked':''}>已收款</label>
            ${btn('editOrder',o.b.id,icon('Pencil'),'iconbtn','修改 '+o.product,k)}</div></div>`;
        }).join('')}
        ${byBooth?btn('addOrder',key,icon('Plus')+'同摊加单','link addAnother'):''}</section>`;
    }).join('')||`<section class="panel">${zero('暂无代购单',orderQuery||statusQuery?'试试其他关键词或状态。':'为每位委托人记录商品和数量，可在同一摊位内调整购买顺序。',btn('addOrder','','添加代购单','primary'),'ListChecks')}</section>`);
}
function alarmTime(day,time){
  return Date.parse('2026-12-'+(28+day)+'T'+time+':00+09:00');
}
function schedule(day=0){
  return allEntries('alarms',day).map(a=>{
    const when=alarmTime(a.b.day,a.time);
    return {...a,when,due:when-a.lead*60000};
  }).sort((a,b)=>a.when-b.when);
}
function alarmForm(id='',n=-1){
  const prev=rec(id).alarms?.[n],locked=!!id;
  const fromTask=$('#taskSheet').open&&!$('#trip').open;
  const finish=()=>fromTask?$('#trip').close():showAlarms(alarmScope);
  const form=tripForm(prev?'修改时间提醒':'添加时间提醒',boothPicker(id,locked)+
    ctrl('活动名称',inputBox('title','活动名称',prev?.title,'例如 到场、猜拳大会、公布抽选名单','required maxlength="100"')+
      `<div class="quickNames">${['到场','猜拳大会','公布抽选名单','开始贩售'].map(s=>btn('quickName',s,s,'chip')).join('')}</div>`)+
    ctrl('日本时间（JST）',inputBox('time','日本时间',prev?.time,'','required','time'),false)+
    ctrl('提醒时间',select('提前提醒','name="lead"',leads.map(v=>[v,v?'提前 '+v+' 分钟':'准时']),prev?.lead??10),false)+
    ctrl('备注（选填）',inputBox('note','提醒备注',prev?.note,'集合地点、抽选号码等'))+
    '<small class="span2">按摊位所在日和日本时间提醒。关闭网页或手机休眠时，请导出日历并在设备中导入。</small>',
    '保存提醒',prev?()=>{
      if(!confirm('删除这条时间提醒？'))return;
      saveActivity(id,'alarms',rec(id).alarms.filter((_,i)=>i!==n));finish();
    }:null);
  const f=form.elements;bindPicker(f,id);
  form.onsubmit=e=>{
    e.preventDefault();
    const dest=id||f.booth.value,title=f.title.value.trim(),time=f.time.value,lead=+f.lead.value;
    if(!title)return tripError('请填写活动名称。');
    const a={id:prev?.id||uid(),title,time,lead,note:f.note.value.trim(),done:false,seen:false};
    const list=[...(rec(dest).alarms||[])];
    if(prev)list[n]=a;else list.push(a);
    saveActivity(dest,'alarms',list,!prev);finish();
  };
}
function alarmRows(rows){
  return rows.map(a=>{
    const key=entryKey(a.b.id,a.index);
    return `<div class="alarmRow ${a.done?'complete':''}">
      <div><small>12/${28+a.b.day}</small><b>${a.time}</b></div>
      ${btn('editAlarm',a.b.id,`<b>${esc(a.title)}</b><small>${esc(placeAddress(a.b)+' · '+a.b.name)}<br>${a.lead?'提前 '+a.lead+' 分钟':'准时'}${a.note?' · '+esc(a.note):''}</small>`,'orderProduct','编辑提醒 '+a.title,key)}
      ${btn('toggleAlarm',a.b.id,icon(a.done?'CircleCheck':'Circle'),'iconbtn',a.done?'重新启用':'标记完成',key)}</div>`;
  }).join('');
}
function showAlarms(id=''){
  alarmScope=id;
  const rows=schedule().filter(a=>!id||a.b.id===id);
  tripModal('时间提醒',`<div class="alarmBody">
    <div class="tripLocation">${icon('Clock3')}${id?esc(placeLabel(byId[id])):'日本时间 JST · 东京'}</div>
    ${rows.length?alarmRows(rows):zero('还没有时间提醒','给到场、猜拳大会、抽选公布等活动设置提醒。','','Clock3')}
    <small>网页运行时会弹出提示。要在锁屏或关闭网页后收到提醒，请把日历文件导入手机并开启日历通知。</small>
    ${rows.some(a=>!a.done)?btn('calendar',id,icon('CalendarDays')+'导出未完成提醒 (.ics)','link exportICS'):''}
    </div><div class="foot">${id?btn('alarms','','全部提醒','link'):''}${btn('addAlarm',id,icon('Plus')+'添加提醒','primary')}</div>`);
}
function calendarText(rows,now=Date.now()){
  const utc=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const clean=s=>String(s).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[;,]/g,'\\$&');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ComiPath//C109//ZH','CALSCALE:GREGORIAN'];
  for(const a of rows.filter(a=>!a.done)){
    const title=clean(a.title+' · '+a.b.name);
    lines.push('BEGIN:VEVENT','UID:c109-'+a.id+'@comipath.local','DTSTAMP:'+utc(now),
      'DTSTART:'+utc(a.when),'DURATION:PT5M','SUMMARY:'+title,'LOCATION:'+clean('东京 Big Sight · '+placeAddress(a.b)),
      'DESCRIPTION:'+clean('C109 · 日本时间 '+a.time+' '+a.note),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+title,
      'TRIGGER:'+(a.lead?'-':'')+'PT'+a.lead+'M','END:VALARM','END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const enc=new TextEncoder();
  return lines.map(line=>{
    let result='',bytes=0;
    for(const char of line){
      const size=enc.encode(char).length;
      if(bytes+size>75){result+='\r\n ';bytes=1}
      result+=char;bytes+=size;
    }
    return result;
  }).join('\r\n')+'\r\n';
}
function exportCalendar(id){
  const file=new Blob([calendarText(schedule().filter(a=>!id||a.b.id===id))],{type:'text/calendar;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);a.download='C109-活动提醒.ics';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function dueAlarms(now=Date.now()){
  return schedule().filter(a=>!a.done&&!a.seen&&now>=a.due&&now<alarmTime(a.b.day,'00:00')+86400000);
}
function updateBell(){
  const rows=schedule().filter(a=>!a.done);
  $('#bell').innerHTML=icon('Clock3')+(rows.length?'<b>'+rows.length+'</b>':'');
  checkDue();
}
function checkDue(){
  let box=$('#due');if(!box){box=document.createElement('div');box.id='due';box.setAttribute('role','alert');document.body.appendChild(box)}
  const due=dueAlarms();
  box.hidden=!due.length;
  if(!due.length){box.innerHTML='';return}
  const modal=document.activeElement?.closest('dialog[open]')||$('#trip[open]')||$('#small[open]')||
    $('#paperViewer[open]')||$('#viewer[open]')||$('#editor[open]')||$('#taskSheet[open]');
  if(box.parentElement!==(modal||document.body))(modal||document.body).appendChild(box);
  const content=due.map(a=>`<div><b>${a.time} JST · ${esc(a.title)}</b><small>${esc(placeLabel(a.b))} ${esc(a.note)}</small>${btn('seenAlarm',a.b.id,'知道了','link','',entryKey(a.b.id,a.index))}</div>`).join('');
  if(box.innerHTML!==content)box.innerHTML=content;
}
function tripSummary(day){
  const orders=allEntries('orders',day).filter(billable),bill=totals(orders),alarms=schedule(day).filter(a=>!a.done);
  return `<div class="tripOverview">
     <div>${btn('alarms','',icon('Clock3')+'时间提醒 · '+alarms.length,'link')}${alarms.length?alarmRows(alarms.slice(0,3)):'<small>按日本时间提醒到场和活动</small>'}</div>
     <div>${btn('seeOrders',day,icon('ListChecks')+'代购订单 · '+orders.length,'link')}<small>待购 ${totals(orders.filter(o=>o.status==='待购')).qty} 件 · 总计 ${money(bill.sum)}${bill.pending?' + '+bill.pending+' 件待询价':''} · 与自购分开统计</small>${orders.length?'<p>'+esc([...new Set(orders.map(buyerLabel))].join('、'))+'</p>':''}${signShortcut(day)}</div>
  </div>`;
}
function tripAction(act,id,el){
  const n=Number(el.dataset.entry);
  switch(act){
    case 'tripClose':$('#trip').close();break;
    case 'tempAdd':openPlace('temp');break;
    case 'placeEdit':openPlace(rec(id).custom.kind,id);break;
    case 'companyAdd':openPlace('company','',id);break;
    case 'companyBuy':companyBuyForm(id);break;
    case 'companyMore':openPlace('company','','',id);break;
    case 'orderDay':setSharedDay(+id);renderOrders();break;
    case 'seeShopping':orderView='self';setSharedDay(+id);shoppingFilter=shoppingQuery='';go('orders');break;
    case 'seeOrders':orderView='goods';setSharedDay(+id);statusQuery=orderQuery='';go('orders');break;
    case 'seeSigns':orderView='signs';setSharedDay(+id);signFilter=signQuery='';go('orders');break;
    case 'clearShopping':shoppingFilter=shoppingQuery='';renderShopping();break;
    case 'queueView':orderView=id;renderOrders();break;
    case 'renameBuyer':renameBuyerForm(+id);break;
    case 'buyerOnly':{
      const query=id?id+'号':'';
      if(orderView==='signs'){signQuery=query;$('#signSearch').value=query;signResults()}
      else{orderQuery=query;$('#orderSearch').value=query;orderResults()}
      break;
    }
    case 'companyOrder':orderForm('',-1,{kind:'company',code:id,day:businessDay});break;
    case 'circleOrder':{
      const b=circleChoice(id);
      if(!b)return notify('请重新选择社团摊位。');
      if(b.duplicate)orderForm(b.duplicate.id);
      else orderForm('',-1,b);
      break;
    }
    case 'newSelfSign':signForm('self','',id);break;
    case 'newProxySign':signForm('proxy','',id);break;
    case 'editSign':signForm('',id);break;
    case 'addOrder':orderForm(id);break;
    case 'editOrder':orderForm(id,n);break;
    case 'moveUp':case 'moveDown':{
      const list=rec(id).orders,m=n+(act==='moveUp'?-1:1);
      if(!list[m])return;
      [list[m],list[n]]=[list[n],list[m]];persist();orderResults();break;
    }
    case 'alarms':showAlarms(id);break;
    case 'addAlarm':alarmForm(id);break;
    case 'quickName':$('#tripForm').elements.title.value=id;break;
    case 'editAlarm':if(!$('#trip').open)alarmScope='';alarmForm(id,n);break;
    case 'seenAlarm':case 'toggleAlarm':{
      const row=rec(id).alarms[n];
      if(act==='seenAlarm')row.seen=true;
      else{row.done=!row.done;row.seen=row.done}
      saveActivity(id,'alarms',rec(id).alarms);
      if(act==='toggleAlarm'&&$('#trip').open)showAlarms(alarmScope);
      break;
    }
    case 'calendar':exportCalendar(id);break;
    default:editAction(act,id,el);
  }
}
function startActivities(){
  updateBell();
  setInterval(checkDue,15000);
  document.addEventListener('visibilitychange',checkDue);
  document.addEventListener('close',checkDue,true);
  // Dialogs sit above the document. Restore the alert when a sheet opens or replaces its contents.
  if(typeof MutationObserver!=='undefined'){
    const observer=new MutationObserver(changes=>{
      if(changes.some(c=>c.type==='attributes'||Array.from(c.removedNodes).some(n=>n.id==='due')))checkDue();
    });
    for(const dlg of document.querySelectorAll('dialog'))observer.observe(dlg,{attributeFilter:['open'],childList:true});
  }
  document.addEventListener('input',e=>{
    const el=e.target;
    if(el.id==='signSearch'){signQuery=el.value;signResults()}
    if(el.id==='orderSearch'){orderQuery=el.value;orderResults()}
  });
  document.addEventListener('change',e=>{
    const el=e.target,d=el.dataset;
    if(el.id==='signFilter'){signFilter=el.value;signResults()}
    if(d.signKey)updateSignStatus(d.signKey,el.value);
    if(el.id==='statusQuery'){statusQuery=el.value;orderResults()}
    if(el.id==='groupOrders'){groupOrders=el.value;orderResults()}
    if(d.paid!==undefined||d.status!==undefined){
      const order=rec(d.booth).orders[+d.entry];
      if(d.paid!==undefined)order.paid=el.checked;else order.status=el.value;
      persist();refreshData();
    }
  });
}
