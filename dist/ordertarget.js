'use strict';
// Parse the address separately from name search. A/a and ア/あ are different blocks.
function orderAddress(raw){
  let text=String(raw||'').normalize('NFKC').replace(/東/g,'东').replace(/・/g,'·').trim();
  text=text.replace(/^12[月/](29|30|31)日?(?=[\s·:东西南]|$)/,(_,d)=>'D'+(Number(d)-28));
  const prefix=!/^[Dd][1-3](?:a|b|ab)$/i.test(text)&&text.match(/^(?:(?:day|d)\s*([1-3])(?=[^\d]|[0-9]{3,}$)|第?([1-3])(?:日目|天)|([1-3])(?=[-·\s]*[东西南])|([火水木])(?:曜日?|曜)?(?=[\s·\-「]*[东西南]))[\s·:：-]*/i);
  const day=prefix?(Number(prefix[1]||prefix[2]||prefix[3])||'火水木'.indexOf(prefix[4])+1):0;
  if(prefix)text=text.slice(prefix[0].length);
  const rest=text;
  text=normalize(text).replace(/[「」『』"“”_·]/g,'').replace(/ホール|馆|館/g,'');
  text=text.replace(/(?:企業|企业)(?:摊位|攤位|ブース|展位)?|(?:ブース|摊位)番号|摊位号|[＃#]|No\.?/gi,'');
  // 南2242 and 南3 2242 refer to the same company.
  const block=/^[东西南]/.test(text)&&CORPORATE.entries[text.slice(1)]?text.match(/^[东西南]/):text.match(/^([东西南])([1-47]?)/);
  if(block)text=text.slice(block[0].length);
  text=text.replace(/^企业|^企業/,'').replace(/^#|^No\.?/i,'');
  const corp=/^\d{3,5}$/.test(text);
  if(!corp&&!/^[A-Za-zぁ-んァ-ヺ]\d{1,2}(?:ab|[ab])?$/i.test(text))return null;
  const desk=parseDesk(text,corp);
  if(!desk)return null;
  const specified=block?.[0]||'',knownHall=desk.hall;
  const hall=knownHall||(specified.length===2?specified:'待定');
  const conflict=(knownHall&&!knownHall.startsWith(specified))||
    (hall!=='待定'&&!(corp?companyHalls:halls).includes(hall));
  return {day,rest,kind:corp?'company':'temp',code:desk.code,hall,desk,
    error:conflict?'摊位号与展馆不符。'+(knownHall?desk.code+' 在'+knownHall+'馆。':'请检查展馆。'):''};
}
function orderTargets(address,day){
  if(!address||address.error||!days.includes(day))return [];
  const {kind,code,desk,hall}=address,corp=kind==='company';
  const related=all.filter(b=>b.day===day&&(b.kind==='company')===corp&&
    (corp?b.code===code:b.code.slice(0,3)===code.slice(0,3)));
  const saved=b=>({id:b.id,day,name:b.name,circle:b.circle,code:b.code,hall:b.hall,kind:b.kind});
  const create=number=>{
    const entry=corp?desk:circleAt(day,number);
    const name=entry?.name||'',xAccount=entry?.handle||'',circle=entry?.circle||'';
    return {id:'new:'+day+':'+number,day,name,circle,code:number,hall,kind,
      custom:{kind,day,hall,code:number,name,xAccount,circle}};
  };
  const exact=related.find(b=>b.code===code);
  if(exact)return [saved(exact)];
  if(corp)return [create(code)];
  const shared=related.find(b=>b.code.endsWith('ab'));
  if(shared)return [saved(shared)];
  const key=code.slice(0,3),side=code.slice(3);
  if(!related.length&&circleAt(day,key+'ab'))return [create(key+'ab')];
  if(!side||side==='ab'&&(related.length||circleAt(day,key+'a'))){
    return ['a','b'].map(s=>{
      const b=related.find(b=>b.code===key+s);
      return b?saved(b):create(key+s);
    });
  }
  return [create(code)];
}
function targetLabel(t){
  return [t.circle,t.name!==t.circle?t.name:''].filter(Boolean).join(' / ');
}
// Limit each directory separately so three dates of corporate matches cannot
// crowd every circle out of the results for a short name.
function directoryTargets(raw,day,limit=60){
  const query=nameKey(raw).literal;
  if(!query)return [];
  const out=[];
  const filtered=all.filter(b=>b.kind!=='company'&&(!day||b.day===day));
  const present=new Set(filtered.map(b=>b.day+b.code));
  for(const {key} of searchCircles(raw,day,limit,present)){
    const d=+key[0],desk=parseDesk(key.slice(1));
    const target=orderTargets({kind:'temp',code:desk.code,hall:desk.hall,desk},d)[0];
    if(target?.custom)out.push(target);
    if(out.length>=limit)break;
  }
  return out.concat(companyOrderTargets(raw,day).filter(t=>t.custom).slice(0,limit));
}
function companyOrderTargets(raw,day){
  const dates=day?[day]:days;
  const booths=all.filter(b=>b.kind==='company'&&dates.includes(b.day));
  const options=booths.filter(b=>matches(b,raw));
  const existing=new Map(booths.map(b=>[b.day+':'+b.code,b]));
  for(const [code,desk] of companyMatches(raw)){
    for(const d of dates){
      const saved=existing.get(d+':'+code);
      if(saved){if(!options.includes(saved))options.push(saved);continue}
      options.push(...orderTargets({code,hall:desk.hall,kind:'company',desk},d));
    }
  }
  return options;
}
function orderTargetData(target,name='',rawAccount=''){
  if(!target?.custom)return null;
  const info=target.custom;
  const xAccount=account(rawAccount);
  if(rawAccount.trim()&&!xAccount)return null;
  return {...info,name:name.trim()||info.name||xAccount||(info.kind==='company'?'企业摊位 ':'非关注摊位 ')+info.code,
    xAccount:xAccount||info.xAccount};
}
// Resolve an unnumbered order at save time, without changing the personal list.
function unnumberedOrder(day,kind,rawName,rawAccount){
  if(!days.includes(day))return {error:'请选择代购日期。'};
  const xAccount=account(rawAccount),name=rawName.trim()||xAccount;
  if(rawAccount.trim()&&!xAccount)return {error:'请检查 X 账号或主页地址。'};
  if(!name)return {error:'请填写名称或 X 账号。'};
  const matches=all.filter(b=>b.day===day&&(b.kind==='company')===(kind==='company')&&
    ((xAccount&&b.artists.some(a=>a.handle?.toLowerCase()===xAccount.toLowerCase()))||
     (b.code==='待定'&&b.name===name&&(!xAccount||!b.artists.some(a=>a.handle)))));
  if(matches.length>1)return {error:'当天有多个符合的摊位，请切回全场搜索选择。'};
  return matches.length?{dest:matches[0].id}:{custom:{day,kind,code:'待定',hall:'待定',name,circle:'',xAccount}};
}
function orderPicker(id,locked){
  if(locked)return boothPicker(id,true);
  const date=byId[id]?.day||orderDay||0;
  return ctrl('选择摊位',`<div class="orderScopes" role="group" aria-label="摊位范围">
    <button type="button" data-scope="all" aria-pressed="true">全场搜索</button>
    <button type="button" data-scope="company" aria-pressed="false">企业摊位</button>
    <button type="button" data-scope="manual" aria-pressed="false">手动添加</button>
    </div><div class="orderAddress">
    ${select('代购日期','name="orderDate"',[[0,'全部日期'],...days.map(d=>[d,'D'+d+' · 12/'+(28+d)])],date)}
    ${select('手填类型','name="manualKind"',[['temp','社团'],['company','企业']])}
    ${inputBox('find','搜索目标摊位','','摊位号、画师、社团或 @账号','spellcheck="false" autocapitalize="none" enterkeyhint="search"','search')}
    </div>${select('选择摊位','name="booth" required',[],'','请选择摊位')}
    <div class="lookupHint"><small id="targetStatus" role="status"></small>
    <button type="button" class="link" id="manualTarget" hidden>手动添加</button></div>
    <details id="newBoothFields" hidden><summary>补充名称和 X 账号（选填）</summary>
    ${inputBox('boothName','摊位名称','','画师、社团或企业名称','maxlength="150"')}
    ${inputBox('boothX','摊位 X 账号','','@账号或个人主页','maxlength="250" spellcheck="false" autocapitalize="none"')}
    </details>`);
}
function bindOrderPicker(f,id,preset){
  if(!f.find)return;
  const form=f.find.form,status=$('#targetStatus',form),extra=$('#newBoothFields',form);
  const manual=$('#manualTarget',form),scopes=form.querySelectorAll('[data-scope]');
  const picker=f.booth.closest('.pick'),kindPicker=f.manualKind.closest('.pick');
  const originalPrompt=$('summary',extra).textContent;
  let scope='all',choices=[],address=null,lastKey='',timer,searchText='';
  const typed=()=>f.find.value.trim();
  const pending=()=>scope==='manual'&&!typed();
  function preview(){
    const target=choices.find(t=>t.id===f.booth.value);
    const key=target?.custom?target.id:'';
    if(key!==lastKey&&scope!=='manual'){
      extra.open=false;f.boothName.value='';f.boothX.value='';
    }
    lastKey=key;
    f.boothName.placeholder=target?.custom?.name||'画师、社团或企业名称';
    f.boothX.placeholder=target?.custom?.xAccount||'@账号或个人主页';
    extra.hidden=!target?.custom&&!pending();
    if(scope==='manual')extra.open=true;
    $('summary',extra).textContent=pending()?'名称或 X 账号至少填一项':originalPrompt;
    status.className=target?.custom?'autoCreate':address?.error?'warn':'';
    manual.hidden=scope==='manual'||!typed()||!!address||choices.length>0;
    if(address?.error){status.textContent=address.error;return}
    if(pending()){
      status.textContent='选好日期后可先记单，摊号稍后在摊位资料里补填。';return;
    }
    if(target){
      status.textContent=target.custom?'保存时新增 Day '+target.day+' · '+placeAddress(target)+
        (target.name?' · '+targetLabel(target):' · 目录无记录，请核对编号')+(target.custom.xAccount?' · '+target.custom.xAccount:''):
        '使用已有摊位，保留当天的商品、代购和提醒。';return;
    }
    if(scope==='manual'&&!address){status.textContent='请核对摊位号，未知可留空。';return}
    if(!typed()&&scope==='all'){
      status.textContent='输入名称或摊号，自动查 '+Object.keys(C109_CIRCLES).length.toLocaleString('en-US')+' 个社团摊位和 '+Object.keys(CORPORATE.entries).length+' 个企业摊位。保存时再加摊。';return;
    }
    if(!choices.length){status.textContent='未找到匹配摊位。可换日期或手动添加。';return}
    status.textContent=address?'请选择对应日期或 a / b 分摊。':scope==='company'?'请选择企业和对应日期。':
      '请从上方选择摊位。标有「＋新增」的摊位会随订单一起保存。';
  }
  function refresh(){
    clearTimeout(timer);
    $('#tripError',form).hidden=true;
    const q=typed(),hand=scope==='manual';
    address=orderAddress(q);
    if(scope==='company'&&address?.kind!=='company')address=null;
    if(address?.day)f.orderDate.value=String(address.day);
    const day=+f.orderDate.value;
    if(address){
      if(hand)f.manualKind.value=address.kind;
      choices=(day?[day]:days).flatMap(d=>orderTargets(address,d));
    }else if(hand)choices=[];
    else if(scope==='company')choices=companyOrderTargets(q,day);
    else{
      const key=/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\//i.test(q)?account(q)||q:q;
      choices=all.filter(b=>(!day||b.day===day)&&matches(b,key))
        .sort((a,b)=>Number(!!rec(b.id).inPlan)-Number(!!rec(a.id).inPlan)||a.day-b.day);
      if(q)choices.push(...directoryTargets(key,day));
    }
    picker.hidden=pending();
    f.booth.required=!pending();
    f.booth.disabled=pending();
    const selected=choices.length===1?choices[0].id:!q?id:'';
    const prompt=choices.length?(!q&&scope==='all'?'从已收录摊位中选择':'请选择摊位')+'（'+choices.length+'）':'没有匹配的摊位';
    f.booth.innerHTML=options(choices.map(b=>[b.id,(b.custom?'＋新增 · ':'')+(b.kind==='company'?'企业 ':'')+'D'+b.day+' · '+placeAddress(b)+(b.name?' · '+targetLabel(b):'')]),selected,prompt);
    preview();
  }
  function setScope(next){
    if(next==='manual'&&scope!=='manual'){
      searchText=typed();
      f.manualKind.value=address?.kind||(scope==='company'?'company':'temp');
      const handle=/^(?:@|(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/)/i.test(searchText)&&account(searchText);
      f.boothName.value=address||handle?'':searchText;
      f.boothX.value=handle||'';
      if(!address)f.find.value='';
    }else if(scope==='manual'&&next!=='manual'){
      f.find.value=typed()||searchText;
      f.boothName.value=f.boothX.value='';
      extra.open=false;
    }
    scope=next;
    const hand=scope==='manual';
    kindPicker.hidden=!hand;
    f.orderDate.options[0].textContent=hand?'选日期':'全部日期';
    f.find.placeholder=hand?'摊位号（选填，如 ア05a 或 2242）':scope==='company'?'企业名、编号或 @账号':'摊位号、画师、社团或 @账号';
    f.find.setAttribute('aria-label',hand?'手填摊位号':'搜索目标摊位');
    for(const x of scopes)x.setAttribute('aria-pressed',String(x.dataset.scope===scope));
    refresh();
  }
  for(const button of scopes)button.onclick=()=>setScope(button.dataset.scope);
  manual.onclick=()=>setScope('manual');
  f.orderDate.onchange=()=>{if(address?.day)f.find.value=address.rest;refresh()};
  f.manualKind.onchange=()=>{if(address&&f.manualKind.value!==address.kind)f.find.value='';refresh()};
  // Never leave the old destination selected while an IME or a search is pending.
  function search(e){
    clearTimeout(timer);
    if(!e.isComposing&&(scope!=='all'||!typed()||orderAddress(typed()))){refresh();return}
    choices=[];address=null;extra.hidden=manual.hidden=true;
    f.booth.innerHTML=options([],null,'正在查找…');
    status.className='';status.textContent='正在搜索全场…';
    if(!e.isComposing)timer=setTimeout(()=>{if(form.isConnected)refresh()},150);
  }
  f.find.oninput=search;
  f.find.oncompositionend=()=>search({isComposing:false});
  f.find.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();refresh();f.find.blur()}
  };
  f.booth.onchange=preview;
  if(preset){
    f.orderDate.value=String(preset.day);
    f.find.value=preset.code;
  }
  setScope(preset?.kind==='company'?'company':'all');
  return ()=>{
    let custom;
    if(pending()){
      const result=unnumberedOrder(+f.orderDate.value,f.manualKind.value,f.boothName.value,f.boothX.value);
      if(!result.custom)return result;
      custom=result.custom;
    }else{
      const target=choices.find(b=>b.id===f.booth.value);
      if(!target)return {error:'请选择代购摊位。'};
      if(!target.custom)return byId[target.id]?{dest:target.id}:{error:'原摊位已变化，请重新搜索。'};
      // Recheck in case another tab added this booth while the form was open.
      const current=orderTargets(address?{...address,code:target.code}:orderAddress(target.code),target.day);
      if(current.length!==1)return {error:'这个摊位有多个分摊，请重新选择。'};
      if(!current[0].custom)return {dest:current[0].id};
      custom=orderTargetData(target,f.boothName.value,f.boothX.value);
      if(!custom)return {error:'请检查摊位的 X 账号，或留空。'};
    }
    let dest;
    do{dest=custom.kind+'-'+uid()}while(Object.hasOwn(plan,dest));
    return {dest,custom};
  };
}
