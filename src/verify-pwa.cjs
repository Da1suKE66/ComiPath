/* node src/verify-pwa.cjs [archive.zip]
 * A disposable Chrome profile simulates touch and phone widths. No user JSON,
 * installed browser profile or external server is involved. */
'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),http=require('node:http');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const archive=path.resolve(process.argv[2]||path.join(__dirname,'../build/ComiPath-C109-PWA.zip'));
const circle='2-东1-ア16ab',company='company-pwa-demo';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml',
  '.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.txt':'text/plain'};
async function unpack(dir){
  execFileSync('unzip',['-q',archive,'-d',dir]);
  const entries=await fs.readdir(dir,{recursive:true,withFileTypes:true});
  const index=entries.filter(f=>f.isFile()&&f.name==='index.html');
  assert.equal(index.length,1,'Expected a single web root in the archive');
  const files=new Map();
  for(const f of entries){
    if(!f.isFile()||!types[path.extname(f.name)])continue;
    const full=path.join(f.parentPath,f.name),rel=path.relative(index[0].parentPath,full);
    if(rel.startsWith('../')||rel.startsWith('__MACOSX/'))continue;
    assert(!/\.json$/i.test(rel)||f.name==='manifest.json','Unexpected JSON in web root: '+rel);
    files.set('/'+rel,await fs.readFile(full));
  }
  return files;
}
async function serve(files){
  const server=http.createServer((req,res)=>{
    const key=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const name=key==='/'?'/index.html':key,bytes=files.get(name);
    if(!bytes){res.writeHead(404).end();return}
    // Disable the ordinary HTTP cache. Later navigation must use the service worker.
    res.writeHead(200,{'Content-Type':types[path.extname(name)],'Cache-Control':'no-store'}).end(bytes);
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  return server;
}
async function stop(server){
  if(server?.listening)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});
}

async function checkCache(p,files){
  const {worker,names,resources,build}=await p.evaluate(async()=>{
    const worker=(await navigator.serviceWorker.ready).active.scriptURL;
    const names=(await caches.keys()).filter(n=>n.startsWith('comipath-')),resources={};
    for(const name of names){
      const cache=await caches.open(name);
      for(const request of await cache.keys()){
        const url=new URL(request.url),response=await cache.match(request);
        if(url.origin!==location.origin||!response?.ok)throw Error('Invalid cache entry '+url);
        const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
        resources[decodeURIComponent(url.pathname)]=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
      }
    }
    return {worker:new URL(worker).pathname,names,resources,build:document.querySelector('meta[name=comipath-build]').content};
  });
  assert.equal(names.length,1,'Expected exactly one ComiPath cache in the fresh profile');
  assert(build&&names[0].endsWith(build),'Cached build must match the page');
  assert.equal(Object.keys(resources).length,files.size-1,'Cache should contain every static asset except the worker');
  for(const [key,bytes] of files){
    if(key===worker)continue;
    const hash=resources[key]||(key==='/index.html'&&resources['/']);
    assert.equal(hash,createHash('sha256').update(bytes).digest('hex'),'Missing or different cached bytes: '+key);
  }
  console.log('OK: '+Object.keys(resources).length+' cached URLs, runtime files identical to ZIP.');
}

async function checkIcons(p){
  const result=await p.evaluate(async()=>{
    const link=rel=>document.querySelector('link[rel~="'+rel+'"]').href;
    const icon=async url=>{
      if(new URL(url).origin!==location.origin)throw Error('External icon');
      const image=new Image();image.src=url;await image.decode();
      return image.naturalWidth+'x'+image.naturalHeight;
    };
    const url=link('manifest'),res=await fetch(url);
    if(!res.ok)throw Error('Missing manifest');
    const m=await res.json(),sizes=[];
    for(const i of m.icons){
      const shape=await icon(new URL(i.src,url));
      if(!i.sizes.split(/\s+/).includes(shape))throw Error('Icon dimensions do not match '+i.src);
      sizes.push(shape);
    }
    const start=new URL(m.start_url,url);
    return {name:m.name,display:m.display,start:start.pathname,local:start.origin===location.origin,
      ios:document.querySelector('meta[name=apple-mobile-web-app-capable]')?.content,
      touch:await icon(link('apple-touch-icon')),sizes};
  });
  assert(result.name&&result.local&&['/','/index.html'].includes(result.start));
  assert.equal(result.display,'standalone');
  assert.equal(result.ios,'yes');
  assert.equal(result.touch,'180x180');
  for(const size of ['192x192','512x512'])assert(result.sizes.includes(size),'Missing manifest icon '+size);
}

async function importFixture(p){
  const {json,photo}=await p.evaluate(async([id,corp])=>{
    if(Object.keys(plan).length)throw Error('Expected a fresh empty plan');
    const canvas=document.createElement('canvas');canvas.width=7;canvas.height=5;
    canvas.getContext('2d').fillRect(0,0,4,4);
    const photo=canvas.toDataURL('image/png');
    const json=await encodeJSON({
      [id]:{inPlan:true,prio:'首摊',routeIndex:1,note:'导入测试',photos:[{key:'demo',kind:'general'}],
        books:'有',freshItem:{qty:3,price:600,boughtQty:1},
        orders:[{id:'pwa-order',customerNo:5,customer:'测试委托',product:'手动代购',qty:2,price:750,status:'待购',
          paid:false,note:'测试备注',signature:{status:'待签',signer:'测试签名',time:'12:30',inscription:'To A',note:''}}],
        alarms:[{id:'pwa-alarm',title:'猜拳大会',time:'14:00',lead:10,done:false,seen:true,note:''}]},
      [corp]:{inPlan:true,prio:'次摊',routeIndex:2,
        custom:{kind:'company',name:'测试企业',day:2,hall:'南3',code:'2242',circle:'',xAccount:''},
        goods:[{type:'立牌',name:'企业商品',qty:1,price:900,note:'',bought:false}]}
    },async()=>photo);
    return {json,photo};
  },[circle,company]);
  await p.locator('#offlineBar [data-pwa=dismiss]').tap();
  await p.locator('#sync').tap();
  await p.locator('#jsonPanel [data-pwa=panel]').tap();
  await checkLayout(p,'installation panel');
  await p.locator('#offlineInfo [data-pwa=json]').tap();
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.locator('#importJSON').tap()]);
  await chooser.setFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from(json)});
  await p.locator('#restoreJSON').tap();
  await p.locator('#small').waitFor({state:'hidden'});
  return photo;
}

async function checkSave(p,photo,edited){
  const state=await p.evaluate(async([id,corp])=>{
    await jsonSync.queue;
    if(jsonSync.error||jsonSync.dirty||!jsonSync.handle)throw Error('Unfinished local save '+jsonSync.error);
    const file=JSON.parse(await (await jsonSync.handle.getFile()).text());
    const stored=file.booths.find(b=>b.id===id).plan,r=rec(id);
    function read(b){
      const o=b.orders[0];
      return [b.note,boughtQty(b.freshItem),o.customerNo,o.product,o.status,o.paid,o.signature.status,b.alarms[0].title];
    }
    return {live:read(r),saved:read(stored),photo:await localImage(r.photos[0].key),embedded:stored.photos[0].data,
      corporate:file.booths.find(b=>b.id===corp).plan.goods[0].name,total:totals(shoppingLines(2)).sum};
  },[circle,company]);
  const expected=[edited?'离线编辑':'导入测试',edited?2:1,5,'手动代购',edited?'已购':'待购',edited,
    edited?'已签':'待签','猜拳大会'];
  assert.deepEqual(state.live,expected);
  assert.deepEqual(state.saved,expected);
  assert.equal(state.photo,photo);assert.equal(state.embedded,photo);
  assert.equal(state.corporate,'企业商品');assert.equal(state.total,2700);
}

async function checkLayout(p,label){
  for(const width of [320,375,390,430]){
    await p.setViewportSize({width,height:width===320?568:844});
    const bad=await p.evaluate(()=>{
      const errors=[];
      if(document.documentElement.scrollWidth>innerWidth+1)errors.push('document');
      const root=document.activeElement?.closest('dialog[open]')||document.querySelector('dialog[open]')||document;
      for(const el of root.querySelectorAll('button,select,input,textarea')){
        if(el.closest('#surface,.mini-surface,.paperStage,.clientFilters'))continue;
        const box=el.getBoundingClientRect();
        if(box.width&&(box.right>innerWidth+1||box.left<-1))errors.push(el.tagName+' '+(el.id||el.className));
      }
      return errors.slice(0,5);
    });
    assert.deepEqual(bad,[],label+' @'+width+' '+bad.join(', '));
  }
  await p.setViewportSize({width:390,height:844});
}

async function touchFlow(p,files){
  const get=s=>p.locator(s);
  const click=(act,id,root='')=>get(root+' [data-act="'+act+'"]'+(id?'[data-id="'+id+'"]':'')).first().tap();
  const tab=id=>click('tab',id,'#nav');
  const image=async selector=>{
    await get(selector).waitFor({state:'attached'});
    return get(selector).evaluate(async img=>{await img.decode();return new URL(img.src).pathname});
  };
  const paths=ext=>[...files.keys()].filter(k=>k.endsWith(ext)).sort();
  assert.equal(await get('#nav button').count(),4);
  await click('day','2');await click('markFilter','inPlan');
  assert.equal(await get('.booth').count(),2);await checkLayout(p,'booths');
  await click('listMode','map');assert.equal(await get('.mapresult').count(),2);
  const maps=new Set(),halls=await get('#floorChoice option').evaluateAll(items=>items.map(i=>i.value));
  for(const key of halls){
    await get('#floorChoice').selectOption(key);
    maps.add(await image('#sheet img'));
  }
  assert.equal(maps.size,12);assert.deepEqual([...maps].sort(),paths('.svg').filter(k=>k.startsWith('/maps/')));
  await click('mapFocus',circle,'#results');await checkLayout(p,'map');
  await click('tasks',circle,'#focusCard');await checkLayout(p,'tasks');
  await click('edit',circle,'#taskSheet .foot');
  await image('#generalPictures img');await get('#details [name=note]').fill('离线编辑');
  await get('#details button[type=submit]').tap();await click('closeTasks');
  await click('listMode','discover');
  await get('#discoverQuery').fill('2242');await get('#discoverResults .disRow').first().waitFor();
  await checkLayout(p,'catalogue');
  await tab('route');assert.equal(await get('.routeStop').count(),2);
  await image('#routeMap #sheet img');await checkLayout(p,'route');
  await click('journeyView','time');assert.equal(await get('.journeyEvent').count(),2);
  await checkLayout(p,'timeline');
  await tab('orders');assert.equal(await get('.shoppingItem').count(),2);await checkLayout(p,'self');
  const qty=get('#shoppingResults [data-bought-qty]');
  await qty.fill('2');await qty.blur();
  await click('queueView','goods');await checkLayout(p,'proxy');
  await get('#orderList [data-status]').selectOption('已购');await get('#orderList [data-paid]').check();
  await click('queueView','signs');await checkLayout(p,'signature');
  await get('#signResults [data-sign-key]').selectOption('已签');
  await tab('shikishi');await click('paperDay','0');await checkLayout(p,'gallery');
  assert.equal(await get('.paperCard').count(),1);
  if(paths('.jpg').length){
    await get('.paperThumb').first().tap();await image('#paperViewer .paperStage img');
    await get('#paperViewer [data-exit]').tap();
  }
  const photos=await p.evaluate(async()=>{
    const paths=[];
    for(const [key] of Object.values(shikishiPhotos).flat()){
      const img=new Image();img.src=paperPhotoUrl(key);await img.decode();
      paths.push(new URL(img.src).pathname);
    }
    return paths.sort();
  });
  assert.deepEqual(photos,paths('.jpg'));
  console.log('OK: touch workflow, four sections, 12 maps and sample gallery offline at phone widths.');
}

// Exercise unsaved destinations after the initial import and offline reopen.
// Only form submissions should extend the user's personal booth list.
async function checkNewOrderTargets(p){
  const tap=selector=>p.locator(selector).first().tap();
  const field=name=>p.locator('#tripForm [name="'+name+'"]');
  const add=()=>tap('.orderTools [data-act=addOrder]');
  const target=value=>p.waitForFunction(v=>document.querySelector('#tripForm select[name=booth]')?.value===v,value);
  const counts=()=>p.evaluate(()=>[all.length,allEntries('orders').length]);
  const cancel=()=>tap('#trip [data-act=tripClose]');
  const save=async product=>{
    await field('customer').fill('23 测试加单');
    await field('product').fill(product);
    await tap('#tripForm button[type=submit]');
    await p.locator('#trip').waitFor({state:'hidden'});
  };
  const [booths,orders]=await counts();
  await tap('#nav [data-id=orders]');
  await tap('[data-act=queueView][data-id=goods]');
  await add();
  await field('find').fill('示例みな');
  await target('new:2:ア05a');
  await checkLayout(p,'order lookup');
  await cancel();
  assert.deepEqual(await counts(),[booths,orders],'Cancelling a lookup created a record');

  await add();
  await field('find').fill('示例みな');
  await target('new:2:ア05a');
  await save('社团新刊');
  assert.deepEqual(await counts(),[booths+1,orders+1]);
  const id=await p.evaluate(()=>all.find(b=>b.day===2&&b.code==='ア05a')?.id);
  assert.match(id,/^temp-/);
  await add();
  await field('find').fill('@DemoDesk05');
  await target(id);
  await save('同摊加单');
  assert.deepEqual(await counts(),[booths+1,orders+2],'Account lookup duplicated a booth');

  await add();
  await field('find').fill('D2 東1 ア05b');
  await target('new:2:ア05b');
  await cancel();
  await add();
  await tap('#tripForm [data-scope=manual]');
  await field('orderDate').selectOption('2');
  await field('boothName').fill('测试未收录社团');
  await field('boothX').fill('@PwaTestDesk');
  await checkLayout(p,'manual order');
  await save('未定摊号');
  assert.deepEqual(await counts(),[booths+2,orders+3]);

  await tap('#nav [data-id=list]');
  await tap('[data-act=listMode][data-id=discover]');
  await p.locator('#discoverQuery').fill('D2 东1 ア05b');
  await tap('#discoverResults [data-act=circleOrder][data-id="2ア05b"]');
  await target('new:2:ア05b');
  await save('邻摊商品');
  assert.deepEqual(await counts(),[booths+3,orders+4]);
  const saved=await p.evaluate(async()=>{
    await jsonSync.queue;
    if(jsonSync.error||jsonSync.dirty)throw Error('Failed to save new destinations '+jsonSync.error);
    const {next}=decodeJSON(await (await jsonSync.handle.getFile()).text());
    return Object.values(next).filter(r=>r.custom?.kind==='temp').map(r=>({
      ...r.custom,products:r.orders.map(o=>o.product)
    }));
  });
  const desk=code=>saved.find(b=>b.day===2&&b.code===code);
  assert.deepEqual(desk('ア05a')?.products,['社团新刊','同摊加单']);
  assert.deepEqual(desk('ア05b')?.products,['邻摊商品']);
  assert.deepEqual(desk('待定')?.products,['未定摊号']);
  assert.equal(desk('待定').name,'测试未收录社团');
  assert.equal(desk('待定').xAccount,'@PwaTestDesk');
  console.log('OK: offline full catalogue lookup, cancel, account reuse, manual unknown desk, a/b split and direct catalogue order.');
}

// Simulate an incomplete release (a login screen served as an image), then
// a repaired update. All substitutions are in RAM on the ephemeral test server.
async function checkUpdate(page,files,photo){
  const html=files.get('/index.html').toString(),sw=files.get('/sw.js').toString();
  const version=html.match(/name="comipath-build" content="([^"]+)"/)[1];
  const image='/maps/hall-0.svg',valid=files.get(image);
  const release=next=>{
    files.set('/index.html',Buffer.from(html.replace(version,next)));
    files.set('/sw.js',Buffer.from(sw.replace(version,next)));
  };
  const update=()=>page.evaluate(async()=>{
    const reg=await navigator.serviceWorker.ready;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('No update in 20s')),20000);
      reg.addEventListener('updatefound',()=>{
        const job=reg.installing;
        job.addEventListener('statechange',()=>{
          if(['redundant','installed'].includes(job.state)){
            clearTimeout(timer);resolve(job.state);
          }
        });
      },{once:true});
      reg.update().catch(reject);
    });
  });
  release('simulated-broken');
  files.set(image,Buffer.from('<html>Sign in</html>'));
  assert.equal(await update(),'redundant');
  assert.equal(await page.evaluate(async()=>{
    const res=await fetch('/maps/hall-0.svg');
    return (await res.arrayBuffer()).byteLength;
  }),valid.length);
  await checkSave(page,photo,false);
  files.set(image,valid);
  release('simulated-complete');
  assert.equal(await update(),'installed');
  assert.equal(await page.locator('meta[name=comipath-build]').getAttribute('content'),version);
  await checkSave(page,photo,false);
  console.log('OK: incomplete update rejected, old version still usable, new version waits for close.');
}

async function verify(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'comipath-pwa-'));
  let server,browser;
  try{
    const files=await unpack(dir);
    server=await serve(files);
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true});
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
      reducedMotion:'reduce',timezoneId:'Asia/Tokyo',locale:'zh-CN'});
    const errors=[];
    async function open(url,offline){
      const page=await context.newPage();
      page.setDefaultTimeout(8000);
      page.on('pageerror',e=>errors.push(e.message));
      const response=await page.goto(origin+url);
      assert(response.ok(),url+' did not load');
      if(offline)assert(response.fromServiceWorker(),url+' did not boot from the worker');
      await page.waitForFunction(()=>document.documentElement.dataset.offline==='ready',null,{timeout:30000});
      await page.locator('.booth').first().waitFor();
      assert.equal(await page.evaluate(()=>navigator.onLine),!offline);
      return page;
    }
    const online=await open('/',false);
    await checkCache(online,files);
    const photo=await importFixture(online);
    await checkSave(online,photo,false);
    await checkUpdate(online,files,photo);
    await online.close();
    await stop(server);
    await context.setOffline(true);
    const root=await open('/',true);
    assert.equal(await root.locator('meta[name=comipath-build]').getAttribute('content'),'simulated-complete');
    await checkIcons(root);await checkSave(root,photo,false);
    await touchFlow(root,files);
    await checkSave(root,photo,true);
    await root.close();
    const reopened=await open('/index.html',true);
    await checkSave(reopened,photo,true);
    await checkNewOrderTargets(reopened);
    await checkSave(reopened,photo,true);
    assert.deepEqual(errors,[]);
    console.log('OK: offline / and /index.html from service worker with server stopped, manifest, icons, JSON import, edit, reopen, order and photo.');
  }finally{
    await browser?.close();
    await stop(server);
    await fs.rm(dir,{recursive:true,force:true});
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1});
