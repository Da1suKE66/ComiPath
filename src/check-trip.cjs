const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const context=vm.createContext({atob,Blob,TextEncoder,localStorage:{getItem(){},setItem(){}}});
const run=s=>vm.runInContext(s,context);
for(const js of ['data','updates','company','circles','icons','search','state','clients','signatures','places','ordertarget','directory','route','activities','json','autosave'])
  run(fs.readFileSync(path.join(__dirname,'../dist',js+'.js'),'utf8'));
async function checkTrip(){
  assert.equal(run("account('https://x.com/Example_1?s=20')"),'@Example_1');
  for(const q of ['D2 东1 ア05a','2日目 東ア-05a','２日目 東１ホール「ｱ」０５Ａ','第2天 東1 ア5a','水曜日 東ア05a','12/30 东1 ア05a','Day2・東1ア05a']){
    const address=context.orderAddress(q);
    assert.equal(address.day,2,q);assert.equal(address.hall,'东1',q);assert.equal(address.code,'ア05a',q);
  }
  assert.equal(context.orderAddress('D1a').code,'D01a');
  assert.equal(context.orderAddress('A12a').hall,'东7');assert.equal(context.orderAddress('a12a').hall,'南2');
  assert.equal(context.orderAddress('そらね'),null);
  assert(context.orderAddress('1日目 西2 ア05a').error);
  assert.equal(context.orderTargets(context.orderAddress('東1ア02b'),1)[0].id,'1-东1-ア02ab');
  assert.equal(context.orderTargets(context.orderAddress('来店'),1).length,0);
  const address=context.orderAddress('D2 東1 ア05a'),suggestions=context.orderTargets(address,2);
  assert.equal(suggestions.length,1);assert(suggestions[0].custom);
  assert.equal(run('Object.keys(C109_CIRCLES).length'),13);
  assert.equal(run('Object.entries(C109_CIRCLES).filter(([k,v])=>!v[1]||!UPDATE.coords[k.slice(1,4)]).length'),0);
  assert.equal(suggestions[0].custom.name,'みな');
  assert.equal(suggestions[0].custom.circle,'示例みな');
  assert.equal(suggestions[0].custom.xAccount,'@DemoDesk05');
  assert.equal(context.directoryTargets('示例みな',0)[0].id,suggestions[0].id);
  assert.equal(context.directoryTargets('示例みな',3).length,0);
  const broad=context.directoryTargets('Demo',0);
  assert(broad.some(t=>t.kind==='temp')&&broad.some(t=>t.kind==='company'));
  assert(context.unnumberedOrder(0,'temp','未定社团','').error);
  assert(context.unnumberedOrder(2,'temp','','').error);
  assert(context.unnumberedOrder(2,'temp','名称','@bad!').error);
  assert.equal(context.unnumberedOrder(2,'temp','','@NewBooth').custom.code,'待定');
  assert.equal(context.orderTargets(context.orderAddress('ア05b'),1)[0].custom.code,'ア05ab');
  assert.equal(context.orderTargets(context.orderAddress('ア05'),2).length,2);
  assert.equal(context.orderTargets(context.orderAddress('ア05ab'),2).length,2);
  assert.equal(context.orderTargets(context.orderAddress('ア05'),3)[0].id,'3-东1-ア05ab');
  assert.equal(run('Object.keys(plan).length'),0);
  const newBooth=context.orderTargetData(suggestions[0],'社团名','https://x.com/Example_1');
  assert.equal(newBooth.xAccount,'@Example_1');
  assert.equal(context.orderTargetData(suggestions[0],'','@bad!'),null);
  context.testBooth=newBooth;
  run(`plan['temp-by-order']={inPlan:true,custom:testBooth,orders:[{id:'first',customer:'A',product:'新刊',qty:1,price:'',paid:false,status:'待购',note:''}]};rebuildPlaces()`);
  assert.equal(context.orderTargets(address,2)[0].id,'temp-by-order');
  assert.equal(context.unnumberedOrder(2,'temp','','@Example_1').dest,'temp-by-order');
  assert.equal(context.unnumberedOrder(3,'temp','','@Example_1').custom.day,3);
  assert.equal(context.unnumberedOrder(2,'company','','@Example_1').custom.kind,'company');
  assert.notEqual(context.orderTargets(address,3)[0].id,'temp-by-order');
  const company=context.orderTargets(context.orderAddress('南3 2242'),3)[0];
  assert.equal(company.custom.name,'纸品工房');assert.equal(company.custom.kind,'company');
  assert.equal(run("hasPoint(byId['temp-by-order'])"),true);
  assert.equal(run("byId['temp-by-order'].artists[0].handle"),'@Example_1');
  assert.equal(context.directoryTargets('示例みな',2).length,0);
  const draftJSON=context.decodeJSON(await run('encodeJSON(plan)'));
  assert.equal(draftJSON.next['temp-by-order'].orders[0].product,'新刊');
  assert.equal(draftJSON.next['temp-by-order'].custom.day,2);
  run('plan={};rebuildPlaces()');
  assert.equal(run("parseDesk('東１ ア-２Ａ').code"),'ア02a');
  assert.equal(run("parseDesk('ア02a').hall"),'东1');
  assert.equal(run("filter.source='new';filtered().length"),1);
  assert.equal(run("new Set(baseRows.map(b=>b.id)).size"),9);
  run(`plan={
    'temp-example':{inPlan:true,custom:{day:2,name:'test 1',xAccount:'@Example_1',code:'ア02a',hall:'东1',kind:'temp',circle:''},
      orders:[{id:'o1',customer:'A',product:'新刊',qty:2,price:600,status:'已购',paid:false,note:'蓝'},
       {id:'o2',customer:'B',product:'立牌',qty:1,price:'',status:'待购',paid:false,note:''},
       {id:'o3',customer:'A',product:'立牌',qty:1,price:1000,status:'缺货',paid:false,note:''}],
      alarms:[{id:'a1',time:'14:00',lead:5,title:'猜拳大会',note:'测试,一\\n二',seen:false,done:false}]},
    'company-abc':{inPlan:true,custom:{day:1,name:'test 2',xAccount:'',code:'待定',hall:'西4',kind:'company',circle:''},
      alarms:[{id:'a2',time:'13:30',lead:10,title:'到场',note:'',done:false,seen:false}]}
   };rebuildPlaces();filter=emptyFilter();`);
  assert.equal(run("all.length"),11);assert.equal(run("filtered().length"),11);
  assert.equal(run("filter.kind='company';filtered().length"),1);
  assert.equal(run("filter.kind='circle';filtered().length"),10);
  run("filter=emptyFilter()");
  assert.equal(run("filter.source='temp';filtered()[0].artists[0].handle"),'@Example_1');
  assert.equal(run("hasPoint(byId['temp-example'])"),true);
  assert.equal(run("hasPoint(byId['company-abc'])"),false);
  assert.equal(run("planned(1).length"),1);
  assert.equal(run("schedule()[0].when"),Date.parse('2026-12-29T04:30:00Z'));
  assert.equal(run("dueAlarms(Date.parse('2026-12-29T04:19:59Z')).length"),0);
  assert.equal(run("dueAlarms(Date.parse('2026-12-29T04:20:00Z')).length"),1);
  assert.equal(run("dueAlarms(Date.parse('2026-12-30T04:55:00Z'))[0].id"),'a1');
  assert.deepEqual({...run("totals(allEntries('orders').filter(billable))")},{qty:3,sum:1200,pending:1});
  assert.equal(run("totals(planned().flatMap(b=>items(rec(b.id)))).sum"),0);
  assert.equal(run("Object.keys(CORPORATE.entries).length"),4);
  assert.equal(run("parseDesk('２２４２',true).name"),'纸品工房');
  assert.equal(run("parseDesk('2243',true).name"),'道具屋');
  assert.equal(run("Object.entries(CORPORATE.entries).every(([n,c])=>hasPoint(c)&&c.x>0&&c.y>0&&c.x<100&&c.y<100&&parseDesk(n,true).hall===c.hall)"),true);
  run("Object.assign(rec('company-abc').custom,{code:'2242',hall:'南3'});rebuildPlaces()");
  const raw=await run("encodeJSON(plan)");
  run("plan={};rebuildPlaces()");
  const restored=context.decodeJSON(raw);
  await context.restoreJSON(restored);
  assert.equal(run("allEntries('orders')[0].note"),'蓝');
  assert.equal(run("allEntries('orders').length"),3);
  assert.equal(run("all.length"),11);
  assert.equal(run("hasPoint(byId['company-abc'])"),true);
  assert.equal(run("byId['company-abc'].x===CORPORATE.entries['2242'].x"),true);
  const calendar=run("calendarText(schedule())");
  assert.match(calendar,/DTSTART:20261229T043000Z/);assert.match(calendar,/TRIGGER:-PT10M/);
  assert.match(calendar,/测试\\,一\\n二/);
  for(const change of [b=>b.id='temp-<h>',b=>b.plan.custom.hall='东3',b=>b.plan.alarms[0].time='25:00',
                         b=>b.plan.orders[0].price=-1,b=>b.plan.orders[1].id='o1']){
    const doc=JSON.parse(raw);change(doc.booths.find(b=>b.id==='temp-example'));
    assert.throws(()=>context.decodeJSON(JSON.stringify(doc)));
  }
  const oldId='company-abc';
  run(`Object.assign(rec('company-abc'),{prio:'首摊',note:'第一天记录',done:true,
    orders:[{id:'pre',customer:'朋友',product:'アクリル',qty:2,status:'待购',price:500,paid:false,note:''}]})`);
  const firstDay=run("JSON.stringify(rec('company-abc'))");
  assert.deepEqual([...run("addCompanyDates(rec('company-abc').custom,[1,2,3,1])")],[2,3]);
  assert.deepEqual([...run("addCompanyDates(rec('company-abc').custom,[2,3])")],[]);
  assert.equal(run("JSON.stringify(rec('company-abc'))"),firstDay);
  run(`rebuildPlaces();const three=all.filter(b=>b.kind==='company');
    rec(three[1].id).note='第二天记录';rec(three[2].id).done=true;`);
  assert.equal(run("three.length"),3);
  assert.equal(run("new Set(three.map(b=>b.id)).size"),3);
  assert.equal(run("three.every(b=>rec(b.id).inPlan&&hasPoint(b))"),true);
  const file=await run("encodeJSON(plan)");
  const reloaded=context.decodeJSON(file);
  assert.equal(reloaded.next[oldId].orders[0].product,'アクリル');
  assert.equal(reloaded.next[oldId].alarms[0].time,'13:30');
  assert.equal(reloaded.next[oldId].prio,'首摊');
  assert.equal(reloaded.next[oldId].note,'第一天记录');
  assert.equal(reloaded.next[oldId].done,true);
  const [,second,third]=run('three');
  assert.equal(reloaded.next[second.id].note,'第二天记录');
  assert.equal(reloaded.next[second.id].done,false);
  assert.equal(reloaded.next[third.id].done,true);
  for(const id of [second.id,third.id]){
    assert.equal(reloaded.next[id].orders,undefined);
    assert.equal(reloaded.next[id].alarms,undefined);
    assert.equal(reloaded.next[id].prio,'');
  }
  await context.restoreJSON(reloaded);
  assert.equal(run("all.filter(b=>b.kind==='company'&&matches(b,'纸品工房')).length"),3);
  run("delete plan[three[1].id];rebuildPlaces()");
  assert.deepEqual([...run("companyDates(three[0])")],[1,3]);
  assert.equal(run("allEntries('orders',1).length"),1);
  assert.equal(run("allEntries('alarms',1).length"),1);
  assert.deepEqual([...run("addCompanyDates(rec('company-abc').custom,days)")],[2]);
  for(const input of ['アオソラ','あおそら','ｱｵｿﾗ','aosora','ＡＯＳＯＲＡ','Aosora']){
    context.query=input;assert.equal(run("companyMatches(query).some(([n])=>n==='2221')"),true,input);
  }
  for(const [a,b] of [['シグレ','shigure'],['しぐれ','sigure'],['ティア','tia'],['キャロル','kyaroru'],['まっちゃ','matcha'],['しゅう','shū'],['りゅう','ryuu'],['トースト','tōsuto'],['ｶﾀｶﾅ','katakana'],['そらね','Sorane'],['しゅう','syuu'],['アクリル','あくりる']]){
    assert(context.searchNames(a,[b])&&context.searchNames(b,[a]),a+' '+b);
  }
  for(const input of ['そらね','ソラネ','ｿﾗﾈ','sorane']){
    context.query=input;assert(run("baseRows.some(b=>b.name==='そらね'&&matches(b,query))"));
  }
  assert(!run("matches(byId['1-东1-ア02ab'],'あ02a')"));
  assert(!run("matches({...three[0],hall:'东7',code:'A02a'},'a02a')"));

  run("plan={};rebuildPlaces()");
  for(const day of [1,2,3])assert.equal(context.companyOrderTargets('',day).length,4);
  for(const input of ['南2242','南3 2242','D2 南3 企业摊位 2242','企業ブース No.2242','南３館 企業２２４２']){
    const entry=context.orderAddress(input);
    assert.equal(entry.code,'2242',input);assert.equal(entry.error,'',input);
  }
  assert.equal(context.orderAddress('西4馆 企業ブース No.1271').error,'');
  assert.equal(context.directoryTargets('アオソラ',2).find(t=>t.kind==='company').code,'2221');
  const viaName=context.companyOrderTargets('Demo Print',2).find(c=>c.code==='1271');
  assert.equal(viaName.custom.xAccount,'@DemoPrint');
  assert.equal(viaName.day,2);
  context.companyTest=viaName.custom;
  run(`plan['company-example']={custom:companyTest,inPlan:true,orders:[]};rebuildPlaces()`);
  assert.equal(context.companyOrderTargets('Demo Print',2)[0].id,'company-example');
  assert.equal(context.companyOrderTargets('Demo Print',1)[0].custom.day,1);
  assert.equal(context.companyOrderTargets('Demo Print',0).filter(t=>t.code==='1271').length,3);
  assert.equal(context.companyOrderTargets('',2).length,4);

  // Old nicknames with a leading number take priority over auto-allocation.
  run(`const job=(id,customer)=>({id,customer,product:'签名板',qty:1,price:1000,paid:false,status:'待购',note:''});
    const oldOrders=rec('company-example').orders;
    oldOrders.push(job('m1','示例甲'),job('m2','5 示例乙'),job('m3','15 示例丙'));
    const deskId=all[0].id;
    plan[deskId]={inPlan:true,orders:[job('m4','示例乙'),job('m5','５号 示例乙')]};
    rebuildPlaces();`);
  assert.deepEqual([...run("oldOrders.map(o=>o.customerNo)")],[1,5,15]);
  assert.equal(run("allEntries('orders').filter(o=>o.customerNo===5).length"),3);
  for(const input of ['5','5号','#5','５号','编号 5'])assert.equal(context.numberQuery(input),5,input);
  assert.equal(context.numberQuery('2242'),0);
  assert.deepEqual({...context.buyerData('5号','')},{customerNo:5,customer:'示例乙'});
  assert.deepEqual({...context.buyerData('','5 示例乙')},{customerNo:5,customer:'示例乙'});
  assert.equal(context.buyerData('','示例丁').customerNo,2);
  assert(context.buyerData('5','另一个人').error);
  assert(context.buyerData('0','示例戊').error);
  run(`const signTest={signer:'画师',inscription:'测试题名',time:'14:00',status:'待签',note:'蓝笔'};
    oldOrders[1].signature={...signTest};
    plan.$signatures=[
      {...signTest,id:'mine',owner:'self',boothId:'',day:3,meeting:'南馆外',product:'色纸',qty:1},
      {...signTest,id:'proxy',owner:'proxy',boothId:deskId,day:all[0].day,meeting:'',customer:'示例乙',product:'新刊',qty:2}
    ];
    Object.assign(rec(deskId),{paper:'有',way:randomPaper,jackpot:'直笔色纸',paperItem:{price:500,qty:3}});
    plan[all[1].id]={paper:'有',way:'抽选',paperItem:{price:'',qty:0}};
    rebuildPlaces();filter=emptyFilter();`);
  assert.equal(run("signRows().length"),3);
  assert.equal(run("signRows().filter(s=>s.customerNo===5).length"),2);
  assert.equal(run("signRows(3)[0].meeting"),'南馆外');
  assert.equal(run("signRef(signRows().find(s=>s.linked)).status='已签';oldOrders[1].status"),'待购');
  assert.equal(run("totals(allEntries('orders').filter(billable)).sum"),5000);
  assert.equal(run("oldOrders[1].status='缺货';signRows().length"),2);
  assert.equal(run("oldOrders[1].status='已购';signRows().length"),3);
  assert.equal(run("filter.way=randomPaper;filtered().length"),1);
  assert.equal(run("filtered()[0].id===deskId"),true);
  assert.equal(run("filter.way='抽选';filtered().length"),1);
  assert.equal(run("filtered()[0].id!==deskId"),true);
  assert.match(run("items(rec(deskId))[0].note"),/500.+大当り 直笔色纸/);
  assert.equal(run("totals(planned().flatMap(b=>items(rec(b.id)))).sum"),1500);
  const beforeRename=run('JSON.stringify(plan)');
  for(const name of ['   ','5号','15号 其他人'])assert(context.renameBuyer(5,name,'示例乙').error);
  assert(context.renameBuyer(5,'新委托人','过时姓名').error);
  assert(context.renameBuyer(99,'新委托人','').error);
  assert.equal(run('JSON.stringify(plan)'),beforeRename);
  assert.equal(context.renameBuyer(5,' ５号 更新后的示例乙 ','示例乙').name,'更新后的示例乙');
  const expected=JSON.parse(beforeRename);
  for(const o of context.numberedRecords(expected))if(o.customerNo===5)o.customer='更新后的示例乙';
  assert.deepEqual(JSON.parse(run('JSON.stringify(plan)')),expected);
  assert.equal(run("signRows().filter(s=>s.customerNo===5&&s.customer==='更新后的示例乙'&&s.inscription==='测试题名').length"),2);
  assert.equal(run("buyerDirectory().get(15)"),'示例丙');
  assert.equal(run("buyerData('5','').customer"),'更新后的示例乙');
  assert.equal(run("buyerData('','更新后的示例乙').customerNo"),5);
  assert.equal(run("selectedBuyer('5号').customer"),'更新后的示例乙');
  assert.match(context.clientHeading(5,'<test>'),/&lt;test&gt;/);
  const full=await run("encodeJSON(plan)");
  await context.restoreJSON(context.decodeJSON(full));
  assert.equal(run("signRows().length"),3);
  assert.equal(run("numberedRecords(plan).filter(r=>r.customerNo===5&&r.customer==='更新后的示例乙').length"),4);
  assert.equal(run("buyerDirectory().get(5)"),'更新后的示例乙');
  assert.equal(run("signRows(2).find(s=>s.linked).status"),'已签');
  assert.equal(run("signRows(2).find(s=>s.linked).time"),'14:00');
  assert.equal(run("rec(deskId).jackpot"),'直笔色纸');
  assert.equal(run("rec(deskId).way"),'赌迷你色纸');
  assert.equal(run("dropSignature(signRows().find(s=>s.linked));allEntries('orders').length"),5);
  assert.equal(run("signRows().length"),2);
  for(const change of [d=>d.signatures[0].status='未知',d=>d.signatures[0].time='32:50',d=>d.signatures[0].boothId='missing',
      d=>d.signatures[1].customerNo=-1,d=>d.signatures[1].id='m1',d=>d.booths.find(b=>b.id==='company-example').plan.orders[1].signature.status='无效']){
    const d=JSON.parse(full);change(d);assert.throws(()=>context.decodeJSON(JSON.stringify(d)));
  }
  await checkCompanyShopping();
  console.log('OK: company self purchases, proxy orders, day isolation, client numbers, signings, mini shikishi, totals, JSON, kana/romaji, JST and ICS.');
}
async function checkCompanyShopping(){
  run('syncLabel=()=>{}');
  await context.restoreJSON(context.decodeJSON(await context.encodeJSON({})));
  const goods=(name,price,qty)=>({name,type:'立牌',note:'已确认款式',price,qty,bought:false});
  const first=context.addCompanyPurchase('1271',1,goods('A <立牌>',1200,2)).id;
  assert.equal(run('all.filter(b=>b.kind==="company").length'),1);
  const rows=()=>run('plan');
  assert.equal(!!rows()[first].liked,false);assert.equal(!!rows()[first].bookmarked,false);
  rows()[first].bookmarked=true;
  rows()[first].orders=[{id:'q1',customer:'5 测试',product:'新刊',qty:2,price:500,status:'待购',paid:false,note:''}];
  rows()[first].goods[0].bought=true;
  assert.equal(context.addCompanyPurchase('1271',1,goods('B',0,1)).id,first);
  const second=context.addCompanyPurchase('1271',2,goods('C','',1)).id;
  assert.notEqual(first,second);
  assert.equal(context.addCompanyPurchase(second,1,goods('错误日期',10,1)),null);
  assert.equal(context.addCompanyPurchase(second,2,goods('D',900,0)).id,second);
  assert.equal(run('all.filter(b=>b.kind==="company").length'),2);
  assert.equal(rows()[first].bookmarked,true);assert.equal(rows()[first].prio,'代购单');
  assert.equal(rows()[first].orders[0].product,'新刊');
  rows()[second].inPlan=false;
  const cart=d=>({...context.totals(context.shoppingLines(d))});
  assert.deepEqual(cart(1),{sum:2400,qty:3,pending:0});
  assert.deepEqual(cart(2),{sum:0,qty:1,pending:1});
  assert.deepEqual(cart(),{sum:2400,qty:4,pending:1});
  assert.equal(context.shoppingLines().filter(i=>i.bought).length,1);
  assert.equal(run("totals(allEntries('orders')).sum"),1000);
  const savedCart=await context.encodeJSON(rows());
  await context.restoreJSON(context.decodeJSON(savedCart));
  assert.equal(rows()[second].inPlan,false);assert.equal(rows()[first].bookmarked,true);
  assert.equal(context.shoppingLines()[0].name,'A <立牌>');
  assert.deepEqual(cart(),{sum:2400,qty:4,pending:1});
}
checkTrip().catch(e=>{console.error(e);process.exitCode=1});
