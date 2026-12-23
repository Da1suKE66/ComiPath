'use strict';
// The selected destination is durable. Transient permission and I/O failures
// must never forget it or redirect pending edits to another JSON file.
const jsonStateKey=storageKey+'.writer';
let filesOpening;
function fileStore(key,value){
  if(!filesOpening)filesOpening=new Promise((resolve,reject)=>{
    const req=indexedDB.open(GUIDE.demo?'comipath-demo-files':'comipath-c109-files',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('files');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  return filesOpening.then(db=>new Promise((resolve,reject)=>{
    const write=value!==undefined;
    const tx=db.transaction('files',write?'readwrite':'readonly'),store=tx.objectStore('files');
    const req=write?store.put(value,key):store.get(key);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  }));
}
function savedState(){
  try{return JSON.parse(localStorage.getItem(jsonStateKey)||'null')}catch{return null}
}
function noteState(){
  const {target,stamp,dirty}=jsonSync;
  if(!target||!localOK)return;
  try{localStorage.setItem(jsonStateKey,JSON.stringify({id:target.id,stamp,dirty,schema:jsonVersion}))}catch{}
}
function stamp(file){return file.lastModified+'/'+file.size}
function jsonConflict(){
  const e=new Error('文件和网页里都有更改。请选择要保留的版本，当前文件尚未被覆盖。');
  e.name='FileConflict';return e;
}
function pauseJSON(error){
  const s=jsonSync;
  const permission=s.target?.kind==='external'&&(error.name==='NotAllowedError'||error.name==='SecurityError');
  s.blocked=permission?'permission':error.name==='FileConflict'?'conflict':'io';
  s.error=permission?'需要重新授权原文件。授权后会继续自动保存，无需重新选择。':
    error.name==='NotFoundError'?'找不到原文件。请恢复原文件或点击「重选文件」。':
    error.name==='QuotaExceededError'?'本机存储空间不足。请清理空间或重选文件。':
    ['Error','FileConflict'].includes(error.name)?error.message:'无法读写当前 JSON。请检查文件权限和剩余空间。';
  s.busy=false;
  syncLabel();
  notify(s.error);
}
function refreshWriter(){
  syncLabel();
  if($('#small[open] #jsonPanel'))openJSON();
}
// A browser without writable private file handles can still persist a named
// JSON File in IndexedDB. Such a file is explicitly labelled in the UI.
function managedHandle(name){
  const key='json:'+name;
  return {
    name,
    async getFile(){return (await fileStore(key))||new File([],name,{lastModified:0,type:'application/json'})},
    async createWritable(){
      let contents;
      return {write:async data=>{contents=data},abort:async()=>{},
        close:async()=>{await fileStore(key,new File([contents],name,{type:'application/json'}))}};
    }
  };
}
async function browserDestination(name){
  const id='browser:'+name;
  if(navigator.storage?.getDirectory){
    // Some local HTML viewers expose getDirectory but deny it for file URLs.
    // Only the initial choice can use the fallback. Never switch on reconnect.
    let dir;
    try{dir=await navigator.storage.getDirectory()}
    catch(e){if(!['SecurityError','NotAllowedError','NotSupportedError'].includes(e.name))throw e}
    if(dir){
      const h=await dir.getFileHandle(name,{create:true});
      if(typeof h.createWritable==='function')return {id,name,kind:'private',handle:h};
    }
  }
  return {id,name,kind:'managed',handle:managedHandle(name)};
}
async function rememberDestination(target){
  const {id,name,kind,handle}=target;
  await fileStore('selected',kind==='external'?{id,name,kind,handle}:{id,name,kind});
}
async function getDestination(){
  const last=await fileStore('selected');
  if(!last){
    if(savedState()?.id?.startsWith('external:'))throw new Error('原文件的连接信息已丢失。请重选原文件，网页不会改存到其他位置。');
    const target=await browserDestination(jsonName);
    await rememberDestination(target);
    return target;
  }
  if(last.kind==='external')return last;
  if(last.kind==='managed')return {...last,handle:managedHandle(last.name)};
  const dir=await navigator.storage.getDirectory();
  return {...last,handle:await dir.getFileHandle(last.name)};
}
function establish(target,file){
  const s=jsonSync;
  s.target=target;s.handle=target.handle;s.stamp=stamp(file);
  s.blocked=s.error='';s.dirty=false;
  noteState();
}
async function commitFile(h,content,expected){
  if(stamp(await h.getFile())!==expected)throw jsonConflict();
  const out=await h.createWritable();
  try{
    await out.write(content);
    if(stamp(await h.getFile())!==expected)throw jsonConflict();
    await out.close();
  }catch(e){
    try{await out.abort()}catch{}
    throw e;
  }
  return h.getFile();
}
function writeJSON(){
  const s=jsonSync,h=s.handle;
  s.dirty=true;noteState();
  if(!h||s.blocked){syncLabel();return s.queue}
  const rev=++s.revision,stale=()=>rev!==s.revision||s.handle!==h;
  s.busy=true;syncLabel();
  s.queue=s.queue.then(async()=>{
    if(stale())return;
    const json=await encodeJSON(plan);
    if(stale())return;
    const file=await commitFile(h,json,s.stamp);
    if(h!==s.handle)return;
    s.stamp=stamp(file);
    if(!stale())s.dirty=false;
    noteState();
  }).catch(e=>{
    if(!stale())pauseJSON(e);
  }).finally(()=>{
    if(!stale()){s.busy=false;refreshWriter()}
  });
  return s.queue;
}
// Reconnect never calls a file picker. A browser permission prompt must be
// initiated by a click on the existing handle, not by opening another one.
async function resumeJSON(fromClick=false){
  const s=jsonSync;
  s.busy=true;syncLabel();
  try{
    if(!s.target){
      const target=await getDestination(),cache=savedState();
      const localChanges=s.dirty;
      s.target=target;s.handle=target.handle;
      if(cache?.id===target.id){
        s.stamp=cache.stamp;s.dirty=localChanges||!!cache.dirty;
      }
    }
    const h=s.handle;
    if(!h)throw new Error('无法访问先前选定的文件，请检查存储权限。');
    if(s.target.kind==='external'){
      const opts={mode:'readwrite'};
      const access=fromClick?await h.requestPermission(opts):await h.queryPermission(opts);
      if(access!=='granted')throw new DOMException('需要文件授权','NotAllowedError');
    }
    const file=await h.getFile(),actual=stamp(file);
    s.blocked=s.error='';
    if(s.dirty){
      if(!s.stamp&&!file.size)s.stamp=actual;
      if(!s.stamp||s.stamp!==actual)throw jsonConflict();
      return await writeJSON();
    }
    if(!file.size){
      if(s.stamp&&actual!==s.stamp)throw jsonConflict();
      s.stamp=actual;return await writeJSON();
    }
    // A clean, unchanged file can reuse the already decoded photos and plan.
    let upgrade=false;
    if(s.stamp!==actual||!localOK||!localStorage.getItem(storageKey)||savedState()?.schema!==jsonVersion){
      const data=decodeJSON(await file.text());
      upgrade=data.version<jsonVersion;
      await restoreJSON(data);
    }
    establish(s.target,file);
    if(upgrade)await writeJSON();
  }catch(e){pauseJSON(e)}
  finally{s.busy=false;refreshWriter()}
}
async function startJSON(){
  const main=$('main');
  main.inert=true;$('#sync').disabled=true;
  try{await resumeJSON()}finally{main.inert=false;$('#sync').disabled=false}
}

async function runFileAction(task){
  const dlg=$('#small'),prevent=e=>e.preventDefault();
  dlg.addEventListener('cancel',prevent);
  dlg.dataset.writing='yes';
  for(const b of dlg.querySelectorAll('button'))b.disabled=true;
  const s=jsonSync;
  try{
    await task();
    refreshData();
    if(!s.error)dlg.close();
  }catch(e){
    openJSON(e.name==='Error'||e.name==='FileConflict'?e.message:'未能切换文件，原保存位置保持不变。');
  }finally{
    delete dlg.dataset.writing;dlg.removeEventListener('cancel',prevent);
    if(dlg.open&&$('#jsonPanel')&&s.error)openJSON();
    else for(const b of dlg.querySelectorAll('button'))b.disabled=false;
  }
}
async function switchDestination(target,file,mode){
  const s=jsonSync,old=s.target;
  if(stamp(await target.handle.getFile())!==stamp(file))throw jsonConflict();
  const data=mode==='read'?decodeJSON(await file.text()):null;
  if(!data){
    file=await commitFile(target.handle,await encodeJSON(plan),stamp(file));
  }
  await rememberDestination(target);
  try{
    if(data)await restoreJSON(data);
  }catch(e){
    if(old)await rememberDestination(old);
    throw e;
  }
  establish(target,file);syncLabel();
  if(data&&data.version<jsonVersion)await writeJSON();
  notify('正在自动保存到 '+target.name);
}
async function proposeDestination(target,conflict=false){
  const file=await target.handle.getFile();
  if(!file.size&&!conflict){
    await runFileAction(()=>switchDestination(target,file,'write'));return;
  }
  let data;
  try{data=decodeJSON(await file.text())}catch{}
  showSmall(dialogHead(conflict?'选择保留的进度':'文件已有内容')+`<div class="jsonBody">
    <h3>${esc(target.name)}</h3>
    ${data?jsonStats(data.next):''}
    <p>${data?'可读取这份文件的计划，或用当前网页的进度覆盖文件。':'这份文件不是可读取的 C109 存档。覆盖会替换原有内容。'}操作后将持续自动保存到该文件。</p>
    <button class="link" id="copyBefore">${icon('HardDriveDownload')}先下载当前副本</button>
    <p id="jsonMessage" role="status"></p>
    ${data?'<button class="primary" id="useSelected">读取文件并使用</button>':''}
    <button class="outline" id="replaceJSON">用当前进度覆盖并使用</button>
    ${btn('json','','取消','link')}
  </div>`);
  $('#copyBefore').onclick=e=>downloadJSON(e.currentTarget);
  if(data)$('#useSelected').onclick=()=>runFileAction(()=>switchDestination(target,file,'read'));
  $('#replaceJSON').onclick=()=>runFileAction(()=>switchDestination(target,file,'write'));
}
async function chooseBrowserFile(){
  showSmall(dialogHead('重选浏览器内的文件')+`<form id="chooseBrowser" class="jsonBody">
    <p>填写文件名。新文件将保存当前进度，已有文件会先显示预览。浏览器内的文件可通过「下载副本」另存到设备。</p>
    <input class="plain" name="filename" aria-label="JSON 文件名" value="${jsonName}" maxlength="80" required>
    <button class="primary" type="submit">使用此文件</button>
    ${btn('json','','取消','link')}
  </form>`);
  $('#chooseBrowser').onsubmit=async e=>{
    e.preventDefault();
    const name=e.currentTarget.elements.filename.value.trim().replace(/\.json$/i,'')+'.json';
    if(name==='.json'||/[\\/:*?"<>|\u0000-\u001f]/.test(name)){
      openJSON('请使用不含路径或特殊符号的文件名。');return
    }
    try{await proposeDestination(await browserDestination(name))}
    catch{openJSON('无法访问浏览器存储区，原保存位置保持不变。')}
  };
}
async function connectJSON(){
  if(typeof window.showSaveFilePicker!=='function')return chooseBrowserFile();
  try{
    const h=await window.showSaveFilePicker({suggestedName:jsonName,excludeAcceptAllOption:true,
      types:[{description:'ComiPath JSON',accept:{'application/json':['.json']}}]});
    if(!/\.json$/i.test(h.name))throw new Error('请使用 .json 后缀的文件。');
    await proposeDestination({id:'external:'+Date.now(),name:h.name,kind:'external',handle:h});
  }catch(e){
    if(e.name!=='AbortError')openJSON('未能选择文件。原保存位置保持不变。');
  }
}
