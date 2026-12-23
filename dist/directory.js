'use strict';
// Static catalogue keys are day + block + two digits + table side. Never fold
// kana or letter case in a key. The name index is built only when needed.
let circleIndex=null;
function indexedCircles(){
  if(circleIndex)return circleIndex;
  const rows=[];
  for(const [key,[,circle,artist,handle]] of Object.entries(C109_CIRCLES)){
    const fields=[circle];
    if(artist&&artist!==circle)fields.push(artist);
    if(handle)fields.push(handle);
    rows.push({key,terms:fields.map(nameKey)});
  }
  circleIndex=rows;
  return rows;
}
function searchCircles(raw,day=0,limit=8,skip=null){
  const input=raw.trim().normalize('NFKC');
  const handle=/^(?:@|(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/)/i.test(input);
  const query=handle?{literal:account(input).toLowerCase()}:nameKey(input);
  const keyFor=value=>handle?{literal:value.toLowerCase()}:nameKey(value);
  if(!query.literal)return [];
  const exact=[],prefix=[],partial=[],seen=new Set();
  const consider=(key,terms)=>{
    if(day&&+key[0]!==day||skip?.has(key)||seen.has(key))return;
    let rank=3;
    for(const term of terms){
      if(!term)continue;
      const match=handle?term.literal.startsWith('@')&&term.literal.includes(query.literal):matchesNameKey(query,term);
      if(!match)continue;
      if(term.literal===query.literal){rank=0;break}
      rank=Math.min(rank,term.literal.startsWith(query.literal)?1:2);
    }
    if(rank===3)return;
    seen.add(key);
    const list=[exact,prefix,partial][rank];
    if(list.length<limit)list.push({key,exact:rank===0});
  };
  // Known aliases and handles may exist only in the user's own list.
  for(const b of all){
    const k=b.day+b.code;
    if(b.kind==='company'||!C109_CIRCLES[k])continue;
    const [,circle,name,x]=C109_CIRCLES[k];
    const fields=handle?[x,...b.artists.map(a=>a.handle)]:[circle,name,x,b.name,b.circle,...b.artists.flatMap(a=>[a.name,a.handle])];
    consider(k,fields.filter(Boolean).map(keyFor));
  }
  if(handle){
    for(const [key,[,,,x]] of Object.entries(C109_CIRCLES))if(x)consider(key,[keyFor(x)]);
  }else{
    for(const row of indexedCircles())consider(row.key,row.terms);
  }
  return [...exact,...prefix,...partial].slice(0,limit);
}
function existingCircle(day,code,ignore=''){
  if(!code||code==='待定')return;
  return all.find(b=>b.id!==ignore&&b.day===day&&b.kind!=='company'&&b.code.slice(0,3)===code.slice(0,3)&&
    (b.code===code||b.code.endsWith('ab')||code.endsWith('ab')||b.code.length===3||code.length===3));
}
function circleChoice(key,ignore=''){
  const day=Number(key[0]),code=key.slice(1),entry=circleAt(day,code);
  const desk=parseDesk(code);
  if(!entry||!desk)return null;
  const duplicate=existingCircle(day,code,ignore);
  const handle=entry.handle||duplicate?.artists.find(a=>a.handle)?.handle||'';
  return {...entry,day,code,hall:desk.hall,handle,duplicate};
}
function resolveCircle(raw,defaultDay,ignore=''){
  const value=raw.trim();
  if(!value||value==='待定')return {day:defaultDay,code:'待定'};
  const address=orderAddress(value);
  if(!address||address.kind!=='temp')return {error:'请填写社团摊位号，例如 D2 东1 ア05a。企业编号请到企业摊位添加。'};
  if(address.error)return {error:address.error};
  const day=address.day||defaultDay,code=address.code,base=day+code.slice(0,3);
  const shared=circleChoice(base+'ab',ignore);
  if(shared)return shared;
  if(code.length===3||code.endsWith('ab')){
    const options=['a','b'].map(side=>circleChoice(base+side,ignore)).filter(Boolean);
    if(options.length===2)return {day,code,hall:address.hall,options,error:'这张桌有两个社团，请选择 a 或 b。'};
    if(options.length===1)return options[0];
  }
  return circleChoice(day+code,ignore)||{day,code,hall:address.hall,duplicate:existingCircle(day,code,ignore)};
}
function circleLookup(){
  return `<div class="tripField span2 circleLookup">
    <span>全场搜索 <small>${Object.keys(C109_CIRCLES).length.toLocaleString('en-US')} 个社团摊位</small></span>
    ${inputBox('circleQuery','全场搜索','','画师、社团、摊位号或 @账号','maxlength="180" spellcheck="false" autocapitalize="none"','search')}
    <small id="circleMessage" role="status">按名称跨天查找，也可以直接在下方填写日期和摊位号。</small>
    <div id="circleChoices" class="circleChoices" hidden></div>
  </div>`;
}
function bindCircleFields(form,id){
  const f=form.elements,box=$('#circleChoices',form),hint=$('#deskHint',form);
  const message=$('#circleMessage',form),matchesBox=$('#sideChoices',form);
  const defaults=message.textContent,auto={},fields=['hall','name','circle','xAccount'];
  const manual=new Set();
  let timer,selectedKey='',searchFilled=false,matchedField='',pendingField='',dateScope=filter.day;
  function clearMessage(){
    $('#tripError',form).hidden=true;
    hint.classList.remove('warn');
  }
  function optionsFor(container,rows){
    container.hidden=!rows.length;
    container.replaceChildren();
    for(const row of rows){
      const button=document.createElement('button');
      button.type='button';
      button.innerHTML=`<span><b>D${row.day} · ${esc(row.hall)} ${esc(row.code)}</b>${row.duplicate?'<em>已在清单</em>':''}</span>
        <small>${esc([targetLabel(row),row.handle].filter(Boolean).join(' · '))}</small>`;
      button.onclick=()=>choose(row);
      container.append(button);
    }
  }
  function fill(row,force=false){
    const data={hall:row.hall==='待定'?'':row.hall,name:row.name,circle:row.circle,xAccount:row.handle};
    for(const k of fields){
      const input=f[k];
      if(force)manual.delete(k);
      if(force||!input.value&&!manual.has(k)||input.value===auto[k]||k==='hall'&&data.hall){
        input.value=auto[k]=data[k]||'';
      }
    }
  }
  function show(row){
    clearMessage();optionsFor(matchesBox,row.options||[]);
    hint.replaceChildren();
    if(row.duplicate){
      hint.textContent='清单已有 Day '+row.day+' · '+placeAddress(row.duplicate)+' · '+row.duplicate.name;
      if(!id){
        const open=document.createElement('button');
        open.type='button';open.className='link';open.textContent='查看已有摊位';
        open.onclick=()=>{$('#trip').close();openEdit(row.duplicate.id)};
        hint.append(open);
      }
    }else if(row.error){
      hint.textContent=row.error;hint.classList.add('warn');
    }else if(row.code==='待定')hint.textContent='输入摊号可自动匹配展馆、画师、社团和已收录的 X 账号。';
    else if(row.name)hint.textContent='已匹配 D'+row.day+' · '+row.hall+' '+row.code+' · '+targetLabel(row);
    else hint.textContent='目录未收录这个摊号，可手动填写资料。';
  }
  function choose(row,automatic=false){
    clearTimeout(timer);matchedField=pendingField='';
    f.day.value=row.day;f.code.value=row.code;
    fill(row,!automatic);
    selectedKey=row.day+row.code;searchFilled=true;
    optionsFor(box,[]);show(row);
    message.textContent='已选 Day '+row.day+' · '+row.hall+' '+row.code+' · '+row.name;
  }
  function inspect(){
    const row=resolveCircle(f.code.value,+f.day.value,id);
    if(row.day)f.day.value=row.day;
    fill(row);show(row);return row;
  }
  function resetSearch(){
    clearTimeout(timer);matchedField=pendingField='';optionsFor(box,[]);
    f.circleQuery.value='';message.textContent=defaults;selectedKey='';searchFilled=false;
  }
  function lookup(){
    clearTimeout(timer);clearMessage();
    const q=f.circleQuery.value.trim();
    if(!q){optionsFor(box,[]);message.textContent=defaults;return}
    let rows=[],unique=false;
    const address=orderAddress(q);
    if(address?.kind==='temp'){
      const row=resolveCircle(q,+f.day.value,id);
      if(row.error&&!row.options){message.textContent=row.error;optionsFor(box,[]);return}
      rows=row.options||(row.name?[row]:[]);unique=rows.length===1;
    }else{
      const hits=searchCircles(q,0,9);
      rows=hits.map(hit=>circleChoice(hit.key,id)).filter(Boolean);
      unique=hits[0]?.exact&&!hits[1]?.exact;
    }
    if(unique&&!id&&!f.code.value&&!f.name.value&&!f.xAccount.value&&!f.circle.value){
      choose(rows[0],true);return;
    }
    optionsFor(box,rows.slice(0,8));
    message.textContent=rows.length?(rows.length>8?'显示前 8 项，请点选或补充关键词。':'请选择对应日期和摊号，点选后填入下方资料。'):'未找到匹配项，可换个关键词或在下方手动填写。';
  }
  // Also recognise exact names and handles entered in the original manual fields.
  function matchField(k){
    clearTimeout(timer);pendingField='';
    if(f.code.value||id||!form.isConnected)return;
    const raw=f[k].value.trim(),q=k==='xAccount'?account(raw):raw;
    if(!q)return;
    const hits=searchCircles(q,dateScope,8).filter(h=>h.exact);
    if(!hits.length)return;
    const choices=hits.map(h=>circleChoice(h.key));
    if(choices.length===1){
      const row=choices[0];
      f.day.value=row.day;f.code.value=row.code;
      fill(row);show(row);matchedField=k;
    }else{
      hint.textContent='有多个同名摊位，请选择日期和摊号，也可保留手填记录。';
      optionsFor(matchesBox,choices);
    }
  }
  f.circleQuery.oninput=()=>{
    pendingField='';clearMessage();
    if(searchFilled&&!id&&selectedKey===f.day.value+f.code.value){
      f.code.value='';fill({});show({code:'待定'});
    }
    searchFilled=false;selectedKey='';optionsFor(box,[]);clearTimeout(timer);
    if(!f.circleQuery.value.trim()){message.textContent=defaults;return}
    message.textContent='正在匹配全场目录…';
    timer=setTimeout(()=>{if(form.isConnected)lookup()},180);
  };
  f.circleQuery.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();lookup()}};
  function normalizeCode(){
    const row=resolveCircle(f.code.value,+f.day.value,id);
    if(row.name&&!row.error)f.code.value=row.code;
  }
  f.code.oninput=()=>{resetSearch();inspect()};
  f.code.onblur=normalizeCode;
  f.day.onchange=()=>{
    dateScope=+f.day.value;
    const address=orderAddress(f.code.value);
    if(address?.day)f.code.value=address.rest;
    resetSearch();inspect();normalizeCode();
  };
  for(const k of fields)f[k].oninput=()=>{
    clearTimeout(timer);pendingField='';
    delete auto[k];manual.add(k);clearMessage();
    if(matchedField===k){
      f.code.value='';fill({});matchedField='';
    }
    if(searchFilled||f.circleQuery.value)resetSearch();
    if(!id&&!f.code.value&&k!=='hall'){
      show({code:'待定'});
      pendingField=k;
      timer=setTimeout(()=>matchField(k),260);
    }
  };
  // When editing, only refresh fields still identical to the old catalogue entry.
  if(id){
    const old=resolveCircle(f.code.value,+f.day.value,id);
    Object.assign(auto,{hall:old.hall,name:old.name,circle:old.circle,xAccount:old.handle});
    show(old);
  }else inspect();
  return ()=>{
    if(pendingField)matchField(pendingField);
    if(f.circleQuery.value.trim()&&!selectedKey){
      lookup();
      if(!selectedKey)return {error:'请先点选搜索结果，或清空全场搜索后手动填写。'};
    }
    const row=resolveCircle(f.code.value,+f.day.value,id);
    if(row.duplicate)return {error:'该摊位已在清单中，请使用已有摊位。'};
    if(row.error)return row;
    if(row.code!=='待定')fill(row);
    return row;
  };
}
