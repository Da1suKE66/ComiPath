'use strict';
// The browser's own records use IndexedDB keys. A JSON file embeds the image bytes
// so that restoring on another device never depends on the source browser.
const jsonSync={target:null,handle:null,stamp:'',error:'',blocked:'',dirty:false,busy:false,revision:0,queue:Promise.resolve()};
const jsonName=GUIDE.demo?'ComiPath-demo.json':'C109-逛展手帐.json';
const readImage=file=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(new Error('图片读取失败，请检查原图是否可用。'));
  reader.readAsDataURL(file);
});
async function localImage(key){
  const blob=await photoTx('readonly',store=>store.get(key));
  if(!blob)throw new Error('有图片在本机找不到，已停止保存。请在摊位中重新添加或移除失效的图片。');
  return readImage(blob);
}
async function encodeJSON(records,load=localImage){
  const snapshot=upgradeRecords(JSON.parse(JSON.stringify(records)));
  syncOrderPriorities(snapshot);hydrateClients(snapshot);
  const booths=[];
  for(const b of placesFor(snapshot)){
    const r=snapshot[b.id]||null;
    if(r?.photos){
      const photos=[];
      for(const p of r.photos)photos.push({kind:p.kind,data:await load(p.key)});
      r.photos=photos;
    }
    booths.push({...b,plan:r});
  }
  return JSON.stringify({format:'ComiPath',version:jsonVersion,event:'C109',savedAt:new Date().toISOString(),booths,signatures:snapshot.$signatures||[]},null,2)+'\n';
}
function decodeJSON(raw){
  let doc;
  try{doc=JSON.parse(raw.replace(/^\uFEFF/,''))}
  catch{throw new Error('无法解析 JSON，请确认文件完整。')}
  const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  check(doc?.format==='ComiPath'&&Number.isInteger(doc.version)&&doc.version>=1&&doc.version<=jsonVersion&&doc.event==='C109','请选择由这份 C109 手帐保存的 JSON 文件。');
  const required=doc.version===1?GUIDE.booths:baseRows;
  check(Array.isArray(doc.booths)&&(doc.version===1?doc.booths.length===required.length:doc.booths.length>=required.length),'摊位清单不完整，已取消导入。');
  const ids=new Set(),first=new Set(),entries=new Set(),next={},uploads=[];
  function readSignature(v){
    check(object(v)&&signStates.includes(v.status)&&[v.signer,v.inscription,v.note].every(s=>typeof s==='string'),'签名资料格式不正确。');
    check(v.time===undefined||v.time===''||typeof v.time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v.time),'签名时间不正确。');
    return {time:v.time||'',signer:v.signer,inscription:v.inscription,note:v.note,status:v.status};
  }
  for(const b of doc.booths){
    check(object(b)&&typeof b.id==='string','摊位格式不正确。');
    let ref=fixedRows.get(b.id),custom;
    if(!ref&&doc.version>=2){
      const c=b.plan?.custom;
      check(object(c)&&['temp','company'].includes(c.kind)&&/^(temp|company)-[a-z0-9-]+$/.test(b.id)&&b.id.startsWith(c.kind+'-')&&
        days.includes(c.day)&&[...(c.kind==='company'?companyHalls:halls),'待定'].includes(c.hall)&&
        [c.name,c.code,c.circle,c.xAccount].every(v=>typeof v==='string')&&c.name.trim()&&
        (!c.xAccount||account(c.xAccount)===c.xAccount),'自定义摊位信息不完整。');
      const desk=parseDesk(c.code,c.kind==='company');
      check(desk&&desk.code===c.code&&(!desk.hall||desk.hall===c.hall),'摊位编号与展馆不匹配。');
      custom={kind:c.kind,day:c.day,name:c.name,hall:c.hall,code:c.code,circle:c.circle,xAccount:c.xAccount};
      ref=customBooth(b.id,custom);
    }
    check(ref&&!ids.has(b.id)&&b.day===ref.day&&b.hall===ref.hall&&b.code===ref.code,'存在未知、重复或不匹配的摊号。');
    ids.add(b.id);
    const src=b.plan;
    if(src===null)continue;
    const valid=ok=>check(ok,b.id+' 的计划或商品数据格式不正确。');
    valid(object(src));
    const text=v=>{valid(v===undefined||typeof v==='string');return v||''};
    const flag=v=>{valid(v===undefined||typeof v==='boolean');return !!v};
    const choice=(v,list,defaultValue='')=>{
      if(v===undefined)return defaultValue;
      valid(list.includes(v));return v;
    };
    const item=v=>{
      valid(object(v));
      valid(v.price===''||(Number.isSafeInteger(v.price)&&v.price>=0&&v.price<=999999999));
      valid(Number.isSafeInteger(v.qty)&&v.qty>=0&&v.qty<=9999);
      const out={price:v.price,qty:v.qty,bought:flag(v.bought)};
      if(v.boughtQty!==undefined){
        valid(Number.isSafeInteger(v.boughtQty)&&v.boughtQty>=0&&v.boughtQty<=v.qty);
        setBoughtQty(out,v.boughtQty);
      }
      return out;
    };
    const legacy=doc.version<5&&flag(src.star);
    const r={inPlan:legacy||flag(src.inPlan),liked:legacy||flag(src.liked),bookmarked:flag(src.bookmarked),
      prio:choice(src.prio,['',...priorities]),done:flag(src.done),
      note:text(src.note),paper:choice(src.paper,states,states[0]),books:choice(src.books,states,states[0]),
      way:choice(src.way,['',...ways,oldPaperName]),jackpot:text(src.jackpot),goods:[],photos:[]};
    valid(!r.prio||r.inPlan);
    if(src.importance)r.importance=choice(src.importance,['必去','选去','可去']);
    if(src.visitTime)r.visitTime=choice(src.visitTime,['早鸟','午前']);
    if(src.autoOrderPrio!==undefined)r.autoOrderPrio=flag(src.autoOrderPrio);
    if(src.routeIndex!==undefined){
      valid(Number.isSafeInteger(src.routeIndex)&&src.routeIndex>0);
      r.routeIndex=src.routeIndex;
    }
    if(custom)r.custom=custom;else valid(!src.custom);
    for(const key of ['orders','alarms']){
      if(src[key]===undefined)continue;
      valid(Array.isArray(src[key]));
      r[key]=src[key].map(v=>{
        valid(object(v)&&typeof v.id==='string'&&/^[a-z0-9-]+$/.test(v.id)&&!entries.has(v.id));
        entries.add(v.id);
        const basic={id:v.id,note:text(v.note)};
        if(key==='orders'){
          const {price,qty}=item(v);
          valid(qty>0&&text(v.product).trim()&&text(v.customer).trim()&&orderStates.includes(v.status));
          valid(v.customerNo===undefined||validClientNo(v.customerNo));
          const order={...basic,product:v.product,customer:v.customer,status:v.status,price,qty,paid:flag(v.paid)};
          if(v.customerNo)order.customerNo=v.customerNo;
          if(v.signature!==undefined)order.signature=readSignature(v.signature);
          return order;
        }
        valid(text(v.title).trim()&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text(v.time))&&leads.includes(v.lead));
        return {...basic,title:v.title,time:v.time,lead:v.lead,done:flag(v.done),seen:flag(v.seen)};
      });
    }
    if(r.prio==='首摊'){
      check(!first.has(b.day),'Day '+b.day+' 存在多个首摊，请核对文件。');
      first.add(b.day);
    }
    for(const k of Object.keys(products)){
      const key=k+'Item';
      if(src[key]!==undefined)r[key]=item(src[key]);
    }
    valid(src.goods===undefined||Array.isArray(src.goods));
    for(const g of src.goods||[]){
      valid(object(g)&&types.includes(g.type));
      r.goods.push({...item(g),type:g.type,name:text(g.name),note:text(g.note)});
    }
    valid(src.photos===undefined||Array.isArray(src.photos));
    for(const p of src.photos||[]){
      valid(object(p)&&['paper','general'].includes(p.kind)&&typeof p.data==='string');
      const comma=p.data.indexOf(','),prefix=p.data.slice(0,comma);
      valid(/^data:image\/[a-z0-9.+-]+;base64$/i.test(prefix));
      let binary;
      try{binary=atob(p.data.slice(comma+1))}catch{valid(false)}
      valid(binary.length>0);
      const bytes=new Uint8Array(binary.length);
      for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
      const key=Date.now()+'-'+uploads.length+'-'+Math.random().toString(36).slice(2);
      uploads.push({key,file:new Blob([bytes],{type:prefix.slice(5,-7)})});
      r.photos.push({kind:p.kind,key});
    }
    next[b.id]=r;
  }
  check(required.every(b=>ids.has(b.id)),'缺少原始摊位记录。');
  check(doc.signatures===undefined||Array.isArray(doc.signatures),'签名清单格式不正确。');
  if(doc.signatures?.length)next.$signatures=doc.signatures.map(s=>{
    const row=readSignature(s);
    check(typeof s.id==='string'&&/^[a-z0-9-]+$/.test(s.id)&&!entries.has(s.id)&&days.includes(s.day)&&
      ['self','proxy'].includes(s.owner)&&typeof s.meeting==='string'&&typeof s.product==='string'&&s.product.trim()&&
      Number.isSafeInteger(s.qty)&&s.qty>0&&s.qty<=9999&&typeof s.boothId==='string'&&
      (s.boothId?ids.has(s.boothId):s.signer.trim()),'签名记录不完整或关联摊位不存在。');
    entries.add(s.id);
    if(s.owner==='proxy'){
      check(typeof s.customer==='string'&&s.customer.trim()&&validClientNo(s.customerNo),'代购签名缺少委托人资料。');
      row.customer=s.customer;row.customerNo=s.customerNo;
    }
    return {...row,id:s.id,owner:s.owner,day:s.day,boothId:s.boothId,meeting:s.meeting,product:s.product,qty:s.qty};
  });
  upgradeRecords(next);syncOrderPriorities(next);hydrateClients(next);
  return {next,uploads,version:doc.version,date:new Date(doc.savedAt)};
}

async function downloadJSON(button){
  button.disabled=true;
  const original=button.innerHTML;
  button.textContent='准备中…';
  try{
    const str=await encodeJSON(plan);
    const url=URL.createObjectURL(new Blob([str],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url;a.download=jsonName;a.hidden=true;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    if(button.isConnected){
      const msg=$('#jsonMessage');
      if(msg){msg.textContent='已发起下载，请在设备中查看 JSON 文件。';msg.classList.remove('warn')}
    }
  }catch(e){
    if(button.isConnected)openJSON(e.name==='Error'?e.message:'制作备份失败，请检查本机图片或可用空间。')
  }finally{button.disabled=false;button.innerHTML=original}
}

function jsonStats(records){
  const values=Object.values(records);
  const n=values.filter(r=>r.inPlan).length,photos=values.reduce((sum,r)=>sum+(r.photos?.length||0),0);
  return `<div class="jsonStats"><span><strong>${placesFor(records).length}</strong>全部摊位</span><span><strong>${n}</strong>计划摊位</span><span><strong>${photos}</strong>图片</span></div>`;
}
function openJSON(problem=''){
  const s=jsonSync,external=s.target?.kind==='external';
  const msg=problem||s.error;
  const status=s.error?'等待处理':s.busy?'正在保存':s.handle?'自动保存中':'等待连接';
  const help=external?'已记住这个文件。重新打开时会自动连接，浏览器要求授权时只需恢复权限。':
    '保存在当前浏览器的本地文件区，清除网站数据会删除这里的文件。'+
    (typeof window.showSaveFilePicker==='function'?'点击「重选文件」可指定电脑上的 JSON。':'可重选浏览器内的文件，或下载一份副本。');
  const retry=s.blocked==='permission'?'恢复原文件授权':s.blocked==='conflict'?'核对两个版本':'重试原文件';
  showSmall(dialogHead('JSON 自动保存')+`<div class="jsonBody" id="jsonPanel">
    <div class="activeJSON">
      <div class="fileLine ${s.error?'paused':''}">${icon(s.error?'TriangleAlert':s.busy?'HardDrive':'CircleCheck')}<b>${status}</b> · ${external?'指定文件':'浏览器本地文件'}</div>
      <strong>${esc(s.target?.name||jsonName)}</strong>
      <p>${help}</p>
    </div>
    <p class="${msg?'warn':''}" role="status" id="jsonMessage">${esc(msg)}</p>
    ${s.error?`<button class="primary" id="retryJSON">${icon('RefreshCcw')}${retry}</button>`:''}
    <button class="${s.error?'outline':'primary'}" id="jsonLink" ${s.busy?'disabled':''}>${icon('Save')}重选文件</button>
    ${external?`<button class="link" id="localFile" ${s.busy?'disabled':''}>切换至浏览器内的文件</button>`:''}
    ${jsonStats(plan)}
    <div class="fileActions">
      <button class="outline" id="downloadJSON">${icon('HardDriveDownload')}下载副本</button>
      <button class="outline" id="importJSON" ${s.busy||s.error?'disabled':''}>${icon('FileText')}导入 JSON</button>
      <input type="file" accept=".json,application/json" id="jsonInput" hidden>
    </div>
    <p>导入会将进度写入当前文件。下载副本和导入都不会更改保存位置。</p>
  </div>`);
  $('#jsonLink').onclick=connectJSON;
  if(external)$('#localFile').onclick=chooseBrowserFile;
  if(s.error)$('#retryJSON').onclick=async()=>{
    if(s.blocked==='conflict'){
      try{await proposeDestination(s.target,true)}catch{openJSON('无法读取文件，请检查文件是否还在原位置。')}
    }else await runFileAction(()=>resumeJSON(true));
  };
  $('#downloadJSON').onclick=e=>downloadJSON(e.currentTarget);
  const input=$('#jsonInput');
  $('#importJSON').onclick=()=>input.click();
  input.onchange=async()=>{
    const file=input.files?.[0];if(!file)return;
    $('#jsonMessage').textContent='正在检查文件…';
    try{
      const data=decodeJSON(await file.text());
      if(input.isConnected&&$('#small').open)previewJSON(data,file.name);
    }catch(e){
      if(input.isConnected&&$('#small').open)openJSON(e.name==='Error'?e.message:'无法读取这个 JSON 文件。');
    }
  };
}
function previewJSON(data,name){
  const previous=plan;
  showSmall(dialogHead('确认导入 JSON')+`<div class="jsonBody">
    <h3>${esc(name)}</h3>
    ${Number.isFinite(data.date.getTime())?`<p>保存于 ${esc(data.date.toLocaleString('zh-CN',{hour12:false}))}</p>`:''}
    ${jsonStats(data.next)}
    <p>导入会替换本机的计划、备注、照片、自建摊位、代购、签名和提醒，并自动写入「${esc(jsonSync.target?.name||jsonName)}」。保存位置不变，建议先下载当前备份。</p>
    <button class="link" id="oldJSON">${icon('HardDriveDownload')}下载当前备份</button>
    <p id="jsonMessage" role="status"></p>
    </div><div class="foot">${btn('json','','取消','outline')}<button id="restoreJSON" class="primary">确认替换</button></div>`);
  $('#oldJSON').onclick=e=>downloadJSON(e.currentTarget);
  $('#restoreJSON').onclick=async()=>{
    if(previous!==plan){openJSON('当前记录已更新，请重新选择文件。');return}
    const dlg=$('#small');
    for(const b of dlg.querySelectorAll('button'))b.disabled=true;
    $('#jsonMessage').textContent='正在恢复记录…';
    try{
      await restoreJSON(data);
      await writeJSON();
      dlg.close();refreshData();
      notify(jsonSync.error?'已导入，等待写入 JSON':'已导入并保存到当前 JSON');
    }catch{
      openJSON('本机存储空间或权限不足，导入未完成，原有数据已保留。');
    }
  };
}
async function restoreJSON({next,uploads}){
  const previous=plan;
  const remove=keys=>keys.length?photoTx('readwrite',store=>{for(const key of keys)store.delete(key)}):Promise.resolve();
  if(uploads.length)await photoTx('readwrite',store=>{for(const p of uploads)store.add(p.file,p.key)});
  try{
    if(previous!==plan)throw new Error('记录已更新');
    if(localOK)localStorage.setItem(storageKey,JSON.stringify(next));
  }catch(e){
    await remove(uploads.map(p=>p.key)).catch(()=>{});throw e;
  }
  plan=next;rebuildPlaces();
  if(localOK)await remove(Object.values(previous).flatMap(r=>(r.photos||[]).map(p=>p.key))).catch(()=>{});
}
