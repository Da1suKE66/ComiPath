'use strict';
const freshIds=new Set(UPDATE.added.map(b=>b.id));
const companySource='https://www.comiket.co.jp/info-a/C109/C109kigyou/';
const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11);
const dayChoices=days.map(d=>[d,'Day '+d+' · 12/'+(28+d)+' '+weekdays[d]]);
const hasPoint=b=>!!b&&!!GUIDE.maps[b.hall]&&Number.isFinite(b.x)&&Number.isFinite(b.y);
const placeAddress=b=>b.hall==='待定'?(b.code==='待定'?'位置待定':b.code):b.hall+' '+b.code;
const placeLabel=b=>'D'+b.day+' · '+placeAddress(b)+' · '+b.name;
function account(raw){
  const value=(raw||'').trim().normalize('NFKC').replace(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\//i,'').replace(/^@/,'').split(/[?#/]/)[0];
  return /^[A-Za-z0-9_]{1,15}$/.test(value)?'@'+value:'';
}
function parseDesk(raw,company=false){
  let s=normalize(raw).replace(/^#|^No\.?/i,'');
  if(!s||s==='待定')return {code:'待定'};
  if(company){
    if(!/^\d{3,5}$/.test(s))return null;
    return {...CORPORATE.entries[s],code:s};
  }
  const m=s.match(/^(?:(东[1237]|西[12]|南[12])馆?)?([A-Za-zぁ-んァ-ヺ])(\d{1,2})(ab|[ab])?$/i);
  if(!m)return null;
  const key=m[2]+m[3].padStart(2,'0'),pos=UPDATE.coords[key];
  return {code:key+(m[4]||'').toLowerCase(),hall:pos?.[0]||m[1],x:pos?.[1],y:pos?.[2]};
}
function circleAt(day,code){
  const item=C109_CIRCLES[day+code];
  if(!item)return null;
  const [catalogId,circle,author,handle='']=item;
  return {name:author||circle,circle,handle,catalog:'https://comicmarket-labo.com/c109/circle/'+catalogId+'/'};
}
function customBooth(id,c){
  const corp=c.kind==='company',desk=parseDesk(c.code,corp);
  const {day,hall,code,kind}=c;
  const entry=corp?null:circleAt(day,code);
  const name=entry&&['临时摊位 '+code,'非关注摊位 '+code].includes(c.name)?entry.name:c.name.replace(/^临时摊位 (?=[A-Za-zぁ-んァ-ヺ]\d)/,'非关注摊位 ');
  const circle=c.circle||entry?.circle||'';
  return {id,kind,day,hall,code,name,circle,mode:corp?'企业摊位':'非关注摊位',hint:'',
    artists:[{name,handle:c.xAccount||'',genre:corp?'企业摊位':'非关注摊位',catalog:corp?companySource:entry?.catalog||'',source:corp&&desk?.handle===c.xAccount?desk?.source||'':''}],
    ...(desk?.hall===hall?{x:desk.x,y:desk.y}:{})};
}
function placesFor(records){
  return [...baseRows,...Object.entries(records).filter(([,v])=>v?.custom).map(([id,v])=>customBooth(id,v.custom))];
}
function rebuildPlaces(){
  syncOrderPriorities(plan);hydrateClients(plan);
  all=placesFor(plan);
  byId=Object.fromEntries(all.map(b=>[b.id,b]));
}
function rowBadge(b){
  const tag=b.kind==='temp'?'非关注':b.kind==='company'?'企业':b.mode.includes('帮忙')?'帮忙':b.mode.includes('代售')?'代售':b.mode.includes('委托')?'委托':freshIds.has(b.id)?'新增':'';
  return tag?`<i class="miniTag ${b.kind?'temp':''}">${tag}</i>`:'';
}
function tripModal(title,html){
  const dlg=$('#trip');
  dlg.innerHTML=dialogHead(title,'tripClose')+html;
  if(!dlg.open)dlg.showModal();
  dlg.scrollTop=0;
  return dlg;
}
const ctrl=(label,element,wide=true)=>`<div class="tripField ${wide?'span2':''}"><span>${label}</span>${element}</div>`;
const inputBox=(key,label,value='',hint='',attr='',type='text')=>`<input aria-label="${esc(label)}" class="plain" type="${type}" name="${key}" value="${esc(value)}" placeholder="${esc(hint)}" ${attr}>`;
function tripForm(title,body,submit,remove){
  const dlg=tripModal(title,`<form id="tripForm" autocomplete="off"><div class="tripGrid">${body}<p class="warn span2" role="alert" id="tripError" hidden></p></div>
    <div class="foot">${remove?'<button type="button" class="deleteTrip">'+icon('Trash2')+'删除</button>':''}${btn('tripClose','','取消','outline')}<button class="primary" type="submit">${submit}</button></div></form>`);
  if(remove)$('.deleteTrip',dlg).onclick=remove;
  return $('#tripForm');
}
function tripError(message){const el=$('#tripError');el.textContent=message;el.hidden=false;el.scrollIntoView({block:'nearest'})}
let businessDay=0;
function companyMatches(q){
  return Object.entries(CORPORATE.entries).filter(([n,c])=>
    searchNames(q,[c.hall+n,...companyTerms(n)]));
}
// For an unnumbered booth the supplied name identifies the company until a code is known.
function sameCompany(a,b){
  if(!a||!b||a.kind!=='company'||b.kind!=='company')return false;
  if(a.code!=='待定'&&b.code!=='待定')return a.code===b.code;
  return !!a.name&&!!b.name&&nameKey(a.name).literal===nameKey(b.name).literal;
}
function companyDates(custom){
  return new Set(Object.values(plan).filter(r=>sameCompany(r.custom,custom)).map(r=>r.custom.day));
}
function addCompanyDates(custom,requested){
  const occupied=companyDates(custom),added=[];
  for(const day of days){
    if(!requested.includes(day)||occupied.has(day))continue;
    let key;
    do{key='company-'+uid()}while(Object.hasOwn(plan,key));
    plan[key]={inPlan:true,custom:{...custom,kind:'company',day}};
    added.push(day);
  }
  return added;
}
function companyPicker(){
  return `<fieldset class="datePicker span2"><legend>到访日期（可多选）</legend>
    <button class="link allDates" type="button">全选三天</button>
    <div>${days.map(d=>`<label class="pickDay"><input type="checkbox" name="visitDay" value="${d}" aria-label="Day ${d} · 12/${28+d}">
      <strong>Day ${d}</strong><small>12/${28+d} · ${weekdays[d]}</small><span>已添加</span></label>`).join('')}</div>
    <small class="dateInfo" role="status"></small></fieldset>`;
}
function bindCompanyDates(form,custom){
  const boxes=Array.from(form.querySelectorAll('[name="visitDay"]'));
  const toggle=$('.allDates',form),submit=$('button[type="submit"]',form);
  const choices=()=>boxes.filter(b=>!b.disabled&&b.checked).map(b=>+b.value);
  const marked=new Set();
  let manual=false;
  function showCount(){
    const free=boxes.filter(b=>!b.disabled),count=choices().length;
    submit.disabled=!count;
    toggle.disabled=!free.length;
    toggle.textContent=free.length===count&&count?'取消全选':free.length<3?'选中剩余日期':'全选三天';
    submit.textContent=count?'添加 '+count+' 天':'添加摊位';
    $('.dateInfo',form).textContent=!free.length?'三天均已添加，已有记录不会被覆盖。':
      '每一天单独保存，已有的商品、代购和提醒保持不变。';
  }
  for(const box of boxes)box.onchange=()=>{
    manual=true;
    if(box.checked)marked.add(+box.value);else marked.delete(+box.value);
    showCount();
  };
  toggle.onclick=()=>{
    manual=true;
    const choose=boxes.some(b=>!b.disabled&&!b.checked);
    for(const b of boxes)if(!b.disabled){
      b.checked=choose;
      if(choose)marked.add(+b.value);else marked.delete(+b.value);
    }
    showCount();
  };
  function sync(){
    const locked=companyDates(custom());
    if(!manual){
      marked.clear();
      const first=businessDay&&!locked.has(businessDay)?businessDay:days.find(d=>!locked.has(d));
      if(first)marked.add(first);
    }
    for(const b of boxes){
      b.disabled=locked.has(+b.value);
      b.checked=b.disabled||marked.has(+b.value);
    }
    showCount();
  }
  sync();
  return {choices,sync};
}
function openPlace(kind,id='',preset='',copyFrom=''){
  const corp=kind==='company',before=rec(id).custom,initial=CORPORATE.entries[preset];
  const day=(corp?businessDay:filter.day)||1,rooms=corp?companyHalls:halls;
  const c=before||rec(copyFrom).custom||{day,code:preset,hall:initial?.hall||'',name:initial?.name||'',xAccount:initial?.handle||''};
  const label=corp?'企业摊位':'非关注摊位';
  const multi=corp&&!id;
  const title=copyFrom?'为企业摊位加日期':(id?'修改':'添加')+label;
  const form=tripForm(title,`
    ${corp?'':circleLookup()}
    ${multi?companyPicker():ctrl('参展日期',corp?`<div class="tripLocation">Day ${c.day} · 12/${28+c.day}</div>`:select('参展日期','name="day"',dayChoices,c.day),false)}
    ${ctrl('展馆',select('展馆','name="hall"',rooms.map(h=>[h,h+'馆']),c.hall,'待定'),multi)}
    ${ctrl(corp?'企业摊位号':'摊位号',inputBox('code','摊位号',c.code==='待定'?'':c.code,corp?'输入企业编号':'例如 D2 东1 ア05a 或 ア05a','maxlength="52" autocapitalize="none" spellcheck="false"'))}
    <small class="span2 deskHint" id="deskHint" role="status"></small>
    ${corp?'':'<div class="span2 circleChoices" id="sideChoices" hidden></div>'}
    ${ctrl(corp?'企业名称':'画师 / 社团',inputBox('name',corp?'企业名称':'画师 / 社团',c.name,corp?'企业或品牌名':'也可只填下方 X 账号','maxlength="150"'))}
    ${ctrl('X 账号',inputBox('xAccount','X 账号',c.xAccount,'@账号 或 https://x.com/账号','autocapitalize="none" spellcheck="false" maxlength="250"'))}
    ${corp?'':ctrl('社团名（选填）',inputBox('circle','社团名',c.circle,'','maxlength="120"'))}
    <small class="span2">${id?(corp?'仅修改当天资料。可在摊位任务中点「为企业加日期」安排其他天。':'修改日期会同步调整此摊的代购和提醒。'):'添加后会自动加入到访计划。摊位号可以稍后补填。'}</small>`,id?'保存修改':'添加摊位',id?()=>removePlace(id):null);
  const f=form.elements;
  const companyData=()=>({kind:'company',code:parseDesk(f.code.value,true)?.code||'待定',name:f.name.value.trim()||account(f.xAccount.value)});
  const picker=multi?bindCompanyDates(form,companyData):null;
  if(multi)f.name.oninput=f.xAccount.oninput=picker.sync;
  let guessed=initial||CORPORATE.entries[c.code]||null;
  function suggest(typing){
    const desk=parseDesk(f.code.value,corp);
    if(desk?.hall)f.hall.value=desk.hall;
    if(corp&&typing){
      if(!f.name.value||f.name.value===guessed?.name)f.name.value=desk?.name||'';
      if(!f.xAccount.value||f.xAccount.value===guessed?.handle)f.xAccount.value=desk?.handle||'';
      if(!desk?.hall&&f.hall.value===guessed?.hall)f.hall.value='';
      guessed=desk;
    }
    picker?.sync();
    $('#deskHint').textContent=!desk?'请检查编号格式。':desk.code==='待定'?(corp?'输入官方编号后会自动填入企业名称及展馆。':'输入摊位号后自动匹配展馆，大小写对应不同区域。'):
      Number.isFinite(desk.x)?'已定位 · '+desk.hall+'馆 '+desk.code+(desk.name?' · '+desk.name:''):'未在配置图中匹配到该编号，可保留文字记录。';
  }
  const checkCircle=corp?null:bindCircleFields(form,id);
  if(corp){f.code.oninput=()=>suggest(true);suggest(false)}
  form.onsubmit=e=>{
    e.preventDefault();
    const desk=corp?parseDesk(f.code.value,true):checkCircle();
    if(desk?.error)return tripError(desk.error);
    const xAccount=account(f.xAccount.value),name=f.name.value.trim()||xAccount,day=corp?c.day:desk.day;
    if(f.xAccount.value.trim()&&!xAccount)return tripError('请填写有效的 X 账号或个人主页地址。');
    if(!name)return tripError('请填写名称或 X 账号。');
    if(!desk)return tripError('请检查摊位号，位置未知时可以留空。');
    const hall=desk.hall&&desk.hall!=='待定'?desk.hall:f.hall.value||'待定',code=desk.code;
    const custom={kind,name,day,hall,code,xAccount,circle:f.circle?.value.trim()||''};
    if(multi){
      const added=addCompanyDates(custom,picker.choices());
      if(!added.length){picker.sync();return tripError('请选择尚未添加的日期。')}
      persist();$('#trip').close();
      if(businessDay&&!added.includes(businessDay))setSharedDay(added.length===1?added[0]:0);
      refreshData();
      notify('已添加 '+added.map(d=>'Day '+d).join('、'));
      return;
    }
    const duplicate=all.find(b=>b.id!==id&&b.day===day&&(corp?sameCompany(b,custom):
      b.kind!=='company'&&code==='待定'&&((b.code==='待定'&&b.name===name)||
        (xAccount&&b.artists.some(a=>a.handle?.toLowerCase()===xAccount.toLowerCase())))));
    if(duplicate)return tripError('已有相同摊位「'+duplicate.name+'」，请到该摊位记录商品或活动。');
    const key=id||kind+'-'+uid();
    const value={...rec(key),custom};if(!id)value.inPlan=true;
    if(before&&before.day!==day){
      delete value.routeIndex;
      for(const a of value.alarms||[])a.seen=false;
      for(const s of plan.$signatures||[])if(s.boothId===id)s.day=day;
    }
    if(value.prio==='首摊'&&all.some(b=>b.id!==key&&b.day===day&&rec(b.id).prio==='首摊'))value.prio='次摊';
    plan[key]=value;
    persist();$('#trip').close();
    if(id&&edit?.id===id){if(edit.fields.prio.value==='首摊'&&value.prio==='次摊')edit.fields.prio.value='次摊';updateProfile(byId[id])}
    if(!id){
      refreshData();showTasks(key);
    }else{
      refreshData();
    }
    updateBell();notify(id?'已修改摊位':'已加入 Day '+day+' 到访计划');
  };
}
function removePlace(id){
  const r=rec(id);
  if(!r.custom||!confirm('删除 Day '+r.custom.day+'「'+r.custom.name+'」及当天的商品、图片、代购单、随单签名和时间提醒？单独登记的签名会保留。'))return;
  if(edit?.id===id)finishEdit();
  $('#trip').close();
  for(const s of plan.$signatures||[])if(s.boothId===id){
    s.signer=s.signer||byId[id].name;s.meeting=s.meeting||placeAddress(byId[id]);s.boothId='';
  }
  delete plan[id];
  if(floor.id===id)floor.id='';
  persist();refreshData();
  if(localOK&&r.photos?.length)photoTx('readwrite',s=>{for(const p of r.photos)s.delete(p.key)}).catch(()=>{});
  notify('已删除摊位');
}
function addCompanyPurchase(key,day,good){
  const booth=byId[key],desk=CORPORATE.entries[key];
  if(!days.includes(day))return null;
  let id=key,custom;
  if(booth){
    if(booth.kind!=='company'||booth.day!==day)return null;
  }else{
    if(!desk)return null;
    // Resolve again on save so a self purchase and a proxy order share this day.
    const [target]=orderTargets({code:key,hall:desk.hall,kind:'company',desk},day);
    custom=target.custom;
    id=custom?'company-'+uid():target.id;
  }
  const r=rec(id);
  const message=savePlan(id,{...r,custom:custom||r.custom,inPlan:true,goods:[...(r.goods||[]),good]});
  return {id,message};
}
function companyBuyForm(key){
  const b=byId[key],c=b||CORPORATE.entries[key];
  if(!c)return;
  const form=tripForm('添加企业自购',
    `<div class="tripLocation span2">${icon('Building2')}${esc(c.hall+' '+(b?b.code:key)+' · '+c.name)}</div>`+
    ctrl('购买日期',b?`<div class="tripLocation">Day ${b.day} · 12/${28+b.day}</div>`:
      select('购买日期','name="buyDay" required',dayChoices,businessDay,'请选择日期'),false)+
    ctrl('种类',select('自购种类','name="buyType"',types,'其他'),false)+
    ctrl('商品名称',inputBox('buyName','自购商品名称','','例如 限定套装 A','required maxlength="150"'))+
    ctrl('数量',inputBox('buyQty','自购数量',1,'','min="1" max="9999" step="1" required inputmode="numeric"','number'),false)+
    ctrl('单价（日元）',inputBox('buyPrice','自购单价','','待询价','min="0" max="999999999" step="1" inputmode="numeric"','number'),false)+
    ctrl('备注（选填）',inputBox('buyNote','自购备注','','款式、尺寸、限购等'))+
    '<small class="span2">保存后加入自购清单和当天的到访计划。已有的自购、代购及其他日期保持不变。</small>',
    '加入购物清单');
  const f=form.elements;
  form.onsubmit=e=>{
    e.preventDefault();
    const day=b?.day||+f.buyDay.value,name=f.buyName.value.trim();
    if(!name)return tripError('请填写商品名称。');
    const result=addCompanyPurchase(key,day,{type:f.buyType.value,name,qty:+f.buyQty.value,
      price:f.buyPrice.value===''?'':+f.buyPrice.value,note:f.buyNote.value.trim(),bought:false});
    if(!result)return tripError('请核对日期和摊位，重新选择后再保存。');
    if(businessDay&&businessDay!==day)setSharedDay(day);
    $('#trip').close();refreshData();notify(result.message||'已加入 Day '+day+' 自购清单 · '+name);
  };
}
