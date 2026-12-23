'use strict';

function pickPlan(id){
  const b=byId[id],r=rec(id);
  if(!b)return;
  showSmall(dialogHead('安排到访')+`<form id="planPicker">
    <div class="planBody">
      <strong>${esc(placeLabel(b))}</strong>
      <label class="tick"><input name="inPlan" type="checkbox" ${r.inPlan?'checked':''}>加入 Day ${b.day} 行程</label>
      ${planControls(r)}
      <small id="planHint"></small>
      <small>取消到访会移除排位。商品、代购、签名和提醒都会保留。</small>
    </div><div class="foot">${btn('closeSmall','','取消','outline')}<button type="submit" class="primary">保存安排</button></div>
  </form>`);
  const form=$('#planPicker'),f=form.elements;
  const hint=()=>{
    const other=f.prio.value==='首摊'&&planned(b.day).find(x=>x.id!==id&&rec(x.id).prio==='首摊');
    $('#planHint').textContent=other?'原首摊「'+other.name+'」将移至次摊。':!f.inPlan.checked?'':f.prio.value||f.importance.value||f.visitTime.value||f.prioritizeOrder?.checked||r.routeIndex?'首摊固定在第一站，其他站保留手动排序。':'可以先加入行程，稍后在「待安排」中排顺序。';
  };
  form.onchange=e=>{
    if(e.target===f.inPlan&&!f.inPlan.checked)clearPlanFields(f);
    else if(e.target.type==='checkbox'?e.target.checked:e.target.value)f.inPlan.checked=true;
    hint();
  };
  hint();
  form.onsubmit=e=>{
    e.preventDefault();
    const next=applyPlanFields({...rec(id)},f),msg=savePlan(id,next);
    $('#small').close();refreshData();notify(msg||(next.inPlan?'已保存 Day '+b.day+' 行程安排':'已移出行程，保留商品和任务'));
  };
}
function togglePlan(id){
  if(!byId[id])return;
  const r=rec(id);
  if(r.inPlan&&(r.prio||r.routeIndex||boothProgress(byId[id]).total)){pickPlan(id);return}
  const message=savePlan(id,{...r,inPlan:!r.inPlan});
  refreshData();
  notify(message||(r.inPlan?'已移出行程':'已加入 Day '+byId[id].day+' 行程'));
}
function changePurchased(el){
  const d=el.dataset,id=d.bought??d.boughtQty,r=rec(id);
  const item=d.key.startsWith('g')?r.goods?.[+d.key.slice(1)]:r[d.key+'Item'];
  if(!item)return;
  if(d.boughtQty!==undefined&&(el.value===''||!el.validity.valid)){
    el.value=boughtQty(item);notify('请输入 0 到 '+item.qty+' 之间的整数');return;
  }
  setBoughtQty(item,d.bought!==undefined?(el.checked?item.qty:0):+el.value);
  persist();refreshData();
}
function showTasks(id){
  const dlg=$('#taskSheet');
  if(!byId[id])return;
  dlg.dataset.id=id;
  renderTasks();dlg.showModal();dlg.scrollTop=0;
}
function renderTasks(){
  const dlg=$('#taskSheet'),id=dlg.dataset.id,b=byId[id];
  if(!b){if(dlg.open)dlg.close();return}
  const r=rec(id),progress=boothProgress(b),pos=dlg.scrollTop;
  const section=(title,action,content)=>`<section><h3>${title}<span>${action}</span></h3>${content}</section>`;
  const list=items(r);
  const my=list.map(i=>{
    const num=boughtQty(i),attr=`data-key="${i.key}"`;
    return `<div class="taskLine">
      <label class="tick"><input type="checkbox" data-bought="${id}" ${attr} ${i.bought?'checked':''} aria-label="${esc(i.name)} 已购"><span>${esc(i.name)} × ${i.qty}<small>${known(i.price)?money(i.qty*i.price):'待询价'} ${esc(i.note||'')}</small></span></label>
      ${i.qty>1?`<label class="partial">已购 <input type="number" min="0" max="${i.qty}" step="1" data-bought-qty="${id}" ${attr} aria-label="${esc(i.name)} 已购数量" inputmode="numeric" value="${num}"></label>`:''}
    </div>`;
  }).join('');
  const orders=(r.orders||[]).map((o,i)=>{
    const attr=entryKey(id,i);
    return `<div class="taskLine">
      ${btn('editOrder',id,`<b>${esc(o.product)} × ${o.qty}</b><small>${esc(buyerLabel(o))} · ${known(o.price)?money(o.price*o.qty):'待询价'} ${esc(o.note||'')}</small>`,'taskText','编辑代购单 '+o.product,attr)}
      <div class="taskStatus">${select('代购进度 '+o.product,attr+' data-status',orderStates,o.status)}
        <label class="tick"><input type="checkbox" data-paid ${attr} ${o.paid?'checked':''}>已收款</label></div>
      </div>`;
  }).join('');
  const signs=signRows(b.day).filter(s=>s.b?.id===id).map(s=>`<div class="taskLine">
    ${btn('editSign',s.key,`<b>${esc([s.time,s.product].filter(Boolean).join(' · '))} × ${s.qty}</b><small>${esc([s.owner==='proxy'?buyerLabel(s):'我的私签',s.inscription&&'To '+s.inscription,s.signer,s.meeting,s.note].filter(Boolean).join(' · '))}</small>`,'taskText','编辑签名 '+s.product)}
    ${select('签名进度 '+s.product,'data-sign-key="'+s.key+'"',signStates,s.status)}</div>`).join('');
  const alarms=schedule(b.day).filter(a=>a.b.id===id);
  const sum=totals(list);
  const place=hasPoint(b)?btn('locate',id,icon('MapPin')+esc(placeAddress(b)),'link'):esc(placeAddress(b));
  dlg.innerHTML=dialogHead('摊位任务','closeTasks')+`<div class="taskBody">
    <div class="taskName"><div><small>Day ${b.day} · ${place}</small><strong>${esc(b.name)}</strong></div>${markButtons(b)}</div>
    <div class="taskActions">${planToggle(b)}${priority(b)}${planTags(b)}
      ${r.inPlan?`<label class="tick"><input type="checkbox" data-visit="${id}" ${r.done?'checked':''}>已到访</label>`:''}
    </div>
    ${b.kind==='company'&&companyDates(b).size<3?btn('companyMore',id,icon('CalendarDays')+'为企业加日期','link'):''}
    ${r.note?`<p class="taskNote">${esc(r.note)}</p>`:''}
    ${r.photos?.length?btn('edit',id,icon('Images')+'查看摊位图片 · '+r.photos.length,'link','查看图片','data-focus="'+(r.photos.some(p=>p.kind==='paper')?'paper':'note')+'"'):''}
    <div class="taskSummary">${progress.total?['待购 '+(progress.mine+progress.proxy)+' 件','待签 '+progress.signs+' 项','活动 '+progress.alarms+' 项'].join('　'):'暂无待办'}${!r.inPlan&&progress.total?'<small>尚未加入行程，商品和任务已保留</small>':''}</div>
    ${section('自购'+(list.length?' · '+money(sum.sum)+(sum.pending?' + 待询价':''):''),btn('edit',id,'编辑商品','link','','data-focus="paper"')+(b.kind==='company'?btn('companyBuy',id,'＋ 自购','link'):btn('edit',id,'＋ 谷子','link','','data-focus="add"')),my)}
    ${section('代购',btn('addOrder',id,'＋ 代购单','link'),orders)}
    ${section('签名',btn('newSelfSign',id,'＋ 私签','link')+btn('newProxySign',id,'＋ 代签','link'),signs)}
    ${section('活动 · 日本时间',btn('alarms',id,'管理提醒','link')+btn('addAlarm',id,'＋ 活动','link'),alarmRows(alarms))}
  </div><div class="foot">${btn('edit',id,icon('SquarePen')+'编辑摊位','outline')}${btn('closeTasks','','返回','primary')}</div>`;
  dlg.scrollTop=pos;
  for(const el of dlg.querySelectorAll('[data-bought]')){
    const i=list.find(x=>x.key===el.dataset.key);
    el.indeterminate=!!boughtQty(i)&&!i.bought;
  }
}
