'use strict';
const halls=Object.keys(GUIDE.maps),companyHalls=['西3','西4','南3','南4'];
Object.assign(GUIDE.maps,CORPORATE.maps);
const allHalls=[...halls,...companyHalls];
const baseRows=[...GUIDE.booths,...UPDATE.added].sort((a,b)=>a.day-b.day||halls.indexOf(a.hall)-halls.indexOf(b.hall)||a.code.localeCompare(b.code,'ja'));
const fixedRows=new Map(baseRows.map(b=>[b.id,b]));
let all=[...baseRows],byId=Object.fromEntries(fixedRows);
const days = [1,2,3], weekdays = ['', '周二', '周三', '周四'];
const proxyPriority='代购单';
const priorities = ['首摊','次摊','早鸟','午前','必去',proxyPriority,'选去','可去'];
const priorityClass=p=>'priority p'+(priorities.indexOf(p)+1);
const billable=o=>!['缺货','取消'].includes(o.status);
// A false override remembers a deliberate "未设置" until this batch of orders is gone.
function syncOrderPriorities(records){
  for(const [id,r] of Object.entries(records)){
    if(id==='$signatures')continue;
    if(!r.orders?.some(billable)){
      if(r.autoOrderPrio&&r.prio===proxyPriority){r.prio='';delete r.routeIndex}
      delete r.autoOrderPrio;
    }else if(!r.prio&&r.autoOrderPrio!==false){
      r.prio=proxyPriority;r.autoOrderPrio=true;r.inPlan=true;
    }else if(r.prio&&r.prio!==proxyPriority)delete r.autoOrderPrio;
    if(!r.inPlan)delete r.routeIndex;
  }
}
function setManualPriority(r,prio){
  r.prio=prio;r.autoOrderPrio=false;
  if(prio)r.inPlan=true;else delete r.routeIndex;
  return r;
}
const types = ['色纸','挂画','立牌','挂件','抱枕','帆布画','其他纸类/布类','其他亚克力','其他'];
const randomPaper='赌迷你色纸',oldPaperName='随机色纸抽选';
const ways = ['抽选','拍卖','逆拍卖','先着',randomPaper,'直售','套装','预约'], states = ['待确认','有','无'];
const paperProduct=name=>name.replaceAll(oldPaperName,randomPaper);
const products = {paper:'色纸',fresh:'新刊',old:'旧刊',set:'SET'};
const storageKey = GUIDE.demo ? 'comipath.demo.v1' : 'comipath.c109.v1';
const jsonVersion=5;
const emptyMarks=()=>({liked:false,bookmarked:false,inPlan:false});
const emptyFilter = ()=>({day:0,hall:'',kind:'',prio:'',paper:'',books:'',way:'',type:'',q:'',...emptyMarks(),photo:false,notes:false,source:''});
let filter=emptyFilter(), grouping='day', page='list', listMode='table';
let plan={}, localOK=true, noticeClock;
// Before v5 a star also controlled the visit plan. Consume it once, including
// in a pending local draft that must be written before the file can be read.
function upgradeRecords(records){
  for(const [id,r] of Object.entries(records)){
    if(id!=='$signatures'){
      if(Object.hasOwn(r,'star')){
        r.liked??=r.star;
        r.inPlan??=r.star;
        delete r.star;
      }
      r.liked??=false;r.bookmarked??=false;r.inPlan??=false;
      if(r.way===oldPaperName)r.way=randomPaper;
    }
    for(const o of (id==='$signatures'?r:r.orders||[])){
      if(typeof o.product==='string')o.product=paperProduct(o.product);
    }
  }
  return records;
}
try {plan=upgradeRecords(JSON.parse(localStorage.getItem(storageKey))||{});} catch {localOK=false}
const $ = (selector,el=document)=>el.querySelector(selector);
const esc = value => String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const icon = key => GLYPHS[key]||'';
const rec = id=>plan[id]||{};
const money = n=>n===''||n==null?'待询价':'¥'+Number(n).toLocaleString('en-US');
const known = n=>n!==''&&n!=null;
const selected = (a,b)=>String(a)===String(b)?' selected':'';
const btn=(act,id,body,cls='',hint='',other='')=>`<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}" ${hint?`title="${esc(hint)}" aria-label="${esc(hint)}"`:''} ${other}>${body}</button>`;
function options(items,val,placeholder){
  return (placeholder?`<option value="">${esc(placeholder)}</option>`:'')+items.map(x=>{
    const [k,label]=Array.isArray(x)?x:[x,x];
    return `<option value="${esc(k)}"${selected(k,val)}>${esc(label)}</option>`;
  }).join('');
}
function select(label,attr,items,val,placeholder,cls='',ic=''){
  return `<label class="pick ${cls}">${icon(ic)}<select aria-label="${esc(label)}" ${attr}>${options(items,val,placeholder)}</select>${icon('ChevronDown')}</label>`;
}
function notify(msg){
  clearTimeout(noticeClock);
  const n=$('#notice');n.textContent=msg;n.classList.add('show');
  noticeClock=setTimeout(()=>n.classList.remove('show'),2900);
}
function persist(){
  rebuildPlaces();
  try {localStorage.setItem(storageKey,JSON.stringify(plan));localOK=true}
  catch{localOK=false}
  writeJSON();
  syncLabel();
  return localOK;
}
function syncLabel(){
  const {handle,error,busy,blocked,dirty,target}=jsonSync;
  const warning=error||(!localOK&&!handle);
  $('#sync').innerHTML=icon(warning?'TriangleAlert':handle&&!busy?'CircleCheck':'HardDrive')+
    (blocked==='permission'?'JSON 待授权':error?'JSON 待处理':busy?'JSON 保存中':dirty?'JSON 待写入':handle?'JSON 已保存':'本地 JSON');
  $('#sync').title=error||('自动保存到 '+(target?.name||jsonName));
  $('#sync').classList.toggle('warn',!!warning);
  $('#sync').classList.toggle('linked',!!handle&&!warning);
}
function savePlan(id,value){
  let changed='';
  if(value.inPlan&&value.prio==='首摊'){
    const prev=all.find(b=>b.id!==id&&b.day===byId[id].day&&rec(b.id).inPlan&&rec(b.id).prio==='首摊');
    if(prev){plan[prev.id]={...rec(prev.id),prio:'次摊'};changed=prev.name+' 已移至次摊'}
  }
  plan[id]=value;
  if(!persist())return jsonSync.handle?'浏览器暂存不可用，请核对 JSON 保存状态':'浏览器无法暂存，请及时下载 JSON';
  return changed;
}
function items(r){
  const list=[];
  for (const [key,name] of Object.entries(products)){
    if((key==='paper'?r.paper:r.books)!=='有')continue;
    const item=r[key+'Item'];
    if(item?.qty>0){
      const lottery=key==='paper'&&r.way===randomPaper;
      list.push({...item,key,name:lottery?randomPaper:name,draw:lottery,note:lottery?money(item.price)+' / 抽 · 大当り '+(r.jackpot||'直笔色纸'):key==='paper'?r.way:''});
    }
  }
  for (const [i,item] of (r.goods||[]).entries()){
    if(item.qty>0)list.push({...item,key:'g'+i,name:item.name||item.type});
  }
  return list;
}
function totals(lines){
  return lines.reduce((a,i)=>{a.qty+=i.qty;if(known(i.price))a.sum+=i.qty*i.price;else a.pending+=i.qty;return a},
    {qty:0,sum:0,pending:0});
}
const rank=b=>{const p=priorities.indexOf(rec(b.id).prio);return p<0?99:p};
const visitOrder=(a,b)=>a.day-b.day||rank(a)-rank(b);
function planned(day){
  return all.filter(b=>(!day||b.day===day)&&rec(b.id).inPlan).sort(visitOrder);
}
function shoppingOrder(a,b){
  const pos=b=>rec(b.id).prio==='首摊'?0:rec(b.id).routeIndex||Number.MAX_SAFE_INTEGER;
  return a.day-b.day||pos(a)-pos(b)||visitOrder(a,b);
}
function shoppingLines(day=0){
  // A purchase is independent of travel plans, regardless of booth type.
  return all.filter(b=>!day||b.day===day)
    .sort(shoppingOrder).flatMap(b=>items(rec(b.id)).map(i=>({...i,b})));
}
function normalize(s){return String(s||'').normalize('NFKC').replace(/[\s\-‐－·]/g,'').replace(/東/g,'东');}
function matches(b,q){
  const query=normalize(q);
  if(!query)return true;
  if(/^(?:东[1237]|西[12]|南[12])?[a-zA-Zア-ンあ-ん]\d{1,2}(?:ab|a|b)?$/.test(query)){
    return (b.hall+b.code).includes(query);
  }
  const r=rec(b.id);
  if((b.hall+b.code).includes(query))return true;
  return searchNames(q,[b.name,b.circle,...b.artists.flatMap(a=>[a.name,a.handle,a.genre]),r.note,
    ...(r.goods||[]).flatMap(g=>[g.name,g.type,g.note]),...(r.orders||[]).map(o=>o.product),...items(r).map(i=>i.name),...(b.kind==='company'?companyTerms(b.code):[])]);
}
function filtered(){
  const f=filter;
  const address=f.q&&typeof orderAddress==='function'&&orderAddress(f.q);
  return all.filter(b=>{
    const r=rec(b.id);
    return (!f.kind||(f.kind==='company')===(b.kind==='company'))&&(!f.source||(f.source==='temp'?b.kind==='temp':f.source==='followed'?!b.kind:freshIds.has(b.id)))&&(!f.day||b.day===f.day)&&(!f.hall||b.hall===f.hall)&&matchesMarks(r,f)
      &&(!f.prio||planFacets(r).includes(f.prio))&&(!f.paper||f.paper===(r.paper||'待确认'))
      &&(!f.books||f.books===(r.books||'待确认'))&&(!f.way||r.paper==='有'&&f.way===r.way)
      &&(!f.type||(r.goods||[]).some(i=>i.type===f.type)||(f.type==='色纸'&&r.paper==='有'))
      &&(!f.photo||r.photos?.length)&&(!f.notes||r.note?.trim())&&(address&&!address.error?(!address.day||b.day===address.day)&&(b.kind==='company')===(address.kind==='company')&&
        (b.code.startsWith(address.code)||b.kind!=='company'&&b.code.endsWith('ab')&&b.code.slice(0,3)===address.code.slice(0,3)):matches(b,f.q));
  });
}
function priority(b){
  const p=rec(b.id).prio;
  return btn('pickPlan',b.id,(p||'安排')+icon('ChevronDown'),priorityClass(p)+' planOpen','设置 '+b.name+' 的到访顺序、时间与重要程度');
}
function locationTag(b,link=true,withPin=false){
  const body=b.hall==='待定'?`<strong>${esc(placeAddress(b))}</strong>`:`<span class="hall h${b.hall[0]}">${esc(b.hall)}</span><strong>${esc(b.code)}</strong>`;
  return link&&hasPoint(b)?btn('locate',b.id,body+(withPin?icon('MapPin'):''),'address','在地图查看 '+b.hall+' '+b.code):`<div class="address">${body}</div>`;
}
const markKinds=[['liked','Heart','喜欢'],['bookmarked','Star','收藏'],['inPlan','Flag','计划']];
function matchesMarks(r,f){return markKinds.every(([key])=>!f[key]||r[key])}
function markButtons(b){
  const r=rec(b.id);
  return '<div class="boothMarks">'+markKinds.slice(0,2).map(([key,glyph,label])=>{
    const on=!!r[key],what=key==='liked'?(b.kind==='company'?'摊位':'画师'):'本期品书';
    return btn('mark',b.id,icon(glyph),'iconbtn '+key,(on?'取消':'')+label+what+' · Day '+b.day+' '+b.name,
      `data-mark="${key}" aria-pressed="${on}"`);
  }).join('')+'</div>';
}
function markFilters(f){
  return '<div class="markFilters">'+markKinds.map(([key,glyph,label])=>
    btn('markFilter',key,icon(glyph)+label,'toggle '+key,'只看'+label+(key==='inPlan'?'内':'')+'的摊位',
      `aria-pressed="${!!f[key]}"`)).join('')+'</div>';
}
function markIcons(r){
  return markKinds.filter(([key])=>r[key]).map(([key,glyph,label])=>`<i class="markIcon ${key}" title="${label}">${icon(glyph)}</i>`).join('');
}
function dayTabs(active,act='day',includeAll=true){
  return `<div class="daytabs">${(includeAll?[0,...days]:days).map(d=>btn(act,d,d?`<span>Day ${d}</span><small>12/${28+d}</small>`:'全部日期',active===d?'current':'','',`aria-pressed="${active===d}"`)).join('')}</div>`
}
function zero(title,hint,action='',ic='Search'){
  return `<div class="zero"><div class="zicon">${icon(ic)}</div><h3>${title}</h3><p>${hint}</p>${action}</div>`;
}
function sourceLink(url,label){
  if(GUIDE.demo&&/^https:\/\/(x\.com\/|comicmarket-labo\.com\/c109\/circle\/)/.test(url))return '';
  return /^https:\/\//.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}${icon('ExternalLink')}</a>`:''
}
function dialogHead(title,act='closeSmall'){
  return `<div class="dialoghead"><h2>${title}</h2>${btn(act,'',icon('X'),'iconbtn','关闭')}</div>`
}
function showSmall(html){
  const dialog=$('#small');dialog.innerHTML=html;dialog.showModal();
}

// Older JSONs only stored a boolean. Keep that flag valid for fully bought lines.
function boughtQty(item){
  if(!item)return 0;
  return Math.min(item.qty||0,Math.max(0,item.boughtQty??(item.bought?item.qty:0)));
}
function setBoughtQty(item,n){
  const value=Math.min(item.qty,Math.max(0,Math.trunc(n)||0));
  item.bought=value>0&&value===item.qty;
  if(value&&!item.bought)item.boughtQty=value;else delete item.boughtQty;
  return item;
}
function boothProgress(b){
  const r=rec(b.id),orders=r.orders||[];
  const mine=items(r).reduce((n,i)=>n+i.qty-boughtQty(i),0);
  const proxy=orders.reduce((n,o)=>n+(o.status==='待购'?o.qty:0),0);
  const signs=(plan.$signatures||[]).filter(s=>s.boothId===b.id&&s.status==='待签').length+
    orders.filter(o=>billable(o)&&o.signature?.status==='待签').length;
  const alarms=(r.alarms||[]).filter(a=>!a.done).length;
  return {mine,proxy,signs,alarms,total:mine+proxy+signs+alarms};
}
// Keep the v5 priority as the effective sort key. Extra preferences are orthogonal.
const timeChoices=['早鸟','午前'],importanceChoices=['必去','选去','可去'];
function planFacets(r){
  const values=[r.prio||'未设置',r.importance,r.visitTime];
  if(r.orders?.some(billable))values.push(proxyPriority);
  return [...new Set(values.filter(Boolean))];
}
function planTags(b){
  const r=rec(b.id);
  return planFacets(r).filter(x=>x!==r.prio&&x!=='未设置').map(x=>`<i class="miniTag">${x}</i>`).join('');
}
function planControls(r){
  const current=planFacets(r);
  const part=(key,title,values,empty)=>`<div><small>${title}</small>${select(title,'name="'+key+'"',values,values.find(v=>current.includes(v)),empty)}</div>`;
  const seq=['首摊','次摊'];
  const active=r.orders?.some(billable),checked=r.prio===proxyPriority||active&&r.autoOrderPrio!==false;
  const orderOption=`<label class="tick orderPref"><input type="checkbox" name="prioritizeOrder" ${checked?'checked':''}>${active?'无其他偏好时，按代购单优先排入路线':'预留代购单排位'}</label>`;
  return `<div class="planParts">${part('prio','到访顺序',seq,'不限')}${part('visitTime','时间要求',timeChoices,'不限')}${part('importance','重要程度',importanceChoices,'未设置')}</div>${orderOption}`;
}
function clearPlanFields(f){
  for(const key of ['prio','visitTime','importance'])f[key].value='';
  if(f.prioritizeOrder)f.prioritizeOrder.checked=false;
}
function applyPlanFields(r,f){
  const read=k=>f.inPlan.checked?f[k].value:'';
  for(const key of ['importance','visitTime']){
    if(read(key))r[key]=read(key);else delete r[key];
  }
  r.inPlan=f.inPlan.checked;
  const p=read('prio')||r.visitTime||r.importance||'';
  if(!r.inPlan||p)setManualPriority(r,p);
  else if(f.prioritizeOrder?.checked){
    if(!r.orders?.some(billable))setManualPriority(r,proxyPriority);
    else if(r.prio!==proxyPriority||r.autoOrderPrio){
      r.prio=proxyPriority;r.autoOrderPrio=true;
    }
  }else if(r.prio||r.orders?.some(billable))setManualPriority(r,'');
  return r;
}
function taskShortcut(b){
  const p=boothProgress(b);
  return btn('tasks',b.id,icon('ListChecks')+'任务'+(p.total?' <b>'+p.total+'</b>':''),'rowTask','摊位任务 · '+b.name);
}
function planToggle(b){
  const on=!!rec(b.id).inPlan;
  return btn('joinPlan',b.id,icon(on?'Check':'Plus')+(on?'已计划':'加入计划'),'joinPlan',on?'管理到访计划 · '+b.name:'加入计划 · '+b.name,`aria-pressed="${on}"`);
}
