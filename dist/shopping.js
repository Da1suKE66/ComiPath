'use strict';
let shoppingQuery='',shoppingFilter='';

function shoppingCost(bill){
  if(!bill.pending)return money(bill.sum);
  return (bill.pending===bill.qty?'':money(bill.sum)+' + ')+bill.pending+' 件待询价';
}

// Both purchase lists open the very same visit, including multi-day companies.
function shoppingBooth(b){
  return `<div class="shoppingBooth">
    <b class="dayflag d${b.day}">DAY ${b.day}</b>${locationTag(b)}
    ${btn('edit',b.id,rowBadge(b)+esc(b.name),'visitname','编辑 '+placeLabel(b))}
    ${btn('tasks',b.id,icon('ListChecks')+'任务','link','摊位任务 · '+placeLabel(b))}
  </div>`;
}

function renderShopping(){
  $('#screen').innerHTML=titleRow('购物',0,dayTabs(orderDay,'orderDay'))+queueTabs()+`
    <div class="shoppingTools">
      ${searchbox('shoppingSearch',shoppingQuery,'搜商品、摊位或备注')}
      ${select('自购进度','id="shoppingFilter"',['未买齐','已买齐','待询价'],shoppingFilter,'全部进度')}
      ${btn('dayList',orderDay,icon('Plus')+'去摊位选购','primary')}
    </div><div id="shoppingResults"></div>`;
  $('#shoppingSearch').oninput=e=>{shoppingQuery=e.target.value;shoppingResults()};
  $('#shoppingFilter').onchange=e=>{shoppingFilter=e.target.value;shoppingResults()};
  shoppingResults();
}

function shoppingMatch(i){
  if(shoppingFilter==='待询价'&&known(i.price))return false;
  if(shoppingFilter==='已买齐'&&boughtQty(i)<i.qty)return false;
  if(shoppingFilter==='未买齐'&&boughtQty(i)>=i.qty)return false;
  return matchesPurchase(i.b,shoppingQuery,[i.name,i.type,i.note]);
}

// Booth search includes all of its goods and proxy orders. Here each result
// contributes to a subtotal, so only this line and the booth identity count.
function matchesPurchase(b,query,fields){
  const q=query.trim();
  if(!q||(b.hall+b.code).includes(normalize(q)))return true;
  const addr=orderAddress(q);
  if(addr&&!addr.error&&(!addr.day||addr.day===b.day)&&(addr.kind==='company')===(b.kind==='company')&&
    (addr.code===b.code||b.kind!=='company'&&b.code.endsWith('ab')&&b.code.slice(0,3)===addr.code.slice(0,3)))return true;
  return searchNames(q,[...fields,b.name,b.circle,rec(b.id).note,
    ...b.artists.flatMap(a=>[a.name,a.handle,a.genre]),...(b.kind==='company'?companyTerms(b.code):[])]);
}

function shoppingSummary(lines){
  const bill=totals(lines);
  const remaining=totals(lines.map(i=>({...i,qty:i.qty-boughtQty(i)})));
  const title=shoppingFilter||shoppingQuery.trim()?'筛选小计':'自购预算';
  return `<div class="orderStats shoppingStats" aria-live="polite">
    <div><small>待购</small><b>${remaining.qty} 件</b></div>
    <div><small>已购</small><b>${bill.qty-remaining.qty} / ${bill.qty} 件</b></div>
    <div><small>${title}</small><b>${shoppingCost(bill)}</b></div>
    <div><small>还需准备</small><b>${shoppingCost(remaining)}</b></div>
  </div>`;
}

function shoppingItem(i){
  const n=boughtQty(i),complete=n===i.qty,partial=n>0&&!complete;
  const id=esc(i.b.id),key=esc(i.key),label=esc(placeLabel(i.b)+' · '+i.name);
  const focus=i.key.startsWith('g')?'goods':i.key==='paper'?'paper':'books';
  const detail=[i.type&&i.type!==i.name?i.type:'',i.note].filter(Boolean).join(' · ');
  return `<div class="shoppingItem${complete?' complete':''}">
    <label class="shoppingCheck"><input type="checkbox" data-bought="${id}" data-key="${key}"
      aria-label="${label} 全部已购" ${complete?'checked':''} ${partial?'data-partial':''}></label>
    ${btn('edit',i.b.id,'<b>'+esc(i.name)+' × '+i.qty+(i.draw?' 抽':'')+'</b>'+(detail?'<small>'+esc(detail)+'</small>':''),
      'orderProduct','编辑 '+i.name,'data-focus="'+focus+'"')}
    ${i.qty>1?`<label class="shoppingAmount">已购 <input type="number" inputmode="numeric" min="0" max="${i.qty}" step="1"
      value="${n}" data-bought-qty="${id}" data-key="${key}" aria-label="${label} 已购数量"> / ${i.qty}</label>`:''}
    <div class="lineCost"><b>${known(i.price)?money(i.price*i.qty):'待询价'}</b>
      ${i.qty>1&&known(i.price)?'<small>'+(i.draw?'每抽 ':'单价 ')+money(i.price)+'</small>':''}
    </div>
  </div>`;
}

function shoppingResults(){
  const lines=shoppingLines(orderDay).filter(shoppingMatch);
  const results=$('#shoppingResults');
  $('#count').textContent=lines.length;
  if(!lines.length){
    const filtered=shoppingFilter||shoppingQuery.trim();
    const empty=filtered?
      zero('没有匹配的商品','试试其他关键词或购买进度。',btn('clearShopping','','清空筛选','outline')):
      zero('还没有自购商品','在社团或企业摊位填写想买的数量，商品和预算就会出现在这里。',
        btn('dayList',orderDay,'去选摊位','primary'),'ShoppingBag');
    results.innerHTML='<section class="panel">'+empty+'</section>';
    return;
  }
  const groups=new Map();
  for(const i of lines){
    if(!groups.has(i.b.id))groups.set(i.b.id,[]);
    groups.get(i.b.id).push(i);
  }
  results.innerHTML=shoppingSummary(lines)+[...groups.values()].map(group=>{
    const bill=totals(group),n=group.reduce((sum,i)=>sum+boughtQty(i),0);
    return `<section class="panel tripPanel">
      <div class="tripTitle">${shoppingBooth(group[0].b)}
        <strong>${n===bill.qty?'已买齐':'待购 '+(bill.qty-n)+' 件'} · ${shoppingCost(bill)}</strong>
      </div>
      ${group.map(shoppingItem).join('')}
    </section>`;
  }).join('');
  for(const box of results.querySelectorAll('[data-partial]'))box.indeterminate=true;
}
