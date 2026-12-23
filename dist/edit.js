'use strict';
const editDlg=$('#editor');
let edit=null, dbPending;
function imageDB(){
  if(!dbPending)dbPending=new Promise((resolve,reject)=>{
    const req=indexedDB.open(GUIDE.demo?'comipath-demo-photos':'comipath-c109-photos',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('images');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  return dbPending;
}
async function photoTx(mode,fn){
  const db=await imageDB();
  return new Promise((resolve,reject)=>{
    const t=db.transaction('images',mode),result=fn(t.objectStore('images'));
    t.oncomplete=()=>resolve(result?.result);
    t.onabort=()=>reject(t.error);
  });
}
function priceField(k,p,label){
  return `<label class="price"><span>¥</span><input type="number" min="0" max="999999999" step="1" inputmode="numeric" name="${k}Price" placeholder="待询价" value="${esc(p.price)}" aria-label="${label}单价"></label>`;
}
function stepper(k,p,label){
  return `<div class="step">${btn('minus',k,icon('Minus'),'','减少'+label+'数量')}
    <input type="number" name="${k}Qty" value="${p.qty??0}" min="0" max="9999" step="1" inputmode="numeric" aria-label="${label}数量">
    ${btn('plus',k,icon('Plus'),'','增加'+label+'数量')}</div>`;
}
function productRow(k,r){
  const p=r[k+'Item']||{},name=products[k];
  return `<div class="productRow"><span>${name}</span>${priceField(k,p,name)}${stepper(k,p,name)}</div>`;
}
function availability(k,title,ic,r){
  return `<div class="cardHead"><h3>${icon(ic)}${title}</h3><div class="seg">${states.map(v=>`<label><input type="radio" name="${k}" value="${v}" ${(r[k]||states[0])===v?'checked':''}><span>${v}</span></label>`).join('')}</div></div>`;
}
function photoArea(kind,title){
  return `<div class="gallery" id="${kind}Pictures"></div><label class="upload">${icon('ImagePlus')}添加${title}图片<input type="file" data-file="${kind}" accept="image/*" multiple></label>`;
}
function goodRow(g,idx){
  const k='extra'+idx;
  return `<div class="goodRow" data-good="${k}">
    ${select('谷子种类',`name="${k}Type"`,types,g.type)}
    ${priceField(k,g,'谷子') }${stepper(k,g,'谷子')}
    ${btn('delGood',k,icon('Trash2'),'iconbtn','删除此项')}
    <input class="plain" name="${k}Name" value="${esc(g.name)}" placeholder="商品名称" aria-label="自购商品名称" maxlength="150">
    <input class="plain" name="${k}Note" value="${esc(g.note)}" placeholder="单项备注，如款式或尺寸" aria-label="谷子备注">
  </div>`;
}
function profileOrders(b){
  return (rec(b.id).orders||[]).map((o,i)=>btn('editOrder',b.id,
    `<span>${i+1}. ${esc(buyerLabel(o))} · ${esc(o.product)} × ${o.qty}</span><small>${o.status} · ${o.paid?'已收款':'未收款'}</small>`,
    'profileOrder','查看代购单 '+o.product,entryKey(b.id,i))).join('');
}
function profileBody(b){
  const links=[...new Set(b.artists.map(a=>a.catalog).filter(Boolean))];
  return `<div class="metarow"><b class="dayflag d${b.day}">DAY ${b.day}</b>12 月 ${28+b.day} 日 <i></i> ${locationTag(b,false)}</div>
        <h2>${esc(b.name)}</h2>
        <p>${esc([b.circle,b.artists[0].genre].filter(Boolean).join(' · '))}</p>
        <div class="sources">${b.artists.filter(a=>a.handle).map(a=>sourceLink('https://x.com/'+encodeURIComponent(a.handle.replace(/^@/,'')),a.handle)+(a.source&&a.source!==a.catalog&&a.source.toLowerCase()!==('https://x.com/'+a.handle.slice(1)).toLowerCase()?sourceLink(a.source,'原帖'):'')).join('')}${links.map(url=>sourceLink(url,b.kind==='company'?'企业手册':'社团目录')).join('')}</div>
        ${b.hint||b.mode.includes('缺席')?`<p class="hint">${esc(b.mode)} · ${esc(b.hint)}</p>`:''}
        <div class="profileActions">${activityButtons(b)}${b.kind?btn('placeEdit',b.id,icon('Pencil')+'修改摊位','link'):''}</div>${profileOrders(b)}${signProfile(b)}`;
}
function updateProfile(b){$('.profile',editDlg).innerHTML=profileBody(b);previewEdit()}
function scrollEditorTo(target,center=false){
  if(!target)return;
  const pane=$('.scrollEdit',editDlg);
  const inset=center?Math.max(8,(pane.clientHeight-target.offsetHeight)/2):8;
  pane.scrollTop+=target.getBoundingClientRect().top-pane.getBoundingClientRect().top-inset;
}
function openEdit(id,focus){
  const b=byId[id],r=rec(id),photos=(r.photos||[]).map(p=>({...p}));
  const ctx=edit={id,photos,goods:[...(r.goods||[])],dirty:false,saving:false};
  const rowHead='<div class="productRow cap"><span>种类</span><span>单价（日元）</span><span>想买数量</span></div>';
  editDlg.innerHTML=`<form id="details">
    ${dialogHead('编辑摊位','closeEdit')}
    <div class="scrollEdit">
      <div class="profile">${profileBody(b)}</div>
      <div class="editMarks">
        <label class="liked"><input type="checkbox" name="liked" ${r.liked?'checked':''}><span>${icon('Heart')}喜欢${b.kind==='company'?'摊位':'画师'}</span></label>
        <label class="bookmarked"><input type="checkbox" name="bookmarked" ${r.bookmarked?'checked':''}><span>${icon('Star')}收藏本期品书</span></label>
      </div>
      <section class="planBar">
        <label class="tick"><input type="checkbox" name="inPlan" ${r.inPlan?'checked':''}>加入计划</label>
        ${planControls(r)}
      </section>
      <div id="moveFirst" class="warn" hidden></div>
      <section id="paper">
        ${availability('paper','色纸','Palette',r)}
        ${shikishiFor(b).map(shikishiBrief).join('')}
        <div id="paperOptions">
          ${select('获取方式','name="way"',ways,r.way,'选择获取方式')}
          <div class="drawDetails" hidden>
            <small>每抽购买一张随机迷你色纸，有机会抽到直笔色纸等大奖。预算按每抽价格 × 抽数计算。</small>
            <label>大当り（大奖）<input class="plain" name="jackpot" value="${esc(r.jackpot||'直笔色纸')}" placeholder="直笔色纸" maxlength="150"></label>
          </div>
          ${rowHead}${productRow('paper',r)}
        </div>
        ${photoArea('paper','色纸')}
      </section>
      <section id="books">
        ${availability('books','刊物','BookOpen',r)}
        <div id="booksOptions">${rowHead}${['fresh','old','set'].map(k=>productRow(k,r)).join('')}</div>
      </section>
      <section id="goods">
        <div class="cardHead"><h3>${icon('Package')}${b.kind==='company'?'企业自购商品':'其他谷子'}</h3>${btn('addGood','',icon('Plus')+'添加一项','link')}</div>
        <small class="hint">${b.kind==='company'?'数量大于 0 的商品计入自购清单，代购另算。':'数量大于 0 就计入自购。已登记的色纸无需重复添加。'}</small>
        <div id="extraList">${ctx.goods.map(goodRow).join('')}</div>
      </section>
      <section id="note">
        <div class="cardHead"><h3>${icon('NotepadText')}备注</h3></div>
        <textarea class="plain" name="note" rows="3" placeholder="例如限购数量、抽选时间、委托事项…" aria-label="摊位备注">${esc(r.note)}</textarea>
        ${photoArea('general','摊位')}
      </section>
    </div>
    <div class="foot">
      <div id="subtotal"></div>${btn('closeEdit','','取消','outline')}<button class="primary" type="submit">保存</button>
    </div>
  </form>`;
  const f=ctx.form=$('#details');ctx.fields=f.elements;
  f.oninput=e=>{
    ctx.dirty=true;
    const el=e.target;
    if((['prio','importance','visitTime'].includes(el.name)&&el.value)||(el.name==='prioritizeOrder'&&el.checked)||(el.name.endsWith('Qty')&&+el.value>0))ctx.fields.inPlan.checked=true;
    if(['prio','importance','visitTime','prioritizeOrder'].includes(el.name)||(el.name==='inPlan'&&!el.checked))ctx.prioTouched=true;
    if(el.name==='inPlan'&&!el.checked)clearPlanFields(ctx.fields);
    previewEdit();
  };
  f.onchange=e=>{
    const kind=e.target.dataset.file;
    if(!kind)return;
    for(const file of e.target.files){
      if(!file.type.startsWith('image/'))continue;
      const key=Date.now()+'-'+Math.random().toString(36).slice(2);
      photos.push({key,kind,file,url:URL.createObjectURL(file)});
    }
    e.target.value='';ctx.dirty=true;drawPhotos();
  };
  f.onsubmit=saveEdit;
  editDlg.oncancel=e=>{e.preventDefault();requestClose()};
  drawPhotos();previewEdit();editDlg.showModal();
  if(focus==='add')editAction('addGood');
  else if(focus)scrollEditorTo($('#'+focus,editDlg));
  for(const p of photos)if(!p.file)photoTx('readonly',store=>store.get(p.key)).then(file=>{
    if(edit===ctx&&ctx.photos.includes(p)&&file){p.url=URL.createObjectURL(file);drawPhotos()}
  }).catch(()=>{if(edit===ctx)editWarning('图片读取失败，请检查浏览器存储权限。')});
}
function drawPhotos(){
  for(const kind of ['paper','general']){
    $('#'+kind+'Pictures').innerHTML=edit.photos.map((p,i)=>p.kind===kind?`<div class="thumb">
      ${btn('viewPhoto',i,p.url?`<img src="${esc(p.url)}" alt="已添加图片">`:icon('ImageOff'),'','查看大图')}
      ${btn('deletePhoto',i,icon('X'),'delPhoto','移除图片')}</div>`:'').join('');
  }
}
function draft(){
  const {fields:f,id,goods,photos}=edit;
  const get=k=>({price:f[k+'Price'].value===''?'':Number(f[k+'Price'].value),qty:Number(f[k+'Qty'].value)});
  const r={...rec(id),inPlan:f.inPlan.checked,paper:f.paper.value,way:f.way.value,jackpot:f.way.value===randomPaper?f.jackpot.value.trim()||'直笔色纸':'',books:f.books.value,note:f.note.value,
    liked:f.liked.checked,bookmarked:f.bookmarked.checked,photos:photos.map(({key,kind})=>({key,kind}))};
  if(edit.prioTouched)applyPlanFields(r,f);
  for(const k in products){
    const item=get(k);
    r[k+'Item']=setBoughtQty(item,boughtQty(r[k+'Item']));
  }
  r.goods=Array.from(edit.form.querySelectorAll('[data-good]'),row=>{
    const k=row.dataset.good,n=+k.slice(5);
    const type=f[k+'Type'].value,item=get(k);
    return setBoughtQty({...item,type,name:f[k+'Name']?.value.trim()||'',note:f[k+'Note'].value},type===goods[n].type?boughtQty(goods[n]):0);
  });
  return r;
}
function fSetDrawLabels(f,draw){
  f.paperPrice.setAttribute('aria-label',draw?'每抽价格':'色纸单价');
  f.paperQty.setAttribute('aria-label',draw?'计划抽数':'色纸数量');
}
function previewEdit(){
  const r=draft(),id=edit.id;
  for(const k of ['paper','books']){
    const div=$('#'+k+'Options');div.hidden=r[k]!=='有';
    for(const input of div.querySelectorAll('input'))input.disabled=div.hidden;
  }
  const draw=r.way===randomPaper;
  $('.drawDetails',edit.form).hidden=!draw;
  const labels=$('#paperOptions .cap',edit.form).children;
  labels[1].textContent=draw?'每抽（日元）':'单价（日元）';
  labels[2].textContent=draw?'计划抽数':'想买数量';
  fSetDrawLabels(edit.fields,draw);
  const bill=totals(items(r));
  $('#subtotal').innerHTML=`<strong>自购小计 · ${money(bill.sum)}</strong><small>${bill.qty} 件${bill.pending?'，'+bill.pending+' 件待询价':''}${!r.inPlan&&bill.qty?' · 未加入计划':''}</small>`;
  const old=r.prio==='首摊'&&planned(byId[id].day).find(b=>b.id!==id&&rec(b.id).prio==='首摊');
  $('#moveFirst').hidden=!old;
  if(old)$('#moveFirst').textContent='保存后，原首摊「'+old.name+'」将改为次摊。';
}
function editWarning(msg){
  showSmall(dialogHead('提示')+'<p class="info">'+esc(msg)+'</p><div class="foot">'+btn('closeSmall','','知道了','primary')+'</div>');
}

async function saveEdit(e){
  e.preventDefault();
  if(edit.saving)return;
  const context=edit,r=draft(),{id,photos}=edit;
  edit.saving=true;
  const newFiles=photos.filter(p=>p.file),obsolete=(rec(id).photos||[]).filter(p=>!photos.some(q=>p.key===q.key));
  try{
    if(newFiles.length)await photoTx('readwrite',s=>{for(const p of newFiles)s.put(p.file,p.key)});
  }catch{
    edit.saving=false;editWarning('照片无法保存。请检查可用空间和浏览器权限，或移除新照片后重试。');return
  }
  if(edit!==context)return;
  const msg=savePlan(id,r);
  if(localOK&&obsolete.length)photoTx('readwrite',s=>{for(const p of obsolete)s.delete(p.key)}).catch(()=>{});
  finishEdit();refreshData();notify(msg||'已保存摊位信息');
}
function requestClose(){
  if(!edit||edit.saving)return;
  if(!edit.dirty){finishEdit();return}
  showSmall(dialogHead('放弃未保存的更改？')+`<div class="foot">${btn('discard','','放弃更改','outline')}${btn('closeSmall','','继续编辑','primary')}</div>`)
}
function finishEdit(){
  for(const p of edit.photos)if(p.url)URL.revokeObjectURL(p.url);
  editDlg.close();editDlg.innerHTML='';edit=null;
}
function editAction(act,id,el){
  if(!edit)return;
  const f=edit.fields;
  switch(act){
    case 'closeEdit':requestClose();return;
    case 'discard':$('#small').close();finishEdit();return;
    case 'addGood':{
      const g={type:'其他',price:'',qty:1,note:''},idx=edit.goods.push(g)-1;
      $('#extraList').insertAdjacentHTML('beforeend',goodRow(g,idx));f.inPlan.checked=true;
      scrollEditorTo($('#extraList').lastElementChild,true);break;
    }
    case 'delGood':el.closest('.goodRow').remove();break;
    case 'plus':case 'minus':{
      const q=f[id+'Qty'];q.value=Math.min(9999,Math.max(0,+q.value+(act==='plus'?1:-1)));
      if(+q.value>0)f.inPlan.checked=true;
      break;
    }
    case 'deletePhoto':{
      const p=edit.photos.splice(+id,1)[0];if(p.url)URL.revokeObjectURL(p.url);drawPhotos();break;
    }
    case 'viewPhoto':{
      const p=edit.photos[id];if(!p?.url)return;
      $('#viewer').innerHTML=btn('closePhoto','',icon('X'),'round','关闭大图')+`<img src="${esc(p.url)}" alt="摊位图片">`;
      $('#viewer').showModal();return;
    }
    case 'closePhoto':$('#viewer').close();return;
    default:return;
  }
  edit.dirty=true;previewEdit();
}
