'use strict';
const signStates=['待签','已签','未签成'];
let orderView='self',signFilter='',signQuery='';
function signFields(s={}){
  return ctrl('签名人',inputBox('signer','签名人',s.signer,'画师名，绑定摊位后可留空','maxlength="150"'))+
    ctrl('题名 / To 签',inputBox('inscription','题名',s.inscription,'想让对方写的名字、敬称等','maxlength="150"'))+
    ctrl('约定时间（选填）',inputBox('signTime','约定时间',s.time,'','','time'),false)+
    ctrl('签名进度',select('签名进度','name="signStatus"',signStates,s.status),false)+
    ctrl('签名备注',inputBox('signNote','签名备注',s.note,'例如 自带色纸，蓝色签字笔','maxlength="500"'));
}
function readSignFields(f){
  return {time:f.signTime.value,signer:f.signer.value.trim(),inscription:f.inscription.value.trim(),note:f.signNote.value.trim(),status:f.signStatus.value};
}
function orderSignature(o){
  return `<div class="signOption span2"><label class="tick"><input type="checkbox" name="needSign" ${o?.signature?'checked':''}>需要签名 <small>同步到代购签名</small></label>
    <div class="signInputs" ${o?.signature?'':'hidden'}>${signFields(o?.signature)}</div></div>`;
}
function signRows(day=0){
  const rows=(plan.$signatures||[]).map(s=>{
    const b=byId[s.boothId];
    return {...s,b,day:b?.day||s.day,key:'s-'+s.id};
  });
  for(const o of allEntries('orders')){
    if(!o.signature||!billable(o))continue;
    rows.push({...o.signature,key:'o-'+o.id,linked:true,orderId:o.id,owner:'proxy',b:o.b,day:o.b.day,
      customer:o.customer,customerNo:o.customerNo,product:o.product,qty:o.qty});
  }
  return rows.filter(s=>!day||s.day===day).sort((a,b)=>a.day-b.day||signStates.indexOf(a.status)-signStates.indexOf(b.status)||
    (a.time||'24:00').localeCompare(b.time||'24:00')||
    (a.customerNo||0)-(b.customerNo||0));
}
function signRef(row){
  return row.linked?rec(row.b.id).orders.find(o=>o.id===row.orderId)?.signature:
    plan.$signatures?.find(s=>s.id===row.id);
}
function updateSignStatus(key,value){
  const row=signRows().find(s=>s.key===key),s=row&&signRef(row);
  if(!s||!signStates.includes(value))return;
  s.status=value;persist();refreshData();
}
function dropSignature(row){
  if(row.linked){
    const order=rec(row.b.id).orders.find(o=>o.id===row.orderId);
    if(order)delete order.signature;
  }else plan.$signatures=plan.$signatures.filter(s=>s.id!==row.id);
}
function signForm(owner='self',key='',boothId=''){
  const prev=key&&signRows().find(s=>s.key===key);
  if(key&&!prev)return;
  const linked=prev?.linked,proxy=(prev?.owner||owner)==='proxy';
  const b=prev?.b||byId[boothId],day=b?.day||prev?.day||orderDay||1;
  const finish=msg=>{
    $('#trip').close();
    if(edit&&byId[edit.id])updateProfile(byId[edit.id]);
    refreshData();notify(msg);
  };
  const head=(prev?'编辑':'添加')+(proxy?'代购签名':'我的私签');
  const fixed=linked?`<div class="tripLocation span2">${esc(buyerLabel(prev))} · ${esc(prev.product)} × ${prev.qty}<br>${esc(placeLabel(b))}</div>`:'';
  const form=tripForm(head,(linked?fixed:
    (proxy?buyerFields(prev||(page==='orders'&&orderView==='signs'?selectedBuyer(signQuery):null)):'')+
    ctrl('签名日期',select('签名日期','name="signDay"',dayChoices,day))+
    ctrl('关联摊位（可选）',select('关联摊位','name="signBooth"',[],'','私下约见 / 不关联摊位'))+
    ctrl('见面地点（选填）',inputBox('meeting','见面地点',prev?.meeting,'例如 南馆出口或约定地点','maxlength="160"'))+
    ctrl('待签物品（选填）',inputBox('product','待签物品',prev?.product,'例如 新刊、色纸、签名板','maxlength="150"'),false)+
    ctrl('数量',inputBox('qty','签名数量',prev?.qty||1,'','min="1" max="9999" required inputmode="numeric"','number'),false))+
    signFields(prev||{})+
    '<small class="span2">'+(linked?'关联订单的商品、数量、摊位和委托编号跟随原订单。':'签名不重复计入购物预算。约定时间按日本时间记录，需要提醒时请在摊位添加。')+'</small>',
    '保存签名',prev?()=>{
      if(!confirm(linked?'只移除签名要求，保留原代购单？':'删除这条签名记录？'))return;
      dropSignature(prev);persist();finish('已移除签名记录');
    }:null);
  const f=form.elements;
  if(!linked){
    if(proxy)bindBuyer(f,prev?.id);
    function chooseBooth(){
      const list=all.filter(a=>a.day===+f.signDay.value).sort((a,c)=>Number(!!rec(c.id).inPlan)-Number(!!rec(a.id).inPlan));
      f.signBooth.innerHTML=options(list.map(a=>[a.id,placeAddress(a)+' · '+a.name]),b?.id,'私下约见 / 不关联摊位');
    }
    f.signDay.onchange=chooseBooth;chooseBooth();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const data=readSignFields(f);
    if(linked){
      const ref=signRef(prev);
      if(!ref)return tripError('原订单已变化，请重新打开签名任务。');
      Object.assign(ref,data);
    }else{
      const at=byId[f.signBooth.value],product=f.product.value.trim()||'签名';
      const buyer=proxy?buyerData(f.customerNo.value,f.customer.value,prev?.id):{};
      if(buyer.error)return tripError(buyer.error);
      if(!data.signer&&!at)return tripError('私下约见请填签名人，或选择关联摊位。');
      const s={...data,...buyer,id:prev?.id||uid(),owner:proxy?'proxy':'self',product,qty:+f.qty.value,
        day:+f.signDay.value,meeting:f.meeting.value.trim(),boothId:at?.id||''};
      if(prev){
        const index=plan.$signatures.findIndex(a=>a.id===s.id);
        if(index<0)return tripError('签名记录已变化，请重新打开。');
        plan.$signatures[index]=s;
      }else (plan.$signatures??=[]).push(s);
      if(at){
        plan[at.id]={...rec(at.id),inPlan:true};
        if(edit?.id===at.id)edit.fields.inPlan.checked=true;
      }
      if(page==='orders'&&orderDay&&s.day!==orderDay)setSharedDay(s.day);
    }
    signFilter=signQuery='';persist();finish('已保存签名任务');
  };
}
function signLabel(s){return s.signer||s.b?.name||'签名'}
function signShortcut(day){
  const pending=signRows(day).filter(s=>s.status==='待签');
  const n=pending.filter(s=>s.owner==='proxy').length;
  return btn('seeSigns',day,icon('PencilLine')+'签名任务 · 代购 '+n+' / 私签 '+(pending.length-n),'link signShortcut');
}
function signProfile(b){
  const tasks=signRows(b.day).filter(s=>s.b?.id===b.id);
  return `<div class="signAtBooth">${btn('newSelfSign',b.id,icon('Plus')+'我的私签','link')}${btn('newProxySign',b.id,icon('Plus')+'代购签名','link')}</div>`+
    tasks.map(s=>btn('editSign',s.key,`<span>${s.owner==='proxy'?esc(buyerLabel(s)):'我的私签'} · ${esc(s.product)}</span><small>${s.status}</small>`,'profileOrder')).join('');
}
function queueTabs(){
  const pending=signRows(orderDay).filter(s=>s.status==='待签').length;
  const tabs=[['self','ShoppingBag','自购清单'],['goods','ListChecks','代购订单'],['signs','PencilLine','签名任务']];
  return '<div class="queueTabs shoppingTabs" role="group" aria-label="购物分类">'+tabs.map(([id,glyph,label])=>{
    const badge=id==='signs'&&pending?'<b title="待签 '+pending+' 项">'+pending+'</b>':'';
    return btn('queueView',id,icon(glyph)+label+badge,orderView===id?'current':'',
      badge?label+' · 待签 '+pending+' 项':label,`aria-pressed="${orderView===id}"`);
  }).join('')+'</div>';
}
function renderSignList(){
  $('#screen').innerHTML=titleRow('购物',0,dayTabs(orderDay,'orderDay'))+queueTabs()+`
    <div class="signTools">${searchbox('signSearch',signQuery,'搜索编号、签名人、物品或地点')}
    ${select('筛选签名进度','id="signFilter"',signStates,signFilter,'全部进度')}</div>
    <div id="clientNosBar"></div><div id="signResults"></div>`;
  signResults();
}
function signResults(){
  const n=numberQuery(signQuery);
  const eligible=signRows(orderDay).filter(s=>!signFilter||s.status===signFilter);
  renderClientFilters(signQuery,eligible);
  const rows=eligible.filter(s=>n?s.customerNo===n:
    searchNames(signQuery,[s.customer,s.product,s.inscription,s.note,s.signer,s.meeting,s.b&&placeLabel(s.b)]));
  $('#count').textContent=rows.length;
  $('#signResults').innerHTML=['proxy','self'].map(owner=>{
    const list=rows.filter(s=>s.owner===owner),proxy=owner==='proxy';
    return `<section class="panel tripPanel signGroup"><div class="tripTitle"><h3>${icon(proxy?'ListChecks':'PencilLine')}${proxy?'代购签名':'我的私签'}<small>${list.filter(s=>s.status==='待签').length} 待签</small></h3>
      ${btn(proxy?'newProxySign':'newSelfSign','',icon('Plus')+(proxy?'添加代购签名':'添加私签'),'primary')}</div>
      ${list.map(s=>{
        const at=s.b?placeAddress(s.b)+' · '+s.b.name:'';
        const detail=[s.time,at,s.meeting,s.note].filter(Boolean).join(' · ');
        return `<div class="signLine">
          <div class="signDay"><b class="dayflag d${s.day}">DAY ${s.day}</b><small>12/${28+s.day}</small></div>
          ${btn('editSign',s.key,`<b>${proxy?'<em class="noBadge">'+s.customerNo+'号</em> ':''}${esc(signLabel(s))} · ${esc(s.product)} × ${s.qty}</b>
            ${s.inscription?'<span class="inscription">To '+esc(s.inscription)+'</span>':''}
            <small>${esc([proxy?buyerName(s):'',s.linked?'关联订单':'',detail].filter(Boolean).join(' · '))}</small>`,'orderProduct','编辑签名 '+s.product)}
          <div class="signActions">${select('签名进度 '+s.product,`data-sign-key="${esc(s.key)}"`,signStates,s.status,'','orderState state'+signStates.indexOf(s.status))}
          ${hasPoint(s.b)?btn('locate',s.b.id,icon('MapPin'),'iconbtn','定位 '+s.b.name):''}
          ${s.b?btn('tasks',s.b.id,icon('ListChecks'),'iconbtn','摊位任务 · '+s.b.name):''}
          ${btn('editSign',s.key,icon('Pencil'),'iconbtn','修改签名 '+s.product)}</div>
        </div>`;
      }).join('')||`<p class="dirEmpty">${signQuery||signFilter?'当前筛选下没有记录。':proxy?'代购单勾选「需要签名」后会出现在这里，也可以单独添加。':'可记录私下找画师签名的时间安排与地点，无需绑定摊位。'}</p>`}
    </section>`;
  }).join('');
}
