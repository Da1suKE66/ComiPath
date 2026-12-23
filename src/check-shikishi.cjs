'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({localStorage:{getItem(){},setItem(){}},atob,Blob,TextEncoder});
const run=s=>vm.runInContext(s,ctx);
for(const f of ['data','updates','company','circles','icons','search','state','clients','signatures','places','activities','ordertarget','directory','json','autosave','shikishi-data','shikishi-photos','shikishi']){
  run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
}
run('function syncLabel(){} function notify(){} function refreshData(){}');
const find=fields=>ctx.paperResults({...run('emptyPaperFilter()'),...fields});
const [result]=find({day:2,origin:'like',q:'@DemoSeven'});
const {n,desks:[b]}=result;
assert.equal(b.key,'2ア16ab');
assert.equal(find({day:1}).length,0);
assert.equal(find({origin:'bookmark'}).length,0);
assert.equal(find({scope:'mine'}).length,0);
assert(ctx.shikishiFor(b).includes(n));
assert.equal(ctx.shikishiStatus({...n,until:'2026-12-29'},'2026-12-30'),'closed');
assert.equal(ctx.shikishiLinks(n),'');
assert.equal(ctx.paperGallery(n),'');
assert.equal(Object.keys(run('plan')).length,0);
const id=ctx.rememberPaper(n,b);
assert.equal(id,b.existing.id);
assert.equal(find({scope:'mine'}).length,1);
assert.equal(ctx.canRememberPaper(n,b),false);
assert.deepEqual({...run('rec')(id).paperItem},{price:500,qty:0,bought:false});
assert.equal(run('planned().length'),0);
console.log('OK: announcement search, day, status, saving with zero quantity and independent planning.');
