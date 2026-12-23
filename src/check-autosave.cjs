/* A clean VM per page load, persistent storage between loads, real JSON on disk.
   Permission and chooser APIs are simulated. No existing user files are opened. */
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'../dist');
const files=new Map(),cache=new Map();
let folder,auth='granted',prompts=0,writes=0;
const storage={getItem:k=>cache.get(k)||null,setItem:(k,v)=>cache.set(k,v)};
function fileHandle(name){
  const location=path.join(folder,name);
  return {name,
    async getFile(){
      const stats=await fs.stat(location);
      return new File([await fs.readFile(location)],name,{lastModified:Math.floor(stats.mtimeMs),type:'application/json'});
    },
    async queryPermission(){return auth},
    async requestPermission(){prompts++;return auth='granted'},
    async createWritable(){
      let value;
      return {write:async data=>{value=data},abort:async()=>{},
        close:async()=>{writes++;await fs.writeFile(location,value)}};
    }
  };
}
const privateDir={async getFileHandle(name,{create=false}={}){
  if(create)await fs.appendFile(path.join(folder,name),'');
  return fileHandle(name);
}};
async function load(getDirectory=async()=>privateDir){
  const box={atob,Blob,File,DOMException,localStorage:storage,navigator:{storage:{getDirectory}},
    document:{querySelector:()=>null},window:{showSaveFilePicker:async()=>{throw new DOMException('cancel','AbortError')}}};
  vm.createContext(box);
  const run=code=>vm.runInContext(code,box);
  for(const n of ['data','updates','company','circles','icons','search','state','clients','signatures','places','activities','json','autosave'])run(await fs.readFile(path.join(dir,n+'.js'),'utf8'));
  run('syncLabel=()=>{}; notify=()=>{};');
  box.fileStore=async(key,value)=>value===undefined?files.get(key):files.set(key,value);
  await box.resumeJSON();
  return {box,run,s:run('jsonSync')};
}
async function verify(){
  folder=await fs.mkdtemp(path.join(os.tmpdir(),'comipath-check-'));
  const base='ComiPath-demo.json',other='other.json';
  const read=async name=>JSON.parse(await fs.readFile(path.join(folder,name),'utf8'));
  try{
    let page=await load();
    const first=page.run('all[0].id');
    assert.equal(page.s.target.kind,'private');assert.equal((await read(base)).booths.length,9);
    assert.equal(writes,1);
    page.run("savePlan(all[0].id,{inPlan:true,prio:'次摊',note:'初始文件'})");await page.s.queue;
    assert.equal((await read(base)).booths[0].plan.note,'初始文件');
    page=await load();
    assert.equal(page.run('plan[all[0].id].prio'),'次摊');assert.equal(writes,2);
    await fs.writeFile(path.join(folder,other),'');
    const h=fileHandle(other),target={id:'myfile',kind:'external',handle:h,name:other};
    await page.box.switchDestination(target,await h.getFile(),'write');
    assert.equal(files.get('selected').handle,h);
    await page.box.connectJSON();assert.equal(page.s.handle,h);
    page=await load();
    assert.equal(page.s.handle,h);assert.equal(prompts,0);
    page.run("savePlan(all[0].id,{inPlan:true,prio:'首摊',note:'另一个文件'})");await page.s.queue;
    assert.equal((await read(other)).booths[0].plan.note,'另一个文件');
    assert.equal((await read(base)).booths[0].plan.note,'初始文件');
    auth='prompt';page=await load();
    assert.equal(page.s.blocked,'permission');assert.equal(prompts,0);
    page.run("savePlan(all[0].id,{inPlan:true,note:'离线修改'})");await page.s.queue;
    assert.equal((await read(other)).booths[0].plan.note,'另一个文件');
    page=await load();
    assert.equal(page.s.dirty,true);assert.equal(page.s.handle,h);
    await page.box.resumeJSON(true);
    assert.equal(prompts,1);assert.equal(page.s.error,'');
    assert.equal((await read(other)).booths[0].plan.note,'离线修改');
    const doc=await read(other);
    doc.booths[0].plan.note='在文件外部进行了修改。';
    await fs.writeFile(path.join(folder,other),JSON.stringify(doc));
    page=await load();
    assert.equal(page.run('plan[all[0].id].note'),doc.booths[0].plan.note);
    assert.equal(page.s.handle,h);
    const init=page.box.decodeJSON(await fs.readFile(path.join(folder,base),'utf8'));
    await page.box.restoreJSON(init);await page.box.writeJSON();
    assert.equal((await read(other)).booths[0].plan.note,'初始文件');
    assert.equal(page.s.handle,h);
    page=await load();
    assert.equal(page.s.handle,h);assert.equal(page.run('Object.keys(plan)[0]'),first);
    auth='prompt';page=await load();
    page.run("savePlan(all[0].id,{inPlan:true,note:'本地待写'})");
    await fs.writeFile(path.join(folder,other),JSON.stringify(doc));
    await page.box.resumeJSON(true);
    assert.equal(page.s.blocked,'conflict');assert.equal(page.s.handle,h);
    assert.equal((await read(other)).booths[0].plan.note,doc.booths[0].plan.note);
    assert.equal(page.run('plan[all[0].id].note'),'本地待写');
    files.clear();cache.clear();
    storage.setItem('comipath.demo.v1',JSON.stringify({[first]:{star:true,note:'原浏览器记录'}}));
    page=await load(async()=>{throw new DOMException('origin restricted','SecurityError')});
    assert.equal(page.s.target.kind,'managed');
    const stored=files.get('json:'+base);
    assert.equal(stored.name,base);
    assert.equal(JSON.parse(await stored.text()).booths[0].plan.note,'原浏览器记录');
    assert.equal(page.run('rec(all[0].id).liked && rec(all[0].id).inPlan && !rec(all[0].id).bookmarked'),true);
    page=await load();
    assert.equal(page.s.target.kind,'managed');assert.equal(page.s.error,'');
    assert.equal(page.run('plan[all[0].id].note'),'原浏览器记录');
    // Upgrade an existing v1 destination without changing its identity.
    const legacy=JSON.parse(await page.box.encodeJSON({}));
    legacy.version=1;
    legacy.booths=legacy.booths.filter(b=>page.run('GUIDE.booths').some(row=>row.id===b.id));
    legacy.booths[0].plan={star:true,prio:'首摊',note:'旧版进度'};
    files.clear();cache.clear();
    await fs.writeFile(path.join(folder,other),JSON.stringify(legacy));
    files.set('selected',target);
    const f=await h.getFile();
    storage.setItem('comipath.demo.v1.writer',JSON.stringify({id:target.id,dirty:false,stamp:f.lastModified+'/'+f.size}));
    storage.setItem('comipath.demo.v1','{}');
    page=await load();
    assert.equal(page.s.handle,h);assert.equal(page.s.error,'');
    const upgraded=await read(other);
    assert.equal(upgraded.version,5);assert.equal(upgraded.booths.length,9);
    assert.equal(upgraded.booths.find(b=>b.id===legacy.booths[0].id).plan.note,'旧版进度');
    const savedWrites=writes;
    page=await load();assert.equal(writes,savedWrites);
    const v2=JSON.parse(JSON.stringify(upgraded));
    v2.version=2;delete v2.signatures;
    const sample=v2.booths.find(b=>b.plan);
    sample.plan.orders=[{id:'sample',customer:'5 示例昵称',qty:1,product:'新刊',price:500,status:'待购',paid:false,note:''}];
    await fs.writeFile(path.join(folder,other),JSON.stringify(v2));
    const oldFile=await h.getFile();
    storage.setItem('comipath.demo.v1.writer',JSON.stringify({id:target.id,dirty:false,schema:2,stamp:oldFile.lastModified+'/'+oldFile.size}));
    page=await load();
    assert.equal(page.s.handle,h);assert.equal(page.s.error,'');
    const v5=await read(other);
    assert.equal(v5.version,5);
    const order=v5.booths.find(b=>b.id===sample.id).plan.orders[0];
    assert.equal(order.customerNo,5);assert.equal(order.customer,'5 示例昵称');assert.equal(order.price,500);
    const afterMigration=writes;
    page=await load();assert.equal(writes,afterMigration);
    // A legacy file can be open with both a cached plan and queued offline edits.
    for(const dirty of [false,true]){
      const old=JSON.parse(JSON.stringify(v5));
      old.version=4;
      const prev=old.booths[0].plan={star:true,prio:'次摊',routeIndex:3,done:true,paper:'有',way:'随机色纸抽选',
        jackpot:'直笔色纸',paperItem:{price:500,qty:3,bought:true},note:'原文件',
        orders:[{...order,product:'随机色纸抽选 · B款'}]};
      await fs.writeFile(path.join(folder,other),JSON.stringify(old));
      const file=await h.getFile();
      storage.setItem('comipath.demo.v1.writer',JSON.stringify({id:target.id,dirty,schema:4,stamp:file.lastModified+'/'+file.size}));
      storage.setItem('comipath.demo.v1',JSON.stringify({[first]:{...prev,note:'本地草稿'}}));
      page=await load();
      assert.equal(page.s.handle,h);assert.equal(page.s.error,'');
      const saved=await read(other),r=saved.booths[0].plan;
      assert.equal(saved.version,5);assert.equal(r.note,dirty?'本地草稿':'原文件');
      assert.equal(r.liked,true);assert.equal(r.bookmarked,false);assert.equal(r.inPlan,true);
      assert.equal('star' in r,false);assert.equal(r.routeIndex,3);assert.equal(r.done,true);
      assert.equal(r.way,'赌迷你色纸');assert.deepEqual(r.paperItem,prev.paperItem);
      assert.equal(r.jackpot,prev.jackpot);assert.equal(r.orders[0].product,'赌迷你色纸 · B款');
      page.run('savePlan(all[0].id,{...rec(all[0].id),liked:false,bookmarked:true})');await page.s.queue;
      const once=writes;
      page=await load();assert.equal(writes,once);
      assert.equal(page.run('!rec(all[0].id).liked&&rec(all[0].id).bookmarked&&rec(all[0].id).inPlan'),true);
    }
    console.log('OK: v1, v2 and v4 to v5, likes, bookmarks, client numbers, default file, restart, switch, cancel, permissions, pending edits, external updates, import, conflict, fallback.');
  }finally{
    for(const filename of [base,other])await fs.unlink(path.join(folder,filename)).catch(()=>{});
    await fs.rmdir(folder);
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1});
