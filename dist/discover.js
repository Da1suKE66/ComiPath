'use strict';
// The catalogue is read-only. Only explicit saves create a dated personal booth.
const discovery={query:'',kind:'',offset:0,group:'',day:0};
const discoverKeys=Object.keys(C109_CIRCLES);
const discoverPageSize=24;
function setDiscoverQuery(query='',kind=''){
  Object.assign(discovery,{query:String(query),kind,offset:0,group:''});
}
function discoverResults(raw,kind,day){
  const text=raw.trim(),addr=orderAddress(text);
  if(addr?.error)return {error:addr.error};
  if(addr?.day&&day&&addr.day!==day)return {error:'摊号中的日期与当前选择不同。',otherDay:addr.day};
  day=addr?.day||day;
  const q=/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\//i.test(text)?account(text)||text:text;
  const hall=normalize(q).replace(/(?:馆|館|ホール)$/,'');
  const hallQuery=Object.hasOwn(GUIDE.maps,hall);
  const circle=kind!=='company'&&addr?.kind!=='company';
  const company=kind!=='circle'&&addr?.kind!=='temp';
  const saved=[],papers=[],circles=[],companies=[];
  const scheduled=new Map(),known=new Map(),wanted=new Set();
  for(const b of all){
    if(b.kind==='company'){
      if(!scheduled.has(b.code))scheduled.set(b.code,[]);
      scheduled.get(b.code).push(b.day);
    }
    if(day&&day!==b.day)continue;
    if(b.kind!=='company'&&b.code!=='待定')known.set(b.day+b.code,b);
  }
  // Exact addresses keep letter case, kana and a/b. An ab record owns both sides.
  const inAddress=code=>code.slice(0,3)===addr.code.slice(0,3)&&
    (code===addr.code||code.endsWith('ab')||addr.code.endsWith('ab')||code.length===3||addr.code.length===3);
  if(circle){
    let keys;
    if(!q||hallQuery)keys=discoverKeys.filter(k=>(!day||+k[0]===day)&&(!hallQuery||UPDATE.coords[k.slice(1,4)]?.[0]===hall));
    else if(addr)keys=discoverKeys.filter(k=>(!day||+k[0]===day)&&inAddress(k.slice(1)));
    else keys=searchCircles(q,day,discoverKeys.length).map(row=>row.key);
    for(const key of keys){
      const base=key.slice(0,4),b=known.get(key)||known.get(base+'ab')||known.get(base);
      if(b&&q)wanted.add(b.id);
      else circles.push(key);
    }
    if(q)for(const n of shikishiNews){
      const b=n.desks.map(paperDesk).find(b=>b&&(!day||b.day===day)&&
        (addr?inAddress(b.code):hallQuery?b.hall===hall:paperMatches(q,n,b)));
      if(b)papers.push({n,b});
    }
  }
  if(q)for(const b of all){
    const corp=b.kind==='company';
    if((day&&b.day!==day)||!(corp?company:circle))continue;
    if(wanted.has(b.id)||(addr?(corp?b.code===addr.code:inAddress(b.code)):hallQuery?b.hall===hall:matches(b,q)))saved.push(b);
  }
  if(company){
    const existing=new Set(saved.filter(b=>b.kind==='company').map(b=>b.code));
    for(const [code,c] of Object.entries(CORPORATE.entries)){
      if(existing.has(code))continue;
      if(addr?code!==addr.code:hallQuery?c.hall!==hall:q&&!searchNames(q,[c.hall+code,...companyTerms(code)]))continue;
      companies.push({code,c,dates:(scheduled.get(code)||[]).sort()});
    }
    if(!q)companies.sort((a,b)=>Number(!!b.c.handle)-Number(!!a.c.handle));
  }
  return {day,saved,companies,circles,papers};
}
function discoverRow(where,name,description,actions){
  return `<div class="disRow"><div class="disAddress">${where}</div><div class="disName"><strong>${esc(name)}</strong>
    ${description?'<small>'+esc(description)+'</small>':''}</div><div class="disActions">${actions}</div></div>`;
}
function discoverAction(act,id,glyph,text,label){
  return btn(act,id,icon(glyph)+text,'link',label||text);
}
function discoverSaved(b){
  const corp=b.kind==='company',r=rec(b.id);
  const labels=[corp?'企业':b.kind==='temp'?'非关注':'关注',r.inPlan?'计划内':'',b.circle!==b.name?b.circle:'',b.artists[0].handle];
  const actions=[
    r.inPlan?'':discoverAction('discoverPlan',b.id,'Plus','加入计划','加入计划 · '+placeLabel(b)),
    discoverAction('tasks',b.id,'ListChecks','任务','查看任务 · '+placeLabel(b)),
    discoverAction('edit',b.id,'SquarePen','编辑','编辑 · '+placeLabel(b)),
    discoverAction('addOrder',b.id,'ShoppingBag','代购','添加代购 · '+placeLabel(b)),
    corp?discoverAction('companyBuy',b.id,'ShoppingCart','自购','添加自购 · '+placeLabel(b)):'',
    corp&&companyDates(b).size<days.length?discoverAction('companyMore',b.id,'CalendarDays','加日期','加日期 · '+b.name):''
  ];
  return discoverRow(paperDayLabel(b)+locationTag(b),b.name,labels.filter(Boolean).join(' · '),actions.join(''));
}
function discoverCircle(key){
  const b=paperDesk(key);
  if(!b)return '';
  if(b.existing)return discoverSaved(b.existing);
  const code=placeAddress(b);
  const pin=btn('discoverMap',key,icon('MapPin')+esc(code),'link','查看 D'+b.day+' '+code+' 的位置');
  const add=discoverAction('discoverAdd',key,'Plus','加入计划','加入计划 · D'+b.day+' '+code+' '+b.name);
  const order=discoverAction('circleOrder',key,'ShoppingBag','代购','添加代购 · D'+b.day+' '+code+' '+b.name);
  return discoverRow(paperDayLabel(b)+pin,b.name,[b.circle!==b.name?b.circle:'',b.handle].filter(Boolean).join(' · '),
    order+add+sourceLink(b.catalog,'目录'));
}
function discoverCompany({code,c,dates}){
  const tags=[c.handle?'关注账号 '+c.handle:'',dates.length?'已添加 '+dates.map(d=>'D'+d).join('、'):''];
  const add=dates.length===days.length?'<small>三天已加</small>':
    discoverAction('companyAdd',code,'Plus',dates.length?'加日期':'添加',(dates.length?'加日期':'添加')+' · '+c.name);
  const label=c.hall+' '+code;
  const pin=hasPoint(c)?btn('discoverCompanyMap',code,icon('MapPin')+esc(label),'link','查看 '+label+' 的位置'):locationTag({...c,code},false);
  return discoverRow(pin,c.name,tags.filter(Boolean).join(' · '),
    discoverAction('companyBuy',code,'ShoppingBag','自购','为 '+c.name+' 添加自购商品')+
    discoverAction('companyOrder',code,'ListChecks','代购','为 '+c.name+' 加代购单')+add);
}
function discoverPaper({b,n}){
  return discoverRow(paperDayLabel(b)+esc(placeAddress(b)),n.name,
    [shikishiLabel(n),n.title,n.when].filter(Boolean).join(' · '),
    btn('paperFind',b.key,'查看公告'+icon('ChevronRight'),'link','查看色纸公告 · '+n.name,'data-handle="'+esc(n.handle)+'"'));
}
function updateDiscover(){
  const out=$('#discoverResults');
  if(!out)return;
  const {query,kind}=discovery,typed=!!query.trim();
  const result=discoverResults(query,kind,filter.day);
  if(result.error){
    out.innerHTML=zero('请核对摊号',result.error,result.otherDay?btn('discoverDay',result.otherDay,'切到 Day '+result.otherDay,'outline'):'');
    return;
  }
  const groups=[
    ['saved','已收录','Bookmark',discoverSaved],
    ['papers','相关色纸公告','Palette',discoverPaper],
    ['companies','企业目录','Building2',discoverCompany],
    ['circles',typed?'社团候选':'社团目录','Store',discoverCircle]
  ].filter(([key])=>result[key].length);
  if(!groups.length){
    out.innerHTML=zero('没有找到匹配项','可切换日期、搜索其他名称，或在上方手动添加摊位。',btn('discoverReset','','重置搜索','outline'));
    return;
  }
  const group=groups.find(([key])=>key===discovery.group)||groups[0];
  const [key,label,glyph,row]=group,rows=result[key],total=rows.length;
  const pageSize=key==='companies'?total:discoverPageSize;
  const offset=discovery.offset=discovery.offset<total?discovery.offset:0;
  const tabs=groups.map(([id,title])=>btn('discoverGroup',id,title+' <b>'+result[id].length.toLocaleString('en-US')+'</b>','',
    title+' '+result[id].length,'aria-pressed="'+(id===key)+'"')).join('');
  const pager=total<=pageSize?'':`<div class="disPager">
    ${btn('discoverPrev','',icon('ChevronLeft')+'上一页','outline','',offset?'':'disabled')}
    <small>${offset+1}–${Math.min(total,offset+pageSize)} / ${total}</small>
    ${btn('discoverNext','','下一页'+icon('ChevronRight'),'outline','',offset+pageSize<total?'':'disabled')}</div>`;
  const company=key==='companies';
  out.innerHTML=`${groups.length>1?'<div class="disTabs" role="group" aria-label="查看结果分组">'+tabs+'</div>':''}
    <div class="panel">
      <div class="disHeading"><h3>${icon(glyph)}${label} ${groups.length===1?'<small>'+total.toLocaleString('en-US')+'</small>':''}</h3>
        ${company?sourceLink(companySource,'官方手册'):''}</div>
      ${company?'<small class="disHours"><span>日本时间</span><span>12/29–30 10:30–17:00</span><span>12/31 10:30–16:00</span></small>':''}
      ${rows.slice(offset,offset+pageSize).map(row).join('')}
      ${pager}
    </div>`;
}
function discoverAdd(key,artist=null,inPlan=true){
  // Resolve again at click time in case another tab already saved the booth.
  const row=circleChoice(key);
  if(!row||!row.name.trim()||!row.hall)return notify('请核对摊位信息。');
  const {day,code,hall,name,circle,handle,duplicate}=row;
  if(duplicate)return inPlan?discoverPlan(duplicate.id):duplicate.id;
  let id;
  do{id='temp-'+uid()}while(Object.hasOwn(plan,id));
  const custom={kind:'temp',day,code,hall,name:artist?.name||name,circle,xAccount:account(artist?.handle||handle)};
  const warn=savePlan(id,{inPlan,custom});
  refreshData();notify(warn||(inPlan?'已加入 Day '+day+' 计划 · '+code:'已添加摊位 · '+code));
  return id;
}
function discoverPlan(id){
  const b=byId[id];
  if(!b)return;
  const warn=savePlan(id,{...rec(id),inPlan:true});
  refreshData();notify(warn||'已加入 Day '+b.day+' 计划 · '+b.code);
  return id;
}
function renderDiscover(){
  const root=$('#discoverRoot');
  if(!root)return;
  if(discovery.day!==filter.day)Object.assign(discovery,{offset:0,day:filter.day});
  root.innerHTML=`<div class="disTools">
      ${searchbox('discoverQuery',discovery.query,'摊位号、画师、社团、企业或 @账号')}
      ${select('搜索类型','id="discoverKind"',[['circle','社团'],['company','企业']],discovery.kind,'全部类型')}
      ${btn('tempAdd','',icon('Plus')+'非关注摊位','outline','添加非关注摊位')}
      ${btn('companyAdd','',icon('Plus')+'企业摊位','outline','添加企业摊位')}
    </div>
    <div id="discoverResults"></div>`;
  const input=$('#discoverQuery');
  if(matchMedia('(max-width:540px)').matches)input.placeholder='画师、企业、摊号…';
  input.setAttribute('autocapitalize','none');input.spellcheck=false;
  let timer;
  function search(){
    clearTimeout(timer);
    if(input.isConnected)updateDiscover();
  }
  input.oninput=e=>{
    clearTimeout(timer);setDiscoverQuery(input.value,discovery.kind);
    if(e.isComposing)return;
    timer=setTimeout(search,150);
  };
  input.oncompositionend=()=>{setDiscoverQuery(input.value,discovery.kind);timer=setTimeout(search,150)};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){search();input.blur()}};
  $('#discoverKind').onchange=e=>{setDiscoverQuery(input.value,e.target.value);search()};
  root.onclick=e=>{
    const button=e.target.closest('[data-act]');
    if(!button)return;
    const {act,id}=button.dataset;
    if(act==='discoverReset'){setDiscoverQuery();renderDiscover();return}
    if(act==='discoverGroup'){discovery.group=id;discovery.offset=0;search();return}
    if(act==='discoverPrev'||act==='discoverNext'){
      discovery.offset=Math.max(0,discovery.offset+(act==='discoverNext'?1:-1)*discoverPageSize);
      search();$('#discoverResults').scrollIntoView({block:'start'});return;
    }
    if(act==='discoverDay'){setSharedDay(+id);renderList();return}
    if(act==='discoverMap'){const b=paperDesk(id);if(b)previewPaperMap(b);return}
    if(act==='discoverCompanyMap'){
      const day=orderAddress(discovery.query)?.day||filter.day;
      previewPaperMap({...CORPORATE.entries[id],kind:'company',code:id,day});return;
    }
    if(act==='discoverAdd'){discoverAdd(id);return}
    if(act==='discoverPlan'){discoverPlan(id);return}
    if(!filter.day&&['companyBuy','companyAdd','companyOrder'].includes(act)&&id){
      const d=orderAddress(discovery.query)?.day;
      if(d){setSharedDay(d);renderList()}
    }
  };
  updateDiscover();
}
