const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({atob,Blob,localStorage:{getItem(){},setItem(){}},document:{querySelector:()=>null}});
const run=code=>vm.runInContext(code,ctx);
for(const name of ['data','updates','company','circles','icons','search','state','clients','signatures','places','ordertarget','directory','route','activities','json','autosave']){
  run(fs.readFileSync(path.resolve(__dirname,'../dist',name+'.js'),'utf8'));
}
async function verify(){
  run('syncLabel=()=>{};notify=()=>{};rebuildPlaces()');
  const all=run('all'),catalog=run('C109_CIRCLES');
  assert.equal(Object.keys(catalog).length,13);
  const coords=run('UPDATE.coords');
  for(const [key,[,circle,artist,x]] of Object.entries(catalog)){
    const found=ctx.resolveCircle(key.slice(1),Number(key[0]));
    assert.equal(found.day+found.code,key,key);
    assert.equal(found.hall,coords[key.slice(1,4)][0],key);
    assert.equal(found.circle,circle,key);
    assert.equal(found.name,artist||circle,key);
    if(x)assert.equal(found.handle,x,key);
  }
  for(const b of all)assert.equal(ctx.resolveCircle(b.code,b.day).duplicate?.id,b.id);
  assert.equal(ctx.resolveCircle('D2 東１「ア」０５Ａ',1).handle,'@DemoDesk05');
  assert.equal(ctx.resolveCircle('ア05a',1).code,'ア05ab');
  assert.equal(ctx.resolveCircle('ア05a',3).duplicate.id,'3-东1-ア05ab');
  assert.equal(ctx.resolveCircle('ア05',2).options.length,2);
  assert.equal(ctx.resolveCircle('ア05ab',2).options[1].circle,'蓝色画室');
  assert(ctx.resolveCircle('2242',1).error);
  assert(ctx.resolveCircle('D1 西2 ア05a',1).error);
  assert.equal(ctx.resolveCircle('',1).code,'待定');
  assert.equal(ctx.resolveCircle('A12a',1).hall,'东7');
  assert.equal(ctx.resolveCircle('a12a',1).hall,'南2');
  for(const q of ['示例みな','示例ミナ','@DemoDesk05','https://x.com/DemoDesk05?s=20']){
    assert.equal(ctx.searchCircles(q)[0].key,'2ア05a',q);
  }
  assert.equal(ctx.searchCircles('@Demo_Desk05').length,0);
  assert.equal(ctx.searchCircles('示例みな',3).length,0);
  assert.equal(ctx.searchCircles('みな').filter(x=>x.exact).length>1,true);
  assert.equal(ctx.searchCircles('sorane').some(x=>x.key==='1ア31ab'),true);
  assert.equal(ctx.searchCircles('DEMOONE')[0].key,'1ア01a');

  // A map shows only one day/hall, keeping each stop's number in the full day.
  const east=all.filter(b=>b.day===1&&b.hall==='东1');
  const otherHall=all.find(b=>b.day===1&&b.hall!=='东1');
  const nextDay={...east[0],id:'second-day',day:2};
  const unknown={...east[3],id:'unknown',hall:'待定',x:undefined,y:undefined};
  const sample=[east[0],east[1],otherHall,east[2],unknown,east[4],nextDay];
  const mapped=ctx.routeMapData(sample,nextDay.id);
  assert.equal(mapped.activeId,nextDay.id);
  assert.equal(mapped.key,'2东1');
  assert.equal(mapped.groups.get('2东1')[0].num,1);
  const oneHall=mapped.groups.get('1东1');
  assert.deepEqual(Array.from(oneHall,s=>s.num),[1,2,4,6]);
  const marks=ctx.routeMapMarks(oneHall);
  assert.equal(marks.lines.length,1); // no bridge across a hall or missing coordinates
  assert.equal(marks.desks.size,4);
  assert.equal(ctx.routeMapData(sample,unknown.id).activeId,unknown.id);
  assert.equal(ctx.routeMapData([unknown]).groups.get('1东1').length,0);
  assert.equal(ctx.routeMapData([]).groups.size,12);
  assert.equal(ctx.routeMapData([],'','1西4').key,'1西4');
  const shared=ctx.routeMapData([east[0],{...east[0],id:'shared'}]).groups.get('1东1');
  assert.equal(ctx.routeMapMarks(shared).desks.size,1);
  assert.equal(ctx.routeMapMarks(shared).lines.length,0);
  assert.match(ctx.routeOverlay(ctx.routeMapMarks(shared),east[0]),/data-id="shared".*>1·2</);
  assert(ctx.routeOverlay(ctx.routeMapMarks(shared),shared[1].b).includes('data-id="'+east[0].id+'"'));

  const [a,b,c,d,e]=all,f=all.find(b=>b.day===2);
  const order=(id,status='待购')=>({id,customer:'5 示例乙',customerNo:5,product:'新刊',qty:2,price:500,paid:false,note:'单独记录',status});
  const p={
    [a.id]:{inPlan:true,orders:[order('a')],done:true},
    [b.id]:{inPlan:true,prio:'首摊',orders:[order('b')]},
    [c.id]:{inPlan:true,prio:'可去'},
    [d.id]:{inPlan:true,orders:[order('d','取消')]},
    [e.id]:{inPlan:true,orders:[order('e','缺货')]},
    [f.id]:{inPlan:true,prio:'首摊'},
    'company-test':{inPlan:true,custom:{kind:'company',name:'company',day:2,code:'2242',hall:'南3',xAccount:'',circle:''},orders:[order('proxy')]},
    'temp-test':{inPlan:true,custom:{kind:'temp',name:'artist',day:2,code:'ア05a',hall:'东1',xAccount:'@DemoDesk05',circle:'示例みな'},prio:'必去'}
  };
  const v3=JSON.parse(await ctx.encodeJSON(p));
  v3.version=3;
  for(const {plan} of v3.booths)if(plan){
    plan.star=plan.inPlan;
    delete plan.inPlan;delete plan.liked;delete plan.bookmarked;
  }
  for(const row of v3.booths.filter(b=>b.plan?.autoOrderPrio)){
    delete row.plan.autoOrderPrio;row.plan.prio='';
  }
  await ctx.restoreJSON(ctx.decodeJSON(JSON.stringify(v3)));
  const plan=()=>run('plan'),list=day=>Array.from(ctx.routeStops(day),b=>b.id);
  assert.equal(plan()[a.id].prio,'代购单');assert.equal(plan()[a.id].autoOrderPrio,true);
  assert.equal(plan()[a.id].liked,true);assert.equal(plan()[a.id].bookmarked,false);
  assert.equal(run('filter=emptyFilter();filter.liked=true;filtered().length'),8);
  assert.equal(run('filter=emptyFilter();filter.bookmarked=true;filtered().length'),0);
  run('filter=emptyFilter()');
  assert.equal(plan()[b.id].prio,'首摊');
  assert.equal(plan()['company-test'].prio,'代购单');
  assert.deepEqual(list(1),[b.id,a.id,c.id]);
  assert.deepEqual(list(2),[f.id,'temp-test','company-test']);
  assert.equal(list().length,6);
  assert.equal(ctx.resolveCircle('ア05a',2).duplicate.id,'temp-test');
  assert.equal(ctx.resolveCircle('ア05a',2,'temp-test').duplicate,undefined);
  assert.equal(run("filter.source='temp';filtered().length"),1);
  assert.equal(run("filter.source='followed';filtered().length"),9);
  assert.equal(run("filter=emptyFilter();filter.prio='代购单';filtered().length"),3);
  assert.equal(run("filter.kind='company';filtered().length"),1);
  assert.equal(run("filter.kind='circle';filtered().length"),2);
  assert.equal(ctx.moveStop(b.id,-1),false);assert.equal(ctx.moveStop(c.id,1),false);
  assert(ctx.moveStop(c.id,-1));assert(ctx.moveStop('company-test',-1));
  const json=await ctx.encodeJSON(plan());
  assert.equal(JSON.parse(json).version,5);
  await ctx.restoreJSON(ctx.decodeJSON(json));
  assert.deepEqual(list(1),[b.id,c.id,a.id]);
  assert.deepEqual(list(2),[f.id,'company-test','temp-test']);
  const reordered=ctx.routeMapData(ctx.routeStops(),'company-test');
  assert.equal(reordered.key,'2南3');
  assert.equal(reordered.groups.get('2南3')[0].num,2);
  assert.equal(reordered.stops.find(s=>s.b.id==='temp-test').num,3);
  assert.equal(reordered.stops.find(s=>s.b.id===a.id).num,3);
  ctx.resetRoute(1);assert.deepEqual(list(1),[b.id,a.id,c.id]);
  assert.deepEqual(list(2),[f.id,'company-test','temp-test']);
  const r=plan()[a.id];
  r.orders[0].status='缺货';ctx.rebuildPlaces();
  assert.equal(r.prio,'');assert.equal(r.done,true);assert.equal(list(1).includes(a.id),false);
  r.orders[0].status='已购';ctx.rebuildPlaces();assert.equal(r.prio,'代购单');
  ctx.setManualPriority(r,'');ctx.rebuildPlaces();assert.equal(r.prio,'');
  await ctx.restoreJSON(ctx.decodeJSON(await ctx.encodeJSON(plan())));
  assert.equal(plan()[a.id].prio,'');
  assert.equal(plan()[a.id].orders[0].note,'单独记录');
  ctx.setManualPriority(plan()[a.id],'次摊');ctx.rebuildPlaces();
  plan()[a.id].orders=[];ctx.rebuildPlaces();assert.equal(plan()[a.id].prio,'次摊');
  const corp=plan()['company-test'];
  corp.orders=[];ctx.rebuildPlaces();
  assert.equal(corp.prio,'');assert.equal(corp.routeIndex,undefined);
  ctx.setManualPriority(corp,'代购单');ctx.rebuildPlaces();
  assert.equal(corp.prio,'代购单');
  for(const delta of [{autoOrderPrio:'wrong'},{routeIndex:-3},{routeIndex:2.5},{liked:1},{bookmarked:'true'},{inPlan:false}]){
    const doc=JSON.parse(json);
    Object.assign(doc.booths.find(row=>row.id===a.id).plan,delta);
    assert.throws(()=>ctx.decodeJSON(JSON.stringify(doc)));
  }
  // Ordering never overrides a designated first stop. Unranked plans can be
  // added to a route and restored from v5 without inventing a priority.
  assert.equal(ctx.moveStop(a.id,-1),false);
  assert.equal(ctx.moveStop(b.id,1),false);
  assert(ctx.journeyData(1).waiting.some(x=>x.id===d.id));
  assert(ctx.appendStop(d.id));
  assert.equal(list(1).at(-1),d.id);
  assert.equal(ctx.appendStop(d.id),false);
  assert(ctx.moveStop(d.id,-1));
  const shoppingIds=()=>Array.from(ctx.shoppingLines(1),x=>x.b.id);
  for(const booth of [b,c,d]){
    plan()[booth.id].goods=[ctx.setBoughtQty({name:'明信片',type:'其他',qty:3,price:150,note:''},1)];
  }
  assert.deepEqual(shoppingIds(),[b.id,d.id,c.id]);
  await ctx.restoreJSON(ctx.decodeJSON(await ctx.encodeJSON(plan())));
  assert.deepEqual(shoppingIds(),[b.id,d.id,c.id]);
  assert.equal(list(1).at(-2),d.id);
  assert.equal(plan()[d.id].prio,'');
  assert.equal(ctx.boothProgress(d).mine,2);
  ctx.resetRoute(1);
  assert(ctx.journeyData(1).waiting.some(x=>x.id===d.id));
  const fields={inPlan:{checked:false},prio:{value:''},importance:{value:''},visitTime:{value:''},prioritizeOrder:{checked:false}};
  ctx.applyPlanFields(plan()[d.id],fields);ctx.rebuildPlaces();
  assert(!ctx.journeyData(1).visits.some(x=>x.id===d.id));
  assert(ctx.journeyData(1).outside.some(x=>x.id===d.id));
  assert(shoppingIds().includes(d.id));
  const item=plan()[d.id].goods[0];
  ctx.setBoughtQty(item,3);
  assert.equal(item.bought,true);assert.equal(item.boughtQty,undefined);
  assert(!ctx.journeyData(1).outside.some(x=>x.id===d.id));
  fields.inPlan.checked=fields.prioritizeOrder.checked=true;
  ctx.applyPlanFields(plan()[d.id],fields);ctx.rebuildPlaces();
  assert.equal(plan()[d.id].prio,'代购单');
  assert(list(1).includes(d.id));
  for(const delta of [{visitTime:'必去'},{importance:'早鸟'},{goods:[{...item,boughtQty:4}]}]){
    const doc=JSON.parse(json);
    Object.assign(doc.booths.find(row=>row.id===d.id).plan,delta);
    assert.throws(()=>ctx.decodeJSON(JSON.stringify(doc)));
  }
  console.log('OK: demo addresses and duplicates, account/kana search, split tables, v3 migration, manual overrides, daily routes, unranked visits, partial shopping, hall maps, shared desks and JSON.');
}
verify().catch(e=>{console.error(e);process.exitCode=1});
