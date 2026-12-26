/* 养殖户端与管理端使用同一套塘口、回执、排程和批次模型。 */
const Farmer=(()=>{
  'use strict';
  const tabs={home:['House','塘口'],devices:['SlidersHorizontal','设备'],production:['NotebookPen','塘记'],alarms:['Bell','消息'],me:['UserRound','我的']};
  const titles={home:'我的塘口',monitor:'塘口详情',devices:'设备控制',production:'养殖日志',alarms:'消息中心',tasks:'执行记录',me:'我的'};
  const title=()=>titles[currentPage()];
  const conn=()=>FarmLink.peer();
  const pair=()=>`<button class="f-pair" data-act="pair">${icon(conn()?'Link2':'ScanLine',17)}${conn()?'已连接':'配对'}</button>`;
  const next=()=>icon('ChevronRight',16);
  const display=p=>p.id+' 号塘';
  const running=p=>Object.values(p.devices).filter(Boolean).length;
  const issue=p=>active(p.id).find(a=>a.key==='do')||active(p.id)[0];
  const badge=p=>Orders.faulted(p.id)?tag('设备故障','danger'):issue(p)?tag(issue(p).title,severity(issue(p))):tag('正常');
  const mini=(f,i,t,attrs='')=>`<button data-f="${f}" ${attrs}>${icon(i,20)}${t}</button>`;
  function shell(){
    const page=currentPage(),picked=({monitor:'home',tasks:'devices'})[page]||page;
    $('#nav').innerHTML=Object.entries(tabs).map(([k,[ic,t]])=>`<a href="#${k}" ${picked===k?'aria-current="page"':''}>${icon(ic,22)}${t}${k==='alarms'?'<b id="f-num" hidden></b>':''}</a>`).join('');
    if(!$('#f-qr').children.length&&window.qrcode&&location.protocol.startsWith('http')){
      const qr=window.qrcode(0,'M');qr.addData(location.origin+location.pathname);qr.make();
      $('#f-qr').innerHTML=qr.createSvgTag(3,12);
    }
  }
  function update(){
    const n=active().length;
    $('#f-num').hidden=!n;$('#f-num').textContent=n;
  }
  function header(page){
    return `<div class="f-bar"><a aria-label="返回${page==='tasks'?'设备':'塘口'}" href="#${page==='tasks'?'devices':'home'}">${icon('ChevronLeft',22)}</a><strong>${title()}</strong>${pair()}</div>`;
  }
  const water=p=>`<button class="f-water" data-act="locate" data-id="${p.id}" aria-label="查看${p.id}水质">${['do','temp','ph'].map(k=>{
    const [name,u,ic,c]=metrics[k],a=active(p.id).find(a=>a.key===k);
    return `<span style="--mc:${c}" class="${a?severity(a):''}"><small>${icon(ic,15)}${name}</small><strong>${val(k,p.metrics[k])}</strong> ${u}</span>`;
  }).join('')}</button>`;
  function pondTitle(p){
    return `<button class="f-title" data-act="locate" data-id="${p.id}">${fish(p)}<span><strong>${display(p)}</strong><small>${p.species} · ${p.area} 亩 · 第 ${p.days} 天</small></span>${badge(p)}${next()}</button>`;
  }
  function pondCard(p){
    const a=issue(p),key=a?rule(a.key)[0]:'aerator',on=p.devices[key],task=Orders.open(p.id)[0],pending=busy(p.id,key);
    const action=task&&Orders.faulted(p.id)?`<button class="f-run fault" data-ops="view" data-id="${task.id}">${icon('ClipboardList',16)}查看工单</button>`:
      `<button class="f-run ${on?'running':''}" data-act="${a&&!on?'remedy':'device'}" data-id="${a&&!on?a.id:p.id}" data-key="${key}" ${pending?'disabled':''}>${icon(pending?'LoaderCircle':devices[key][1],18,pending||on&&key==='aerator'?'spin':'')}${pending?'等待回执':on?devices[key][0]+'运行中':'开启'+devices[key][0]}</button>`;
    return `<article class="f-card" data-pond="${p.id}">${pondTitle(p)}${water(p)}
      <div class="f-row">${mini('devices','SlidersHorizontal','设备 '+running(p)+'/3','data-id="'+p.id+'"')}${action}</div>
    </article>`;
  }
  function homePage(){
    const ponds=Sim.ponds;
    const filter=ui.group||'all',items={all:'全部',fish:'鱼塘',shrimp:'虾塘',bad:'异常'};
    const bad=p=>level(p)!=='ok';
    // 固定当次浏览顺序，避免恢复时相邻的开关突然移到指下。
    if(!ui.order)ui.order=ponds.slice().sort((a,b)=>['danger','warn','ok'].indexOf(level(a))-['danger','warn','ok'].indexOf(level(b))).map(p=>p.id);
    const rows=ui.order.map(id=>pond(id)).filter(p=>filter==='all'||(filter==='bad'?bad(p):p.species.includes('虾')===(filter==='shrimp')));
    const n=ponds.filter(bad).length;
    return `<div class="f-cover">
      <div class="f-brand"><img src="${document.querySelector('.f-aside img').getAttribute('src')}" alt="">澜渔智控<small>养殖户端</small>${pair()}</div>
      <button data-act="base" class="f-farm">阳江滨海养殖基地 ${icon('ChevronDown',17)}</button>
      <div class="f-weather">${weather}<b>28°C</b> 多云<i></i>东南风 2 级</div>
      <span class="f-mock">模拟数据</span>
    </div>
    <div class="f-body">
      <section class="f-stats">
        <button data-f="all"><strong>${ponds.length}</strong>在养塘口${next()}</button>
        <a href="#devices"><strong>${ponds.reduce((n,p)=>n+running(p),0)}<small> / ${ponds.length*3}</small></strong>运行设备${next()}</a>
        <button data-f="bad"><strong class="${n?'red':''}">${n}</strong>异常塘口${next()}</button>
      </section>
      <div class="f-menu">
        ${mini('patrol','Eye','记巡塘')}${mini('feed','Wheat','记投喂')}${mini('plan','CalendarClock','定时开关')}${mini('logs','History','查回执')}
      </div>
      <div class="f-heading" id="ponds"><h2>我的塘口</h2><div>${Object.entries(items).map(([k,t])=>`<button data-set="group" data-value="${k}" aria-pressed="${filter===k}">${t}</button>`).join('')}</div></div>
      ${rows.map(pondCard).join('')||empty('当前没有异常塘口')}
    </div>`;
  }
  function controls(p){
    return `<div class="f-switches">${Object.entries(devices).map(([k,[name,ic,kw]])=>{
      const on=p.devices[k],pending=busy(p.id,k),fault=Sim.isFault(p.id,k);
      return `<button class="f-control ${on?'on':''}" role="switch" aria-label="${p.id} ${name}" aria-checked="${on}" data-act="device" data-id="${p.id}" data-key="${k}" ${pending?'disabled':''}>
        ${icon(ic,21,on&&k==='aerator'?'spin':'')}<strong>${name}</strong><small>${kw} kW</small>
        <span class="${fault?'red':''}">${pending?'等待回执':fault?'异常':on?'运行中':'已关闭'}</span>${toggle(on,pending)}
      </button>`;
    }).join('')}<button class="f-control auto" role="switch" aria-label="${p.id} 智能联动" aria-checked="${p.auto}" data-act="auto" data-id="${p.id}">
      ${icon('Zap',20)}<strong>智能联动</strong><small>低氧增氧 · 高温开泵</small>${toggle(p.auto,false)}</button></div>`;
  }
  function detail(){
    const p=pond();
    return `<article class="f-card f-over">
      <div class="f-title">${fish(p)}<span>${pondPick(p)}<small>${p.species} · 第 ${p.days} 天</small></span>${badge(p)}</div>
      ${metricGrid(p)}
      ${active(p.id).map(a=>`<button data-act="alarm" data-id="${a.id}" class="f-alert ${severity(a)}">${icon('TriangleAlert',17)}${a.title} · ${alertDescription(a)}${next()}</button>`).join('')}
      <div class="f-row">${mini('patrol','Eye','记巡塘','data-id="'+p.id+'"')}${mini('feed','Wheat','记投喂','data-id="'+p.id+'"')}<a href="#production">塘记 ${next()}</a></div>
    </article>${trendPanel()}<article class="f-card"><div class="f-heading"><h2>设备控制</h2>${mini('plan','CalendarClock','定时开关','data-id="'+p.id+'"')}</div>${controls(p)}</article>`;
  }
  function devicePage(){
    return `<div class="f-menu">${mini('plan','CalendarClock','新增定时')}${mini('plans','Clock3','定时计划')}${mini('logs','History','查回执')}${mini('orders','ClipboardList','现场工单')}</div>
      <div class="f-heading"><h2>设备列表</h2>${sel('deviceFilter',pondOpts(true),ui.deviceFilter,'筛选设备塘口')}</div>
      ${Sim.ponds.filter(p=>ui.deviceFilter==='all'||ui.deviceFilter===p.id).map(p=>`<article data-pond="${p.id}" class="f-card">${pondTitle(p)}${controls(p)}</article>`).join('')}`;
  }
  function messages(){
    const rows=Sim.alerts.filter(a=>ui.severity==='all'||(ui.severity==='active')===(a.status!=='resolved'));
    return `<div class="f-heading">${segments('severity',{all:'全部',active:'未恢复 '+active().length,resolved:'已恢复'},ui.severity)}
      ${mini('orders','ClipboardList','工单 '+Orders.open().length)}</div>
      ${rows.map(a=>`<button class="f-item ${severity(a)}" data-act="alarm" data-id="${a.id}">
        ${icon(a.status==='resolved'?'CircleCheck':'BellRing',21)}<span><strong>${a.pondId} · ${a.title}</strong>
        <small>${stamp(a.at)} 　${reading(a.key,a.value)}</small></span>${tag(alertDescription(a),severity(a),false)}${next()}</button>`).join('')||empty('当前没有相关告警')}
      <p class="f-help">模拟告警仅在页面内更新。</p>`;
  }
  function tasks(){
    const plan=ui.tab==='plans';
    const rows=(plan?Plans.list:Sim.logs).filter(l=>ui.taskPond==='all'||ui.taskPond===l.pondId);
    return `<div class="f-heading">${segments('tab',{logs:'执行回执',plans:'定时计划',orders:'现场工单'},ui.tab)}</div>
      <div class="f-heading">${sel('taskPond',pondOpts(true),ui.taskPond,'筛选执行塘口')}${plan?mini('plan','Plus','新增定时'):''}</div>
      ${ui.tab==='orders'?`<div class="card">${Orders.page()}</div>`:rows.map(l=>plan?
        `<article class="f-card f-plan"><strong>${l.pondId} · ${devices[l.device][0]}</strong> ${tag(...planStates[l.status])}
        <p>${stamp(l.at)} 至 ${md(l.at)===md(l.until)?time(l.until):stamp(l.until)}</p>${l.detail}
        ${l.status==='waiting'?`<button class="link" data-act="cancel" data-id="${l.id}">取消计划</button>`:''}</article>`:
        `<button class="f-item" data-act="receipt" data-id="${l.id}">${icon(devices[l.device][1],20)}
        <span><strong>${l.pondId} · ${l.on?'开启':'关闭'}${devices[l.device][0]}</strong><small>${stamp(l.at)} · ${l.origin||l.source}</small></span>${logTag(l)}${next()}</button>`).join('')||empty(plan?'暂无定时计划':'暂无执行回执')}
      ${plan?'<p class="f-help">定时计划仅在模拟页面打开期间执行。</p>':''}`;
  }
  function me(){
    return `<article class="f-card f-person">${icon('UserRound',24)}<span><strong>养殖户</strong><small>阳江滨海养殖基地</small></span>${tag(conn()?'管理端直连':'本机模拟','blue')}</article>
    <article class="f-card f-more">
      <button data-act="pair">${icon('ScanLine')}${conn()?'查看配对 · 断开连接':'配对管理端'}${next()}</button>
      <a href="${document.body.dataset.manager}" target="_blank" rel="noopener">${icon('MonitorSmartphone')}打开本机管理平台${next()}</a>
      <button data-act="base">${icon('MapPin')}基地档案${next()}</button>
      <button data-f="orders">${icon('ClipboardList')}现场工单${next()}</button>
      <button data-act="export">${icon('Download')}导出模拟报表${next()}</button>
    </article>
    <p class="f-help">同一浏览器自动同步。另一台设备请在同一局域网内从管理端「手机联动」发起配对。连接时使用管理端存档，断开后恢复本机数据。<br><br>本站仅模拟养殖场景，未连接实际设备。</p>`;
  }
  function page(key){
    if(key==='home')return homePage();
    const html=({monitor:detail,alarms:messages,devices:devicePage,production:Production.page,tasks,me})[key]();
    return header(key)+`<div class="f-body">${html}<p class="f-foot">澜渔智控 · ${conn()?'管理端直连':'本机模拟'} · 仅供演示</p></div>`;
  }
  function confirmOff(id,key){
    show('确认关闭',`<p>关闭 ${id} 号塘的${devices[key][0]}？</p>${notice(pond(id).auto?'如仍有异常，智能联动可能重新启动设备。':'操作将同步至当前模拟基地。')}
    ${actions(`<button class="btn" data-act="close">取消</button><button class="btn primary" data-act="off" data-id="${id}" data-key="${key}">确认关闭</button>`)}`);
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-f]');if(!el)return;
    const {f,id}=el.dataset;
    if(id)ui.pond=id;
    if(f==='devices'){ui.deviceFilter=id;navigate('devices')}
    if(['bad','all'].includes(f)){
      ui.group=f;render();$('#ponds').scrollIntoView({behavior:'smooth'});
    }
    if(['plans','orders','logs'].includes(f)){
      Object.assign(ui,{taskPond:currentPage()==='devices'?ui.deviceFilter:'all',tab:f,source:'all'});navigate('tasks');
    }
    if(f==='plan')addPlan();
    if(f==='feed'||f==='patrol'){
      if(id){closeModal();Production.editor(f);return}
      show('选择'+(f==='feed'?'投喂':'巡塘')+'塘口',`<div class="pick-grid">${Sim.ponds.map(p=>`<button data-f="${f}" data-id="${p.id}">${fish(p)}<strong>${display(p)}</strong><small>${p.species}</small></button>`).join('')}</div>`);
    }
  });
  return {title,page,shell,update,confirmOff};
})();
