'use strict';
// The install UI and offline shell don't own any user records. All reads and
// writes go through the same v5 JSON/IndexedDB implementation as the Mac copy.
(()=>{
  const version=document.querySelector('meta[name="comipath-build"]').content;
  const root=document.documentElement,bar=document.getElementById('offlineBar');
  const home=!!navigator.standalone||matchMedia('(display-mode: standalone)').matches;
  const ios=/iP(ad|od|hone)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const sw=navigator.serviceWorker;
  const supported=window.isSecureContext&&!!sw&&!!window.caches;
  const dismissKey='comipath.install.'+version+(home?'.home':'');
  let dismissed=false;
  try{dismissed=localStorage.getItem(dismissKey)==='1'}catch{}
  let phase='loading',detail='',count=0,total=0,changed=false,registration,checking=false;
  let timeout,lastCheck=0;
  const label=()=>phase==='ready'?'离线就绪':phase==='loading'?'正在保存离线资料':phase==='unsupported'?'此处无法安装':'离线资料未备齐';
  function action(text,key,cls='outline'){
    return `<button type="button" data-pwa="${key}" class="${cls}">${text}</button>`;
  }
  function update(){
    const ok=phase==='ready',pending=phase==='loading';
    const caption=ok?changed?'新版已下载':home?'查看详情':ios?'添加到主屏幕':'安装说明':pending&&total?count+' / '+total:'查看详情';
    const badge=icon(ok?'CircleCheck':pending?'HardDriveDownload':'TriangleAlert');
    bar.hidden=ok&&dismissed&&!changed;
    if(!bar.hidden){
      bar.innerHTML=`<button type="button" data-pwa="details" aria-label="离线状态与安装说明">${badge}<b>${label()}</b><span>${caption}</span></button>`+
        (ok&&!changed?action(icon('X')+'<span class="visuallyHidden">收起离线状态</span>','dismiss','iconbtn'):'');
    }
    for(const link of document.querySelectorAll('[data-pwa="panel"]')){
      link.innerHTML=badge+'安装与离线使用 · '+label();
    }
    const info=document.getElementById('offlineInfo');
    if(info){
      const desc=ok?'摊位、馆图、色纸资料和网页功能均已保存在此设备。X 原帖和外部链接需要联网。':
        pending?'正在下载离线资料，请保持此页面打开。':detail;
      const hint=home?'首次从桌面打开时请保持联网，确认此处显示「离线就绪」后，再开飞行模式重开一次。':
        '在 iPhone 的 Safari 中点「分享」和「添加到主屏幕」。如果出现「作为网页 App 打开」，请开启它。添加后，联网点开桌面图标，再等一次「离线就绪」。';
      info.innerHTML=`<div class="offlineState">${badge}<b>${label()}</b>
          ${total?'<span>'+count+' / '+total+'</span>':''}</div>
        ${pending&&total?'<progress max="'+total+'" value="'+count+'"></progress>':''}
        <p>${esc(desc)}</p>
        ${changed?'<p>新版本已经下载。等 JSON 保存后关闭所有手帐窗口，再从主屏幕打开即可更新。</p>':''}
        <h3>${home?'从主屏幕离线打开':'安装到 iPhone'}</h3><p>${hint}</p>
        <h3>迁移与备份</h3><p>请从桌面图标进入后再导入 Mac 下载的最新 JSON 副本。Safari、桌面版和其他设备的进度各自保存。导入会替换当前进度。</p>
        <p>清理网站数据或删除应用前请下载副本。锁屏后如需提醒，请提前导出日历。</p>
        <div class="offlineActions">${action('进度与备份','json','primary')}
        ${supported&&!pending?action(ok?'检查更新':'重新下载','retry'):''}</div>
        <small>ComiPath · C109　${version.slice(0,8)}</small>`;
    }
    root.dataset.offline=phase;
  }
  function status(value,message=''){
    phase=value;detail=message;
    clearTimeout(timeout);
    if(value==='loading')timeout=setTimeout(()=>status('error','下载超时。请检查网络和剩余空间，保持页面在前台，再重新下载。'),90000);
    update();
  }
  function failure(){
    status('error','请联网重新下载。若仍失败，请检查设备剩余空间、站点登录状态和浏览器的离线存储权限。');
  }
  function query(worker,type){
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timeout=setTimeout(()=>{channel.port1.close();reject(Error('worker timeout'))},type==='repair'?100000:8000);
      channel.port1.onmessage=e=>{
        channel.port1.close();clearTimeout(timeout);
        if(e.data.error)reject(Error('offline check'));else resolve(e.data);
      };
      worker.postMessage({app:'ComiPath',type},[channel.port2]);
    });
  }
  async function verify(repair=false){
    const worker=sw.controller;
    if(!worker||checking)return;
    checking=true;
    try{
      let data=await query(worker,'check');
      if(data.version!==version){
        status('error','网页与离线资料版本不同。请等 JSON 保存完毕，关闭所有手帐窗口再打开。');return;
      }
      if(data.count!==data.total&&(repair||navigator.onLine)){
        status('loading');
        data=await query(worker,'repair');
      }
      count=data.count;total=data.total;
      if(total&&count===total){
        lastCheck=Date.now();status('ready');
        if(home)navigator.storage?.persist?.().catch(()=>{});
      }else failure();
    }catch{failure()}finally{checking=false}
  }
  function watch(reg){
    const onChange=()=>{
      const job=reg.installing;
      if(!job)return;
      job.addEventListener('statechange',()=>{
        if(job.state==='redundant'&&!sw.controller&&phase==='loading')failure();
        if(job.state==='installed'&&reg.active&&reg.active!==job){changed=true;update()}
      });
    };
    reg.addEventListener('updatefound',onChange);
    onChange();
    if(reg.waiting&&reg.active){changed=true;update()}
  }
  async function connect(){
    if(!supported){
      status('unsupported','请在 Safari 中打开原 HTTPS 安装地址。文件预览和普通局域网 HTTP 地址无法安装此离线版。');return;
    }
    if(sw.controller)verify();
    try{
      const reg=await sw.register('./sw.js',{scope:'./',updateViaCache:'none'});
      if(registration!==reg){registration=reg;watch(reg)}
      if(sw.controller)verify();
    }catch{
      if(!sw.controller)failure();
    }
  }
  // Help and the file menu remain available after dismissing the install strip.
  const dialog=document.getElementById('small');
  new MutationObserver(()=>{
    const panel=dialog.querySelector('#jsonPanel, .info:has(.eventCover)');
    if(!panel||panel.querySelector('[data-pwa="panel"]'))return;
    const target=panel.querySelector('.eventCover,.fileActions');
    if(!target)return;
    target.insertAdjacentHTML('afterend',action('安装与离线使用','panel','link offlineLink'));
    update();
  }).observe(dialog,{childList:true});
  document.addEventListener('click',async e=>{
    const key=e.target.closest('[data-pwa]')?.dataset.pwa;
    if(key==='dismiss'){
      dismissed=true;try{localStorage.setItem(dismissKey,'1')}catch{}
      update();
    }
    if(key==='details'||key==='panel'){
      showSmall(dialogHead('安装与离线使用')+'<div id="offlineInfo"></div>');
      update();if(supported&&sw.controller)verify();
    }
    if(key==='json')openJSON();
    if(key==='retry'){
      const ready=phase==='ready';
      if(!ready){status('loading');if(sw.controller)await verify(true);else await connect()}
      if(!registration)return;
      try{
        await registration.update();
        if(ready)notify(registration.installing?'正在下载新版':registration.waiting?'新版已下载，关闭后重开即可更新':'当前已是最新版');
      }catch{if(ready)notify('暂时无法检查更新，已保存的离线版可继续使用')}
    }
  });
  if(supported){
    sw.addEventListener('controllerchange',()=>verify());
    sw.addEventListener('message',event=>{
      const d=event.data;
      if(!d||d.app!=='ComiPath'||d.version!==version)return;
      if(d.type==='progress'&&phase!=='ready'){count=d.count;total=d.total;status('loading')}
      if(d.type==='failed'&&phase!=='ready'){
        if(d.file==='quota')status('error','设备空间不足。请腾出空间再重试，保留本应用的网站数据。');
        else failure();
      }
      if(d.type==='active')verify();
    });
    addEventListener('online',()=>{if(phase==='error')sw.controller?verify(true):connect()});
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)return;
      if(sw.controller&&Date.now()-lastCheck>60000)verify();
      else if(phase==='error'&&navigator.onLine)connect();
    });
  }
  status('loading');
  connect();
})();
