/* Static data, shopping and filtering invariants. Run with node src/check.cjs. */
const fs=require('node:fs'), vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'../dist');
const read=name=>fs.readFileSync(path.join(dir,name),'utf8');
const box={localStorage:{getItem(){return null},setItem(){}},document:{querySelector:()=>({classList:{toggle(){}}})}};
vm.createContext(box);
const run=code=>vm.runInContext(code,box);
for(const n of ['data','updates','company','circles','icons','search','state','clients','signatures','places','activities','json','autosave'])run(read(n+'.js'));
for(const n of ['app','map','edit'])new vm.Script(read(n+'.js'));
const data=run('GUIDE');
const records=run('baseRows');
assert.equal(records.length,9);
assert.equal(new Set(records.map(r=>r.id)).size,9);
assert.equal(records.flatMap(r=>r.artists).length,9);
assert.equal(Object.keys(data.maps).length,12);
for(const [h,map] of Object.entries(data.maps)){
  assert(fs.existsSync(path.join(dir,map.src)),h);
  assert(map.ratio>0);
}
for(const r of records){
  assert(r.x>0&&r.x<100&&r.y>0&&r.y<100,r.id);
  assert(r.artists.length&&data.maps[r.hall],r.id);
  assert(run('matches(byId['+JSON.stringify(r.id)+'],'+JSON.stringify(r.hall+r.code)+')'),r.id);
}
assert.equal(run('planned().length'),0);
assert.equal(run('filtered().length'),9);
assert.equal(run("filter.day=1;filtered().length"),6);
assert.equal(run("filter.day=2;filtered().length"),2);
assert.equal(run("filter.day=3;filtered().length"),1);
assert.equal(run("filter.hall='东1';filtered().length"),1);
assert.equal(run("filter.q='ｄｅｍｏｎｉｎｅ';filtered().some(b=>b.code==='ア05ab')"),true);
run(`filter=emptyFilter();const first=all[0],second=all[1],third=all[2],d2=all.find(b=>b.day===2);
  const star={inPlan:true,prio:'首摊'};
  savePlan(first.id,star);savePlan(second.id,star);savePlan(third.id,{...star,prio:'次摊'});savePlan(d2.id,star);`);
assert.equal(run("planned(1).filter(b=>rec(b.id).prio==='次摊').length"),2);
assert.equal(run('planned(1)[0].id===second.id&&planned(2)[0].id===d2.id'),true);
run(`const cart={inPlan:true,paper:'有',way:'先着',paperItem:{price:0,qty:1},books:'有',freshItem:{price:500,qty:2},oldItem:{price:900,qty:0},setItem:{price:'',qty:1},goods:[{type:'立牌',qty:2,price:1200}]};
  savePlan(first.id,cart);filter.inPlan=true;filter.paper='有';filter.type='立牌';filter.books='有';filter.way='先着'`);
assert.equal(run('filtered().length'),1);
assert.deepEqual({...run('totals(items(cart))')},{qty:6,sum:3400,pending:1});
assert.deepEqual({...run("totals(items({...cart,books:'无'}))")},{qty:3,sum:2400,pending:0});
assert.equal(run("money(0)"),'¥0');
assert.equal(run("money('')"),'待询价');
console.log('OK: 9 unique booths, 9 sample artists, 12 floor plans, all coordinates and address searches, per-day priorities, filters and budget.');
