'use strict';
// Replaced at package time. Only these local, read-only resources enter Cache Storage.
const VERSION='__COMIPATH_BUILD__';
const HASHES=__COMIPATH_ASSETS__;
const names=Object.keys(HASHES);
const root=new URL(self.registration.scope);
const prefix='comipath-c109-'+encodeURIComponent(root.pathname)+'-';
const cacheId=prefix+VERSION;
const urlFor=name=>new URL(name,root).href;
const entries=new Map(names.map(name=>[urlFor(name),name]));
const encoder=new TextDecoder();
let work;
async function send(type,data={}){
  const windows=await self.clients.matchAll({includeUncontrolled:true,type:'window'});
  for(const tab of windows){
    if(tab.url.startsWith(root.href))tab.postMessage({app:'ComiPath',version:VERSION,type,total:names.length,...data});
  }
}
async function fetchVerified(name){
  // Static hosts may redirect /index.html to /. Fetch the canonical URL once.
  const page=name==='index.html';
  const response=await fetch(page?root.href:urlFor(name),{credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(response.status!==200 || response.type!=='basic')throw Error(name);
  const data=await response.clone().arrayBuffer();
  if(page){
    // Refuse login/permission pages even if the host responds with a 200.
    if(!encoder.decode(data).includes('<meta name="comipath-build" content="'+VERSION+'">'))throw Error(name);
  }else{
    const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
    if(id!==HASHES[name])throw Error(name);
  }
  return response;
}
async function missing(cache){
  const have=new Set((await cache.keys()).map(k=>k.url));
  return names.filter(name=>!have.has(urlFor(name)));
}
async function populate(){
  const cache=await caches.open(cacheId);
  const todo=await missing(cache);
  let count=names.length-todo.length,failed='';
  await send('progress',{count});
  async function next(){
    while(todo.length&&!failed){
      const name=todo.shift();
      try{
        const file=await fetchVerified(name);
        await cache.put(urlFor(name),file);
        count++;
        if(count%5===0||count===names.length)await send('progress',{count});
      }catch(e){failed=e.name==='QuotaExceededError'?'quota':name}
    }
  }
  await Promise.all(Array.from({length:5},next));
  if(failed||(await missing(cache)).length){
    await send('failed',{file:failed,count});
    throw Error('Incomplete ComiPath cache: '+failed);
  }
}
function prepare(){
  if(!work)work=populate().finally(()=>{work=null});
  return work;
}
// A failed update never displaces the previous working version. Already verified
// files can be reused on retry. Do not take over open windows during updates.
self.addEventListener('install',event=>event.waitUntil(prepare()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheId);
  if((await missing(cache)).length)await prepare();
  for(const key of await caches.keys()){
    if(key.startsWith(prefix)&&key!==cacheId)await caches.delete(key);
  }
  await self.clients.claim();
  await send('active');
})()));
self.addEventListener('message',event=>{
  if(event.data?.app!=='ComiPath'||!event.ports[0])return;
  event.waitUntil((async()=>{
    const reply=event.ports[0];
    try{
      if(event.data.type==='repair')await prepare();
      const gap=await missing(await caches.open(cacheId));
      reply.postMessage({version:VERSION,total:names.length,count:names.length-gap.length});
    }catch(e){reply.postMessage({error:true})}
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==root.origin)return;
  url.search='';url.hash='';
  const name=url.href===root.href?'index.html':entries.get(url.href);
  if(!name)return;
  event.respondWith((async()=>{
    try{
      const cache=await caches.open(cacheId);
      const hit=await cache.match(urlFor(name),{ignoreVary:true});
      if(hit)return hit;
      const replacement=await fetchVerified(name);
      try{await cache.put(urlFor(name),replacement.clone())}catch{}
      return replacement;
    }catch{
      return fetch(req);
    }
  })());
});
