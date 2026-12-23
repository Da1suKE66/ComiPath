'use strict';
const validClientNo=n=>Number.isSafeInteger(n)&&n>0&&n<=999999999;
function splitBuyer(value){
  const raw=String(value||'').trim();
  const match=raw.match(/^(?:[#＃]|编号\s*)?([0-9０-９]{1,9})(?:\s*[号號、.．:：_-]\s*|\s+|$)(.*)$/u);
  const no=match?Number(match[1].normalize('NFKC')):0;
  return validClientNo(no)?{no,name:match[2].trim()}:{no:0,name:raw};
}
const buyerName=row=>splitBuyer(row.customer).name;
const buyerLabel=row=>(row.customerNo?row.customerNo+'号':'')+(buyerName(row)?(row.customerNo?' · ':'')+buyerName(row):'');
const buyerKey=name=>name.trim().normalize('NFKC').toLowerCase();
function numberedRecords(records){
  return [...Object.values(records).flatMap(r=>r.orders||[]),...(records.$signatures||[]).filter(s=>s.owner==='proxy')];
}
// Preserve numbered clients first. Older plans may use "5 示例昵称" in the customer field.
function hydrateClients(records){
  const rows=numberedRecords(records),taken=new Set(),names=new Map();
  for(const row of rows){
    const {no,name}=splitBuyer(row.customer);
    if(!row.customerNo&&no)row.customerNo=no;
    if(row.customerNo){
      taken.add(row.customerNo);
      if(name)names.set(buyerKey(name),row.customerNo);
    }
  }
  let next=1;
  for(const row of rows){
    if(row.customerNo)continue;
    const name=buyerKey(buyerName(row));
    while(taken.has(next))next++;
    row.customerNo=names.get(name)||next;
    names.set(name,row.customerNo);taken.add(row.customerNo);
  }
}
function buyerDirectory(excludeId){
  const book=new Map();
  for(const row of numberedRecords(plan)){
    if(row.id===excludeId)continue;
    if(!book.get(row.customerNo)&&row.customerNo)book.set(row.customerNo,buyerName(row));
  }
  return new Map([...book].sort(([a],[b])=>a-b));
}
function clientHeading(n,name){
  return `<div class="clientHeading"><h3>${n}号${name?' · '+esc(name):''}</h3>
    ${btn('renameBuyer',n,icon('Pencil')+'修改姓名','link renameBuyer','修改姓名 · '+n+'号')}</div>`;
}
function renameBuyer(n,raw,original){
  const rows=numberedRecords(plan).filter(row=>row.customerNo===n);
  if(!validClientNo(n)||!rows.length||buyerDirectory().get(n)!==original)
    return {error:'委托人信息已变化，请重新打开后修改。'};
  const {no,name}=splitBuyer(raw);
  if(no&&no!==n)return {error:'当前修改的是 '+n+' 号，请只填写姓名或昵称。'};
  if(!name||name.length>80)return {error:'请填写 1 到 80 个字的姓名或昵称。'};
  // Signatures attached to an order read its customer directly. Never change a To inscription.
  for(const row of rows)row.customer=name;
  return {name};
}
function renameBuyerForm(n){
  const original=buyerDirectory().get(n);
  if(original===undefined)return notify('未找到该编号的委托人');
  const rows=numberedRecords(plan).filter(row=>row.customerNo===n);
  const orders=rows.filter(row=>row.owner!=='proxy').length;
  const signs=rows.filter(row=>row.owner==='proxy'||row.signature).length;
  const form=tripForm('修改委托人姓名',
    ctrl('委托人姓名',`<div class="renameField"><b class="noBadge">${n}号</b>${inputBox('newBuyerName','委托人姓名',original,'填写姓名或昵称','required maxlength="80"')}</div>`)+
    `<small class="span2">同步更新该编号所有日期的 ${orders} 笔代购单和 ${signs} 条代购签名。编号、签名人和 To 签题名保持不变。</small>`,
    '保存姓名');
  const field=form.elements.newBuyerName;
  field.oninput=()=>{$('#tripError').hidden=true};
  form.onsubmit=e=>{
    e.preventDefault();
    const result=renameBuyer(n,field.value,original);
    if(result.error)return tripError(result.error);
    // Keep the renamed group visible when it was found using its old name.
    if(orderQuery&&!numberQuery(orderQuery)&&searchNames(orderQuery,[original,n+'号 · '+original])&&
      !searchNames(orderQuery,[result.name,n+'号 · '+result.name]))orderQuery=n+'号';
    const local=persist();
    $('#trip').close();refreshData();
    notify(local?n+' 号委托人姓名已更新':'姓名已修改，请核对 JSON 保存状态');
  };
  field.focus();field.select();
}
function selectedBuyer(query){
  const customerNo=numberQuery(query);
  const customer=customerNo&&buyerDirectory().get(customerNo);
  return customerNo&&customer!==undefined?{customerNo,customer}:null;
}
function buyerFields(prev){
  const book=buyerDirectory();
  return `<div class="buyerFields span2">
    ${ctrl('委托编号',inputBox('customerNo','委托编号',prev?.customerNo,'自动','inputmode="numeric" maxlength="12" list="clientNos"')+
    `<datalist id="clientNos">${[...book].map(([n,name])=>`<option value="${n}" label="${esc(name)}"></option>`).join('')}</datalist>`,false)}
    ${ctrl('委托人',inputBox('customer','委托人',prev?buyerName(prev):'','昵称或 5 示例昵称','maxlength="80" list="customers"')+
    `<datalist id="customers">${[...book].map(([n,name])=>name?`<option value="${esc(name)}" label="${n}号"></option>`:'').join('')}</datalist>`,false)}
    <small id="buyerHint" class="span2">填老编号可带出昵称，新委托人可自动编号。</small></div>`;
}
function buyerData(number,raw,excludeId){
  const parsed=splitBuyer(raw),typed=String(number||'').trim().normalize('NFKC').replace(/^#/,'').replace(/号$/,'');
  if(typed&&!/^\d{1,9}$/.test(typed)||typed&&!validClientNo(+typed))return {error:'请输入 1 到 999999999 之间的委托编号。'};
  if(typed&&parsed.no&&+typed!==parsed.no)return {error:'委托编号与昵称前的号码不同，请核对。'};
  const book=buyerDirectory(excludeId);
  let customerNo=+typed||parsed.no;
  let customer=parsed.name;
  if(!customerNo&&!customer)return {error:'请填写委托编号或委托人。'};
  if(customerNo&&book.get(customerNo)){
    if(customer&&buyerKey(book.get(customerNo))!==buyerKey(customer))return {error:customerNo+'号已由「'+book.get(customerNo)+'」使用。改名请到「按编号」点「修改姓名」。'};
    customer=book.get(customerNo);
  }
  if(!customerNo){
    customerNo=[...book].find(([,name])=>buyerKey(name)===buyerKey(customer))?.[0]||1;
    while(book.has(customerNo)&&buyerKey(book.get(customerNo))!==buyerKey(customer))customerNo++;
  }
  return {customerNo,customer:customer||customerNo+'号'};
}
function bindBuyer(f,excludeId){
  let linked=excludeId?'':f.customer.value,suggested='';
  const hint=$('#buyerHint',f.customer.form);
  function refresh(){
    const r=buyerData(f.customerNo.value,f.customer.value,excludeId);
    const empty=!f.customer.value.trim()&&!f.customerNo.value.trim();
    hint.classList.toggle('warn',!empty&&!!r.error);
    hint.textContent=empty?'填老编号可带出昵称，新委托人可自动编号。':r.error||'将登记为 '+buyerLabel(r);
  }
  f.customerNo.oninput=()=>{
    suggested='';
    const known=buyerDirectory().get(Number(f.customerNo.value.normalize('NFKC').replace(/^#|号$/g,'')));
    if(!f.customer.value||f.customer.value===linked)f.customer.value=linked=known||'';
    refresh();
  };
  f.customer.oninput=()=>{
    linked='';
    if(!f.customerNo.value||f.customerNo.value===suggested){
      const {no,name}=splitBuyer(f.customer.value);
      const n=no||[...buyerDirectory()].find(([,v])=>v&&buyerKey(v)===buyerKey(name))?.[0];
      f.customerNo.value=suggested=n?String(n):'';
    }
    refresh();
  };
  refresh();
}
function numberQuery(raw){
  const m=String(raw).normalize('NFKC').trim().match(/^(?:#|编号\s*)?(\d{1,9})\s*[号號]?$/);
  if(!m)return 0;
  const n=Number(m[1]);
  return n&&(/[#号號编]/.test(raw)||m[1].length<3||buyerDirectory().has(n))?n:0;
}
function renderClientFilters(query,rows){
  const root=$('#clientNosBar'),scroll=root.firstElementChild?.scrollLeft||0;
  const numbers=new Set(rows.map(o=>o.customerNo).filter(Boolean));
  const active=numberQuery(query);
  const book=[...buyerDirectory()].filter(([n])=>numbers.has(n));
  if(!book.length&&!active){root.innerHTML='';return}
  root.innerHTML=`<div class="clientFilters" aria-label="按委托编号筛选">${btn('buyerOnly','','全部编号',active?'':'picked')}
    ${book.map(([n,name])=>btn('buyerOnly',n,n+'号',active===n?'picked':'',n+'号 '+name,`aria-pressed="${active===n}"`)).join('')}</div>`;
  if(numbers.has(active)&&(orderView==='signs'||groupOrders==='booth'))
    root.insertAdjacentHTML('beforeend',clientHeading(active,buyerDirectory().get(active)));
  const strip=root.firstElementChild,picked=$('.picked',strip);
  strip.scrollLeft=scroll;
  if(!picked)return;
  const left=picked.getBoundingClientRect().left-strip.getBoundingClientRect().left;
  if(left<0||left+picked.offsetWidth>strip.clientWidth)strip.scrollLeft+=left-(strip.clientWidth-picked.offsetWidth)/2;
}
