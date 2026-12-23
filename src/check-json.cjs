/* Model tests and optional generation of a pristine local C109 JSON catalogue. */
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const box={Blob,atob,localStorage:{getItem(){return null},setItem(){}},document:{querySelector:()=>null}};
vm.createContext(box);
const run=s=>vm.runInContext(s,box);
for(const n of ['data','updates','company','circles','icons','search','state','clients','signatures','places','activities','json','autosave'])run(fs.readFileSync(path.join(root,'dist',n+'.js'),'utf8'));
run('syncLabel=()=>{};notify=()=>{}');
const {encodeJSON,decodeJSON,restoreJSON,writeJSON}=box,booths=run('all'),[b,c]=booths;
const sample='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const samplePlan={[b.id]:{inPlan:true,prio:'首摊',done:true,books:'有',paper:'有',way:'逆拍卖',
  note:'メモ <测试> & "备注"',paperItem:{price:0,qty:1,bought:false},
  freshItem:{price:1000,qty:2,bought:true},oldItem:{price:'',qty:1,bought:false},setItem:{price:800,qty:0,bought:false},
  goods:[{price:300,qty:2,type:'挂件',note:'手作',bought:true},{type:'其他亚克力',qty:0,price:'',note:'款式',bought:false}],
  photos:[{key:'a',kind:'paper'},{key:'b',kind:'general'}]},[c.id]:{inPlan:true,prio:'次摊'}};
async function tests(){
  const base=await encodeJSON({});
  assert.equal(JSON.parse(base).booths.length,9);
  assert.equal(Object.keys(decodeJSON(base).next).length,0);
  const json=await encodeJSON(samplePlan,async()=>sample);
  const {next,uploads}=decodeJSON('\uFEFF'+json);
  assert.equal(uploads.length,2);assert.equal(uploads[1].file.type,'image/png');
  assert.equal(Buffer.from(await uploads[0].file.arrayBuffer()).toString('base64'),sample.split(',')[1]);
  assert.notEqual(next[b.id].photos[0].key,'a');
  assert.equal(next[b.id].photos[1].kind,'general');
  assert.equal(next[b.id].note,samplePlan[b.id].note);
  assert.equal(next[b.id].done,true);
  assert.equal(next[b.id].freshItem.bought,true);
  assert.equal(next[c.id].prio,'次摊');
  assert.deepEqual({...box.totals(box.items(next[b.id]))},{sum:2600,qty:6,pending:1});
  for(const mutate of [
    d=>d.version++,d=>d.event='C108',d=>d.booths.pop(),d=>d.booths[1]=d.booths[0],
    d=>d.booths[0].id='__proto__',d=>d.booths[1].plan.prio='首摊',d=>d.booths[0].plan.goods[0].qty=-1,
    d=>d.booths[0].plan.goods[0].type='<img>',d=>d.booths[0].plan.paperItem.price='100',
    d=>d.booths[0].plan.photos[0].data='data:text/plain;base64,QQ=='
  ]){
    const broken=JSON.parse(json);mutate(broken);
    assert.throws(()=>decodeJSON(JSON.stringify(broken)));
  }
  assert.throws(()=>decodeJSON('{bad JSON'));
  await assert.rejects(()=>encodeJSON(samplePlan,async()=>{throw Error('missing image')}));
  const blobs=new Map();
  box.photoTx=async(mode,fn)=>fn({add:(img,k)=>blobs.set(k,img),delete:k=>blobs.delete(k)});
  const last=run('plan');
  box.localStorage.setItem=()=>{throw Error('no space')};
  await assert.rejects(()=>restoreJSON({next,uploads}));
  assert.equal(blobs.size,0);assert.equal(run('plan'),last);
  box.localStorage.setItem=()=>{};
  await restoreJSON({next,uploads});
  assert.equal(blobs.size,2);assert.equal(run('plan')[b.id].note,samplePlan[b.id].note);
  await restoreJSON(decodeJSON(base));assert.equal(blobs.size,0);
  // Simulate a user-selected writable file, overlapping writes, and an external edit.
  let actual='',mtime=1,count=0;
  const handle={getFile:async()=>({size:actual.length,lastModified:mtime}),createWritable:async()=>{
    let out='';
    return {write:async s=>{out=s},close:async()=>{actual=out;mtime++;count++},abort:async()=>{}};
  }};
  const s=run('jsonSync');
  s.handle=handle;s.stamp='1/0';
  run("plan[all[0].id]={inPlan:true,prio:'次摊'}");
  const a=writeJSON();
  run("plan[all[0].id].prio='首摊'");
  const z=writeJSON();await Promise.all([a,z]);
  assert.equal(count,1);assert.equal(decodeJSON(actual).next[b.id].prio,'首摊');
  run("plan[all[0].id].done=true; persist()");await s.queue;
  assert.equal(count,2);assert.equal(decodeJSON(actual).next[b.id].done,true);
  mtime++;await writeJSON();
  assert.equal(count,2);assert.equal(s.handle,handle);assert.equal(s.blocked,'conflict');
  assert.equal(s.dirty,true);
  await writeJSON();assert.equal(count,2);assert.equal(s.handle,handle);
  if(process.argv.includes('--seed')){
    const filename=path.resolve(root,'build','initial.json');
    fs.mkdirSync(path.dirname(filename),{recursive:true});
    fs.writeFileSync(filename,base,{flag:'wx'});console.log('Initial catalogue:',filename);
  }
  console.log('OK: JSON round trip with images, totals, checked items, invalid input, quota rollback, serial writes, conflict stop.');
}
tests().catch(e=>{console.error(e);process.exitCode=1});
