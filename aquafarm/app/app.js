/* 演示站点，用原生浏览器组件渲染，支持 file:// 离线打开。 */
'use strict';
const $ = q => document.querySelector(q);
const $$ = q => [...document.querySelectorAll(q)];
const icon = (name, size=18, cls='') => `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[name]||''}</svg>`;
const farmerMode=document.body.classList.contains('farmer');
const pages = {
  home: ['LayoutDashboard', '养殖总览'], monitor: ['Activity', '水质监测'], devices: ['SlidersHorizontal','设备控制'],
  tasks: ['ClipboardList','执行中心'], alarms: ['BellRing','告警管理'], production: ['NotebookPen','生产台账']
};
if(farmerMode)pages.me=['UserRound','我的'];
const metrics = {
  do: ['溶解氧','mg/L','Bubbles','#247bfa',2],
  temp: ['水温','°C','Thermometer','#fc8a29',1],
  ph: ['pH 值','','FlaskConical','#8364e9',1],
  nh3: ['氨氮','mg/L','Droplet','#0eb59f',2]
};
const devices = {aerator:['增氧机','Fan','1.5'], feeder:['投饵机','Wheat','0.4'],pump:['水泵','Waves','2.2']};
const ranges = {0:'近 1 分钟',1:'近 1 小时',24:'近 24 小时',168:'近 7 天'};
const species = ['加州鲈','南美白对虾','草鱼','罗氏沼虾'];
const paths = [
 'M45 82 Q48 69 70 68 L274 66 Q297 65 296 82 L291 178 Q290 200 266 200 L54 199 Q30 199 34 174 Z',
 'M315 82 Q316 65 340 65 L553 63 Q575 63 577 80 L588 178 Q590 202 561 201 L330 201 Q305 201 306 179 Z',
 'M601 79 Q599 60 617 60 L818 56 Q842 55 845 74 L873 175 Q878 199 853 199 L638 199 Q612 199 609 180 Z',
 'M30 242 Q33 221 55 221 L274 218 Q299 218 296 242 L289 353 Q287 379 262 379 L39 378 Q11 378 15 352 Z',
 'M314 240 Q316 218 340 218 L568 216 Q592 216 594 239 L607 356 Q609 381 578 381 L332 381 Q305 381 307 353 Z',
 'M616 238 Q614 216 637 216 L849 216 Q874 216 879 239 L902 350 Q906 378 876 378 L653 378 Q630 378 629 353 Z'
];
const ui = { pond:'A01', metric:'do', hours:24, map:'image', expanded:false, zoom:1, pan:[0,0], tab:'logs',
  severity:'all', source:'all', taskPond:'all', monitorFilter:'all', alarmPond:'all', deviceFilter:'all', updates:'alarms'};
const currentPage = () => Object.hasOwn(pages,location.hash.slice(1)) ? location.hash.slice(1) : 'home';
const pond = (id=ui.pond) => Sim.ponds.find(p=>p.id===id);
const active = id => Sim.alerts.filter(a=>a.status!=='resolved' && (!id || a.pondId===id));
const busy = (id,k) => Sim.logs.find(l=>l.pondId===id && l.device===k && l.status==='pending');
const severity = a => a.status==='resolved'?'ok':a.key==='do'?'danger':'warn';
const level = p => active(p.id).some(a=>a.key==='do')||Orders.faulted(p.id)?'danger':active(p.id).length?'warn':'ok';
const label = {ok:'正常',warn:'预警',danger:'告警'};
const val = (k,n) => n.toFixed(metrics[k][4]);
const unit = k => metrics[k][1];
const reading = (k,n) => val(k,n)+(unit(k)?' '+unit(k):'');
const time = (t=Date.now(),seconds=true) => new Date(t).toTimeString().slice(0,seconds?8:5);
const md = t => `${String(new Date(t).getMonth()+1).padStart(2,'0')}-${String(new Date(t).getDate()).padStart(2,'0')}`;
const stamp = t => `${md(t)} ${time(t)}`;
const tag = (text,cls='ok',dot=true) => `<span class="tag ${cls}">${dot?'<b class="dot"></b>':''}${text}</span>`;
const statusTag = p => tag(label[level(p)],level(p));
const fish = p => `<div role="img" aria-label="${p.species}" class="species sp${species.indexOf(p.species)}"></div>`;
const smallBtn = (action,svg,title,extra='') => `<button type="button" data-act="${action}" title="${title}" aria-label="${title}" ${extra} class="smallbtn">${icon(svg,18)}</button>`;
const sel = (key,opts,value,aria,cls='') => `<label class="select ${cls}"><select aria-label="${aria}" data-field="${key}">${Object.entries(opts).map(([id,s])=>`<option value="${id}" ${id==value?'selected':''}>${s}</option>`).join('')}</select>${icon('ChevronDown',14)}</label>`;
const segments = (key,opts,v) => `<div class="seg">${Object.entries(opts).map(([id,s])=>`<button data-set="${key}" data-value="${id}" aria-pressed="${v===id}">${s}</button>`).join('')}</div>`;
const pondOpts = (all=false) => Object.fromEntries([...(all?[['all','全部塘口']]:[]),...Sim.ponds.map(p=>[p.id,p.id+' 号塘'])]);
const link = (href,text,extra='') => `<a class="link" href="#${href}" ${extra}>${text}${icon('ChevronRight',15)}</a>`;
const empty = message => `<div class="empty">${icon('CircleCheck',27)}${message}</div>`;
const toggle = (on,pending) => `<span class="switch ${on?'on':''} ${pending?'busy':''}"><i>${pending?icon('LoaderCircle',13):''}</i></span>`;
const weather = `<svg width="35" height="30" viewBox="0 0 42 34" aria-hidden="true"><defs><linearGradient id="cloud" x1="0" x2=".35" y2="1"><stop stop-color="#aedaff"/><stop offset="1" stop-color="#6caefb"/></linearGradient></defs><g stroke="#ffac26" stroke-width="2.1" stroke-linecap="round"><path d="M15 2v2m0 22v2M2 15h2m22 0h2M6 6l1.6 1.6m15 15l1.6 1.6M6 24l1.6-1.6m15-15L24 6"/></g><circle cx="15" cy="15" r="8.1" fill="#ffbf32"/><path d="M13 31A6.5 6.5 0 1 1 15 18a10 10 0 0 1 19 1 6 6 0 0 1 0 12Z" stroke="#f4f7fc" stroke-width="1.5" fill="url(#cloud)"/></svg>`;
function renderShell(){
  if(farmerMode)return Farmer.shell();
  const page=currentPage();
  $('#nav').innerHTML=Object.entries(pages).map(([id,[ico,title]])=>`<a href="#${id}" ${id===page?'aria-current="page"':''}>${icon(ico,18)}${title}</a>`).join('');
  $('#tools').innerHTML=`<button class="mode" data-act="demo">${icon('FlaskConical',15)}模拟模式${icon('ChevronDown',13)}</button>
    ${smallBtn('fullscreen',document.fullscreenElement?'Minimize':'Maximize',document.fullscreenElement?'退出全屏':'全屏显示')}
    <a class="bell" aria-label="查看告警" href="#alarms">${icon('Bell',20)}<i id="notify"></i></a><span class="split"></span>
    <button class="profile" data-act="profile"><b>管</b><span>管理员</span>${icon('ChevronDown',14)}</button>`;
  $('#mast').innerHTML=`<div class="mast-left">${page==='home'?`<button class="base" data-act="base"><h1>阳江滨海养殖基地</h1>${icon('ChevronDown',18)}</button>
    <span class="split"></span><span class="weather">${weather}<strong>28°C</strong> 多云 <span>东南风 2 级</span></span>`:`<h1>${pages[page][1]}</h1><span class="split"></span><button class="minor" data-act="base">${icon('MapPin',16)}阳江滨海养殖基地</button>`}</div>
    <div class="mast-right"><span class="updated"><b class="dot ok"></b>数据更新于 <time id="clock">${time()}</time></span>${smallBtn('refresh','RefreshCw','刷新监测数据')}<span class="split"></span>${!guided&&document.body.dataset.farmer?`<button class="btn phone-link" data-act="phone" aria-label="手机联动">${icon('Smartphone',16)}<span>手机联动</span></button>`:''}${page==='tasks'?`<button class="btn primary" data-act="addPlan">${icon('Plus',16)}新建计划</button>`:`<button class="btn" data-act="export">${icon('Download',16)}${page==='production'?'导出本批':'导出报表'}</button>`}</div>`;
  updateShell();
}
function updateShell(){
  if(farmerMode)return Farmer.update();
  const phone=$('.phone-link');
  if(phone){
    phone.classList.toggle('paired',FarmLink.peer());
    phone.querySelector('span').textContent=FarmLink.peer()?'手机已连接':'手机联动';
  }
  $('#clock').textContent=time();
  $('#notify').hidden=!active().length&&!Orders.open().length;
}
function stats(){
  let n=Sim.ponds.length, running=Sim.ponds.reduce((s,p)=>s+Object.values(p.devices).filter(Boolean).length,0);
  return `<div class="stats">${[
    ['Layers','养殖面积',Sim.ponds.reduce((s,p)=>s+p.area,0).toFixed(1).replace(/\.0$/,''),'亩','blue'],
    ['Waves','养殖塘口',n,'个','teal'],
    ['Cpu','在线设备',n*3,'/ '+n*3,'purple'],
    ['Activity','运行设备',running,'台','orange']
  ].map(([ico,title,num,unit,c])=>`<div><span class="bubble ${c}">${icon(ico,22)}</span><div><small>${title}</small><div><strong>${num}</strong> ${unit}</div></div></div>`).join('')}</div>`;
}
function marker(p,i){
  return `<button class="marker ${level(p)} ${p.id===ui.pond?'selected':''}" data-act="pond" data-id="${p.id}" aria-pressed="${p.id===ui.pond}" style="left:${[17.7,49.5,81,16.8,49.3,82.3][i]}%;top:${i<3?33:72}%">
   <span class="pin"><b class="dot"></b><strong>${p.id}</strong>${p.species}</span><b class="beacon"></b></button>`;
}
function mapView(){
  const i=Sim.ponds.indexOf(pond());
  return `<div class="aerial" id="aerial">
    <div class="land" style="--z:${ui.zoom};transform:translate(${ui.pan[0]}px, ${ui.pan[1]}px) scale(${ui.zoom})">
      <svg viewBox="0 0 910 433" preserveAspectRatio="none" aria-hidden="true"><path d="${paths[i]}" fill="#0b81ff26" stroke="#1e94ff" stroke-width="5"/><path d="${paths[i]}" stroke="white" stroke-width="1.8" fill="none"/>
      ${paths.map((d,index)=>`<path class="water" fill="transparent" data-act="pond" data-id="${Sim.ponds[index].id}" d="${d}"/>`).join('')}</svg>
      ${Sim.ponds.map(marker).join('')}
    </div>
    <div class="north">N<svg width="19" height="23" viewBox="0 0 18 22"><path fill="white" d="M9 0 18 22 9 17 0 22Z"/><path d="M9 0 18 22 9 17Z" fill="#acc1d5"/></svg></div>
    <div class="zoom">${smallBtn('center','LocateFixed','恢复全景')}<div>${smallBtn('in','Plus','放大',ui.zoom>=2?'disabled':'')}${smallBtn('out','Minus','缩小',ui.zoom<=1?'disabled':'')}</div></div>
    ${ui.expanded?`<div class="float-value">${pond().id} 号塘 <span>溶解氧 ${reading('do',pond().metrics.do)}</span><span>水温 ${reading('temp',pond().metrics.temp)}</span> <button data-act="expand">查看详情 ${icon('ChevronRight',14)}</button></div>`:''}
  </div>`;
}
function farm(){
  return `<section class="card farm ${ui.expanded?'expanded':''}"><div class="cardtop"><h2>塘口分布</h2>
   <div class="legend">${Object.entries(label).map(([k,name])=>`<span class="${k}"><b class="dot"></b>${name} ${Sim.ponds.filter(p=>level(p)===k).length}</span>`).join('')}</div>
   <div class="map-tools">${segments('map',{image:icon('Map',16)+'地图',list:icon('List',17)+'列表'},ui.map)}
   ${smallBtn('expand',ui.expanded?'Minimize':'Maximize',ui.expanded?'收起塘口分布':'放大塘口分布')}</div></div>
    ${ui.map==='image'?mapView():pondList(Sim.ponds,true)}
    ${stats()}</section>`;
}

function pondPick(p){
  return `<button class="pond-pick" data-act="pick">${p.id} 号塘 ${icon('ChevronDown',17)}</button>`;
}
function metricGrid(p){
  return `<div class="metrics">${Object.entries(metrics).map(([k,[name,u,ic,c]])=>{
    const issue=active(p.id).find(a=>a.key===k);
    return `<button class="metric ${issue?severity(issue):''}" style="--m:${c}" data-act="metric" data-id="${p.id}" data-key="${k}">
      <span>${icon(ic,17)}${name}${issue?icon('TriangleAlert',15,'problem'):''}</span>
      <div><strong>${val(k,p.metrics[k])}</strong>${u}</div>
      ${Trends.spark(p,k,c)}
    </button>`;
  }).join('')}</div>`;
}
function deviceBtn(p,k,full=false){
  const [name,ico,kw]=devices[k], on=p.devices[k], pending=busy(p.id,k), fault=Sim.isFault(p.id,k);
  return `<button class="device ${fault?'broken':''} ${on?'enabled':''} ${full?'wide':''}" role="switch" aria-checked="${on}" aria-label="${p.id} ${name}" data-act="device" data-id="${p.id}" data-key="${k}" ${pending?'disabled':''}>
    ${icon(ico,23,on&&k==='aerator'?'spin':'')}<span>${name}${fault?icon('CircleAlert',14):''}</span>${toggle(on,pending)}
    ${full?`<small>${pending?'下发中':fault?'异常':on?'运行中':'已关闭'} · ${kw} kW</small>`:''}
  </button>`;
}
function deviceBtns(p,full=false){
  return `<div class="devs">${Object.keys(devices).map(k=>deviceBtn(p,k,full)).join('')}</div>`;
}
function pondPane(){
  const p=pond();
  return `<section class="card detail"><div class="detail-hero">
    <div><div class="row-flex">${pondPick(p)}${statusTag(p)}</div>
    <div class="meta">${p.species}<i></i>${p.area.toFixed(1)} 亩<i></i>养殖 ${p.days} 天</div></div>${fish(p)}</div>
    <div class="detail-body">
      <div class="subhead"><h2>实时水质</h2>${link('monitor','监测详情')}</div>
      ${metricGrid(p)}
      <div class="subhead"><h2>快捷控制</h2>${link('devices','设备管理')}</div>
      ${deviceBtns(p)}
    </div></section>`;
}
function trendPanel(){
  return `<section class="card trend"><div class="cardtop"><h2>水质趋势</h2>${pondPick(pond())}<div class="chart-opts">
    ${segments('metric',Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,v[0]])),ui.metric)}
    ${sel('hours',ranges,ui.hours,'趋势时间范围')}</div></div>
    ${Trends.chart(pond(),ui.metric,+ui.hours)}</section>`;
}
const rule = key=> key==='do'?['aerator','下限 5.00 mg/L']:['pump','上限 30.0 °C'];
function alertDescription(a){
  const p=pond(a.pondId), k=rule(a.key)[0];
  return a.status==='resolved'?'已恢复':busy(p.id,k)?'下发中':Sim.isFault(p.id,k)?'设备异常':p.devices[k]?'恢复中':a.status==='ack'?'已确认':'待处理';
}
function eventPanel(){
  const alarms=ui.updates==='alarms', count=active().length;
  const rows=alarms?[...active(),...Sim.alerts.filter(a=>a.status==='resolved')]:Sim.logs;
  return `<section class="card events"><div class="cardtop"><div class="tabs"><button class="${alarms?'active':''}" data-set="updates" data-value="alarms">实时告警 ${count?`<i class="badge">${count}</i>`:''}</button>
    <button class="${!alarms?'active':''}" data-set="updates" data-value="logs">执行动态</button></div>
    ${link(alarms?'alarms':'tasks','查看全部',alarms?'data-all="alarms"':'data-all="tasks"')}</div>
    <div class="event-list">${rows.slice(0,3).map(a=>{
      const cls=alarms?severity(a):a.status==='pending'?'warn':a.status==='failed'?'danger':'blue', resolved=a.status==='resolved';
      const title=alarms?a.title:devices[a.device][0]+(a.on?'开启':'关闭');
      const detail=alarms?(resolved?`已恢复 · ${stamp(a.resolvedAt)}`:`${reading(a.key,pond(a.pondId).metrics[a.key])}　${rule(a.key)[1]}`):a.source+' · '+a.detail;
      return `<button class="event" data-act="${alarms?'alarm':'receipt'}" data-id="${a.id}">
        <span class="bubble ${cls}">${icon(alarms?(resolved?'CircleCheck':a.key==='do'?'TriangleAlert':'Thermometer'):devices[a.device][1],20)}</span>
        <span class="event-title"><strong>${a.pondId} 号塘 <i>·</i> ${title}</strong><small>${detail}</small></span>
        <span class="event-aside">${time(a.at)}<span class="${cls}">${alarms?alertDescription(a):a.status==='pending'?'执行中':a.status==='failed'?'执行失败':'已执行'}</span></span>
      </button>`;
    }).join('')||empty('暂无记录')}</div></section>`;
}
function home(){
  return `<div class="dashboard">${farm()}${pondPane()}${trendPanel()}${eventPanel()}</div>`;
}
function pondList(rows,compact=false){
  if(!rows.length) return empty('没有符合条件的塘口');
  return `<div class="table-wrap ${compact?'compact':''}"><table class="water-table">
    <thead><tr><th>塘口</th><th>养殖品种</th>${Object.values(metrics).map(([name,u])=>`<th>${name} ${u?`<small>${u}</small>`:''}</th>`).join('')}<th>状态</th>${compact?'':'<th>操作</th>'}</tr></thead>
    <tbody>${rows.map(p=>`<tr class="clickable ${p.id===ui.pond?'chosen':''}" data-act="${compact?'pond':'selectRow'}" data-id="${p.id}">
      <td><button class="text-btn">${p.id} 号塘</button></td><td>${p.species}</td>${Object.keys(metrics).map(k=>`<td data-name="${metrics[k][0]}" data-unit="${unit(k)}" class="${active(p.id).some(a=>a.key===k)?'bad':''}">${val(k,p.metrics[k])}</td>`).join('')}<td>${statusTag(p)}</td>
      ${compact?'':`<td><a href="#devices" data-focus="${p.id}" class="link">设备控制 ${icon('ChevronRight',14)}</a></td>`}</tr>`).join('')}</tbody>
  </table></div>`;
}
function monitor(){
  const rows=Sim.ponds.filter(p=>ui.monitorFilter==='all'||(ui.monitorFilter==='ok')===(level(p)==='ok'));
  return `<div class="stack"><div class="dashboard watch">${trendPanel()}<section class="card watch-detail"><div class="cardtop">${pondPick(pond())}${statusTag(pond())}${link('devices','设备控制')}</div>${metricGrid(pond())}</section></div>
    <section class="card"><div class="cardtop"><h2>塘口监测</h2>${segments('monitorFilter',{all:'全部',ok:'正常',issue:'异常'},ui.monitorFilter)}</div>
    ${pondList(rows)}</section></div>`;
}
function devicePage(){
  const list=[pond(),...Sim.ponds.filter(p=>p!==pond())].filter(p=>ui.deviceFilter==='all'||p.id===ui.deviceFilter);
  return `<div class="stack"><div class="card control-strip"><div>${icon('Zap',19)}<strong>智能联动</strong></div>
   <span>溶解氧低于 5.00 mg/L 时启动增氧机，水温高于 30.0 °C 时启动水泵。恢复后由人工关停。</span>
   ${sel('deviceFilter',pondOpts(true),ui.deviceFilter,'筛选塘口')}<button class="btn primary" data-act="addPlan">${icon('Plus',16)}定时计划</button></div>
   <div class="device-grid">${list.map(p=>`<section class="card control">
    <div class="cardtop"><button class="control-name" data-act="locate" data-id="${p.id}">${p.id} 号塘 <span>${p.species}</span></button>${statusTag(p)}
    <button class="auto" role="switch" aria-checked="${p.auto}" data-act="auto" data-id="${p.id}">智能联动 ${toggle(p.auto)}</button></div>
    <div class="device-body"><div class="conditions">${['do','temp'].map(k=>`<span>${icon(metrics[k][2],16)}${metrics[k][0]} <b class="${active(p.id).some(a=>a.key===k)?'bad':''}">${reading(k,p.metrics[k])}</b></span>`).join('')}
      <button class="link" data-act="logs" data-id="${p.id}">执行记录 ${icon('ChevronRight',14)}</button></div>
    ${deviceBtns(p,true)}</div></section>`).join('')}</div></div>`;
}
function logsTable(rows){
  return rows.length?`<div class="table-wrap"><table class="records log-table"><thead><tr><th>下发时间</th><th>塘口</th><th>执行设备</th><th>控制指令</th><th>指令来源</th><th>执行状态</th><th>操作</th></tr></thead>
    <tbody>${rows.map(l=>`<tr><td>${stamp(l.at)}</td><td>${l.pondId} 号塘</td><td>${devices[l.device][0]}</td><td>${l.on?'开启':'关闭'}</td><td>${l.origin?l.origin+' · ':''}${l.source}</td><td>${logTag(l)}</td><td><button class="link" data-act="receipt" data-id="${l.id}">查看回执</button></td></tr>`).join('')}</tbody></table></div>`:empty('暂无匹配的执行记录');
}
const logTag = l => l.status==='done'?tag('已执行'):l.status==='pending'?tag('等待回执','warn'):tag('失败','danger');
const planStates={waiting:['待执行','blue'],running:['执行中','warn'],done:['已完成','ok'],cancelled:['已取消','grey'],failed:['已中止','danger']};
function planTable(rows){
  return rows.length?`<div class="table-wrap"><table class="records plan-table"><thead><tr><th>塘口</th><th>执行设备</th><th>开始时间</th><th>结束时间</th><th>执行状态</th><th>说明</th><th>操作</th></tr></thead>
    <tbody>${rows.map(l=>`<tr><td>${l.pondId} 号塘</td><td>${devices[l.device][0]}</td><td>${stamp(l.at)}</td><td>${stamp(l.until)}</td><td>${tag(...planStates[l.status])}</td><td>${l.detail}</td><td>${l.status==='waiting'?`<button class="link" data-act="cancel" data-id="${l.id}">取消计划</button>`:'—'}</td></tr>`).join('')}</tbody></table></div>`:empty('暂无定时计划');
}
function tasksPage(){
  const logs=ui.tab==='logs', rows=(logs?Sim.logs:Plans.list).filter(l=>(ui.taskPond==='all'||ui.taskPond===l.pondId)&&(!logs||ui.source==='all'||ui.source===l.source));
  return `<section class="card"><div class="cardtop listtop">${segments('tab',{logs:'执行记录',plans:'定时计划',orders:'现场工单'+(Orders.open().length?' '+Orders.open().length:'')},ui.tab)}
    <div class="filters">${sel('taskPond',pondOpts(true),ui.taskPond,'筛选执行塘口')}${logs?sel('source',{all:'全部来源',手动:'手动',联动:'联动',定时:'定时'},ui.source,'筛选来源'):''}</div></div>
    ${ui.tab==='orders'?Orders.page():logs?logsTable(rows):planTable(rows)}
    <div class="tablefooter" ${ui.tab==='orders'?'hidden':''}>共 ${rows.length} 条${logs?'执行记录':'计划 · 仅在此页面运行期间模拟执行'}</div></section>`;
}
function alarmPage(){
  const rows=Sim.alerts.filter(a=>(ui.alarmPond==='all'||ui.alarmPond===a.pondId)&&(ui.severity==='all'||(ui.severity==='active')===(a.status!=='resolved')));
  return `<section class="card"><div class="cardtop listtop">${segments('severity',{all:'全部告警',active:'未恢复 '+active(ui.alarmPond==='all'?null:ui.alarmPond).length,resolved:'已恢复'},ui.severity)}
    <div class="filters">${sel('alarmPond',pondOpts(true),ui.alarmPond,'筛选告警塘口')}</div></div>
    ${rows.length?`<div class="table-wrap"><table class="records alarm-table"><thead><tr><th>发生时间</th><th>塘口</th><th>告警类型</th><th>触发值</th><th>模拟阈值</th><th>处理状态</th><th>操作</th></tr></thead>
    <tbody>${rows.map(a=>`<tr><td>${stamp(a.at)}</td><td>${a.pondId} 号塘</td><td>${a.title}</td><td>${reading(a.key,a.value)}</td><td>${rule(a.key)[1]}</td><td>${tag(alertDescription(a),severity(a))}</td><td><button class="link" data-act="alarm" data-id="${a.id}">${a.status==='resolved'?'查看详情':'去处理'}</button></td></tr>`).join('')}</tbody></table></div>`:empty('暂无匹配的告警')}
    <div class="tablefooter">共 ${rows.length} 条告警</div></section>`;
}

const dialog=$('#dialog');
let liveDialog=null, toastTimer;
function toast(message){
  clearTimeout(toastTimer);
  const el=$('#toast');
  el.textContent=message;el.classList.add('visible');
  toastTimer=setTimeout(()=>el.classList.remove('visible'),2800);
}
function show(title,html){
  liveDialog=typeof html==='function'?html:null;
  dialog.innerHTML=`<div class="cardtop"><h2>${title}</h2>${smallBtn('close','X','关闭')}</div><div id="dialogBody">${liveDialog?liveDialog():html}</div>`;
  if(!dialog.open) dialog.showModal();
}
function closeModal(){liveDialog=null;dialog.close()}
const dl = pairs=>`<dl>${pairs.map(([term,desc])=>`<div><dt>${term}</dt><dd>${desc}</dd></div>`).join('')}</dl>`;
const notice = message => `<p class="note">${icon('Info',16)}${message}</p>`;
const actions = content => `<div class="actions">${content}</div>`;
function alarmModal(id){
  const a=Sim.alerts.find(a=>a.id===id), p=pond(a.pondId);
  const [key,threshold]=rule(a.key),name=devices[key][0];
  show('告警详情',()=>{
    const resolved=a.status==='resolved',pending=busy(p.id,key),on=p.devices[key];
    return `<div class="modal-heading">${p.id} 号塘 · ${a.title}${tag(alertDescription(a),severity(a))}</div>
    ${dl([['养殖品种',p.species],['发生时间',stamp(a.at)],['触发值',reading(a.key,a.value)],['模拟阈值',threshold],...(resolved?[['恢复时间',stamp(a.resolvedAt)]]:[['当前读数',reading(a.key,p.metrics[a.key])],[name,pending?'等待回执':Sim.isFault(p.id,key)?'启动失败':on?'运行中':'已关闭']])])}
    ${Orders.ticket(a)}
    ${resolved?'':notice(Sim.isFault(p.id,key)?'设备无运行反馈。请打开现场工单，完成检修和复测。':on?'设备运行后，模拟读数将逐步恢复。达标后告警自动解除。':'确认告警会标记为已知。启动'+name+'后，可观察模拟水质恢复过程。')}
    ${actions(`<button class="btn" data-act="locate" data-key="${a.key}" data-id="${p.id}">定位塘口</button>
    ${a.status==='open'?`<button class="btn" data-act="ack" data-id="${id}">确认告警</button>`:''}
    ${!resolved&&!on?`<button class="btn primary" data-act="remedy" data-id="${id}" ${pending?'disabled':''}>${pending?'下发中':'启动'+name}</button>`:`<button class="btn primary" data-act="logs" data-id="${p.id}">查看执行</button>`}`)}`;
  });
}
function receiptModal(id){
  const l=Sim.logs.find(l=>l.id===id);
  show('执行回执',()=>`<div class="modal-heading">${l.pondId} 号塘 · ${devices[l.device][0]}${logTag(l)}</div>
    ${dl([['指令编号','CMD-'+l.id.slice(1).padStart(5,'0')],['指令来源',(l.origin?l.origin+' · ':'')+l.source],['操作',l.on?'开启':'关闭'],['下发时间',stamp(l.at)],['反馈时间',l.finishedAt?stamp(l.finishedAt):'等待反馈'],['设备反馈',l.detail]])}
    ${l.status==='failed'&&Orders.open(l.pondId,l.device)[0]?`<button class="link ticket" data-ops="view" data-id="${Orders.open(l.pondId,l.device)[0].id}">查看待处理工单</button>`:''}
    ${actions(`<button class="btn" data-act="close">关闭</button><button class="btn primary" data-act="locate" data-id="${l.pondId}">定位塘口</button>`)}`);
}
function pickModal(){
  show('选择塘口',`<div class="pick-grid">${Sim.ponds.map(p=>`<button data-act="pond" data-id="${p.id}" class="${ui.pond===p.id?'picked':''}">${fish(p)}<strong>${p.id} 号塘 ${statusTag(p)}</strong><small>${p.species} · ${p.area} 亩</small></button>`).join('')}</div>`);
}
function addPlan(){
  const preferred=currentPage()==='devices'?ui.deviceFilter:currentPage()==='tasks'?ui.taskPond:'all';
  const select=(name,opts,v)=>`<select name="${name}">${Object.entries(opts).map(([id,n])=>`<option value="${id}" ${v==id?'selected':''}>${n}</option>`).join('')}</select>`;
  show('新建定时计划',`<form id="schedule">
   <label>执行塘口${select('pondId',pondOpts(),preferred==='all'?ui.pond:preferred)}</label>
   <label>执行设备${select('device',Object.fromEntries(Object.entries(devices).map(([k,[name]])=>[k,name])),'feeder')}</label>
   <label>开始时间${select('delay',{5:'5 秒后（快速演示）',60:'1 分钟后',300:'5 分钟后',1800:'30 分钟后',custom:'指定日期和时间'},5)}</label>
   <label hidden id="when">指定时间<input type="datetime-local" name="custom"></label>
   <label>持续时长${select('duration',{10:'10 秒（快速演示）',60:'1 分钟',300:'5 分钟',900:'15 分钟',1800:'30 分钟'},10)}</label>
   ${notice('请保持页面打开。计划开始时若设备已运行，将跳过本次计划。执行中人工接管会中止定时关机。')}
   <div class="form-error" role="alert"></div>
   ${actions('<button type="button" class="btn" data-act="close">取消</button><button type="submit" class="btn primary">创建计划</button>')}</form>`);
}
function demoModal(){
  show('模拟模式',`<div class="modal-heading">异常演练</div><form id="scenario"><label>模拟塘口<select name="pondId">${Sim.ponds.map(p=>`<option value="${p.id}" ${p===pond()?'selected':''}>${p.id} 号塘 · ${p.species}</option>`).join('')}</select></label>
    ${notice('触发异常会模拟对应设备停机。若已开启智能联动，系统会自动下发启动指令。全程不连接真实设备。')}
    <div class="pair"><button type="submit" class="btn" value="do">${icon('Bubbles',17)}模拟低氧</button><button type="submit" class="btn" value="temp">${icon('Thermometer',17)}模拟高温</button></div>
    <button type="submit" class="btn fault-sim" value="fault">${icon('TriangleAlert',16)}低氧且增氧机启动失败 · 工单演练</button>
    <div class="form-error" role="alert"></div></form>
    <div class="reset-line">恢复初始塘口、告警和计划<button class="link" data-act="ask-reset">${icon('RotateCcw',15)}重置演示</button></div>`);
}
function exportData(){
  if(currentPage()==='production')return Production.exportData();
  const page=currentPage();
  let rows=[['塘口','品种','面积(亩)','养殖天数','溶解氧(mg/L)','水温(°C)','pH','氨氮(mg/L)','增氧机','投饵机','水泵','智能联动','塘口状态','采样时间'],
    ...Sim.ponds.map(p=>[p.id,p.species,p.area,p.days,...Object.keys(metrics).map(k=>val(k,p.metrics[k])),...Object.keys(devices).map(k=>p.devices[k]?'运行':'关闭'),p.auto?'开启':'关闭',label[level(p)],new Date().toLocaleString('zh-CN')])];
  if(page==='alarms')rows=[['塘口','发生时间','异常类型','触发值','状态','恢复时间'],...Sim.alerts.map(a=>[a.pondId,stamp(a.at),a.title,reading(a.key,a.value),alertDescription(a),a.resolvedAt?stamp(a.resolvedAt):''])];
  const link=document.createElement('a'), file=new Blob(['\ufeff'+rows.map(r=>r.map(cell=>'"'+String(cell).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
  link.href=URL.createObjectURL(file);link.download='阳江滨海养殖基地-'+pages[page][1]+'-模拟数据-'+md(Date.now())+'.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  toast('已导出全基地模拟数据');
}
// 保留聚焦的原生控件、表格滚动位置和图表的交互状态。
function syncDom(parent,html){
  const template=document.createElement('template');
  template.innerHTML=html;
  function patch(node,next){
    if(node.nodeType!==next.nodeType||node.nodeName!==next.nodeName){
      node.replaceWith(next.cloneNode(true));return;
    }
    if(node.nodeType===Node.TEXT_NODE){ if(node.data!==next.data)node.data=next.data;return; }
    if(node.classList.contains('cursor')&&next.classList.contains('cursor'))return;
    for(const a of Array.from(node.attributes)) if(!next.hasAttribute(a.name))node.removeAttribute(a.name);
    for(const a of Array.from(next.attributes))if(node.getAttribute(a.name)!==a.value)node.setAttribute(a.name,a.value);
    children(node,next);
    if(node.tagName==='SELECT'){
      const selected=next.querySelector('[selected]');
      if(selected&&selected.value!==node.value)node.value=selected.value;
    }
  }
  function children(el,fresh){
    const a=el.childNodes, b=fresh.childNodes;
    while(a.length>b.length)el.lastChild.remove();
    for(let i=0;i<b.length;i++) if(i<a.length)patch(a[i],b[i]);else el.appendChild(b[i].cloneNode(true));
  }
  children(parent,template.content);
}
function render(){
  const page=currentPage();
  document.body.classList.toggle('map-open',ui.expanded);
  const banner=page==='tasks'&&ui.tab==='orders'||page==='production'?'':Orders.banner();
  const html=farmerMode?Farmer.page(page):banner+({home,monitor,devices:devicePage,tasks:tasksPage,alarms:alarmPage,production:Production.page})[page]();
  syncDom($('#view'),html);
  const cursor=$('.cursor:not([hidden])');
  if(cursor)Trends.hover($('.graph'),+cursor.dataset.index);
  if(dialog.open&&liveDialog)syncDom($('#dialogBody'),liveDialog());
  updateShell();
}
function navigate(page){
  closeModal();ui.expanded=false;
  if(currentPage()!==page)location.hash=page;
  else {render();window.scrollTo(0,0)}
}
function locate(id){
  ui.pond=id; ui.map='image';resetZoom();navigate(farmerMode?'monitor':'home');
}
function resetZoom(){ui.pan=[0,0];ui.zoom=1}
function zoomChange(amount){
  const z=ui.zoom;
  ui.zoom=Math.min(2,Math.max(1,z+amount));
  if(z===1||ui.zoom===1)ui.pan=[0,0];
  else ui.pan=ui.pan.map(n=>n*(ui.zoom-1)/(z-1));
  render();
}
async function control(id,k,on,alertId=''){
  const issue=active(id).find(a=>rule(a.key)[0]===k);
  if(on&&issue){ui.metric=issue.key;ui.hours=0;ui.pond=id}
  if(farmerMode){
    const result=await FarmLink.command('control',{id,device:k,on,alertId});
    toast(result.detail);return;
  }
  const result=Sim.control(id,k,on);
  toast(result.status==='failed'?result.detail:`${id} ${devices[k][0]} · 指令已下发，等待回执`);
}
function selectPond(id){
  ui.pond=id;closeModal();render();
  if(!farmerMode&&window.innerWidth<=840&&currentPage()==='home'&&!ui.expanded) $('.detail').scrollIntoView({behavior:'smooth',block:'nearest'});
}

document.addEventListener('click',event=>{
  const el=event.target.closest('[data-act],[data-set],a');
  if(!el)return;
  const {act,set,value,id,key,focus,all}=el.dataset;
  if(set){ui[set]=value;if(set==='map')resetZoom();render();return}
  if(el.tagName==='A'){
    if(focus)ui.pond=focus;
    if(all==='tasks'||el.hash==='#tasks')Object.assign(ui,{tab:'logs',source:'all',taskPond:'all'});
    if(el.hash==='#alarms')Object.assign(ui,{severity:'all',alarmPond:'all'});
    if(el.hash==='#devices')ui.deviceFilter='all';
    if(el.hash==='#monitor')ui.monitorFilter='all';
    if(el.hash===location.hash) render();
    return;
  }
  const p=pond(id);
  switch(act){
    case 'phone':show('手机联动',()=>`<div class="phone-banner">澜渔智控 · 养殖户端</div>
      <h3>同一浏览器体验</h3><p>新标签页与管理端共用本机存档，水质、设备回执、工单及台账自动同步。</p>
      <a class="btn" href="${document.body.dataset.farmer}" target="_blank" rel="noopener">${icon('Smartphone',16)}打开养殖户端</a>
      <h3>另一台手机</h3><p>两台设备接入同一局域网，交换配对码。配对期间请保持双方页面打开。手机将切换为管理端数据，断开后回到本机存档。</p>
      <button class="btn primary" data-act="pair">${icon('ScanLine',17)}${FarmLink.peer()?'已连接 · 管理配对':'跨设备配对'}</button>`);break;
    case 'pair':FarmLink.open();break;
    case 'close': closeModal();break;
    case 'refresh': render();toast('已读取最新水质与设备状态');break;
    case 'export': exportData();break;
    case 'fullscreen': (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('浏览器当前无法全屏'));break;
    case 'demo':demoModal();break;
    case 'ask-reset':show('重置演示',`<p>将清除本次模拟操作和定时计划，恢复 6 个塘口的初始读数与告警。</p>${actions('<button class="btn" data-act="close">取消</button><button class="btn primary" data-act="reset">确认重置</button>')}`);break;
    case 'reset':closeModal();Plans.reset();Orders.reset();Sim.reset();Production.reset();Trends.reset();Object.assign(ui,{hours:24,metric:'do',updates:'alarms',deviceFilter:'all',monitorFilter:'all',severity:'all',alarmPond:'all',tab:'logs',taskPond:'all',source:'all'});locate('A01');toast('演示已重置');break;
    case 'base':show('基地档案',`<div class="basepic"></div><div class="modal-heading">阳江滨海养殖基地${tag('模拟基地','blue')}</div>${dl([['所在地区','广东省 · 阳江市'],['养殖面积','48 亩'],['养殖规模','3 口鱼塘 · 3 口虾塘'],['设备接入','18 台控制设备 · 6 套水质终端'],['采集频率','每 2 秒一次']])}${notice('地图为生成的示意场景。气象数据、水质阈值和设备回执均为模拟，仅供功能演示。')}`);break;
    case 'profile':show('管理员',`${dl([['当前角色','基地管理员'],['管理基地','阳江滨海养殖基地'],['运行环境','本地模拟模式']])}${notice(''+(guided?'当前为独立演练，刷新即可重来，不会改动常规存档。':'演示数据保存在当前浏览器。可在模拟模式中触发异常或重置演示。')+'')}${actions('<button class="btn primary" data-act="demo">模拟设置</button>')}`);break;
    case 'pond':selectPond(id);break;
    case 'selectRow':ui.pond=id;render();window.scrollTo({top:0,behavior:'smooth'});break;
    case 'pick':pickModal();break;
    case 'locate':if(key)ui.metric=key;locate(id);break;
    case 'expand':ui.expanded=!ui.expanded;resetZoom();render();
      if(!ui.expanded&&window.innerWidth<=840)$('.detail').scrollIntoView({behavior:'smooth',block:'nearest'});
      break;
    case 'center':resetZoom();render();break;
    case 'in':zoomChange(.5);break;
    case 'out':zoomChange(-.5);break;
    case 'metric':ui.metric=key;ui.pond=id;render();$('.trend').scrollIntoView({behavior:'smooth',block:'nearest'});break;
    case 'device':if(farmerMode&&p.devices[key])Farmer.confirmOff(id,key);else control(id,key,!p.devices[key]);break;
    case 'off':closeModal();control(id,key,false);break;
    case 'auto':if(!p.auto&&active(id).length){ui.pond=id;ui.metric=active(id)[0].key;ui.hours=0}if(farmerMode){FarmLink.command('auto',{id,on:!p.auto}).then(r=>toast(r.detail));break}Sim.setAuto(id,!p.auto);toast(id+' 智能联动已'+(p.auto?'开启':'关闭'));break;
    case 'logs':Object.assign(ui,{taskPond:id,source:'all',tab:'logs'});navigate('tasks');break;
    case 'receipt':receiptModal(id);break;
    case 'alarm':alarmModal(id);break;
    case 'ack':if(farmerMode){FarmLink.command('ack',{id}).then(r=>toast(r.detail));break}Sim.ack(id);toast('告警已确认');break;
    case 'remedy':{
      const a=Sim.alerts.find(a=>a.id===id);if(!a||a.status==='resolved')break;if(!farmerMode)Sim.ack(id);ui.pond=a.pondId;ui.metric=a.key;
      control(a.pondId,rule(a.key)[0],true,id);break;
    }
    case 'addPlan':addPlan();break;
    case 'cancel':if(farmerMode){FarmLink.command('cancel',{id}).then(r=>toast(r.detail));break}toast(Plans.cancel(id)?'计划已取消':'计划已开始');render();break;
  }
});
document.addEventListener('change',e=>{
  const key=e.target.dataset.field;
  if(key){ui[key]=e.target.value;render()}
  if(e.target.name==='delay')$('#when').hidden=e.target.value!=='custom';
});
dialog.addEventListener('submit',async e=>{
  if(!['scenario','schedule'].includes(e.target.id))return;
  e.preventDefault();
  const f=Object.fromEntries(new FormData(e.target));
  if(e.target.id==='schedule'){
    const at=f.delay==='custom'?new Date(f.custom).getTime():Date.now()+1000*f.delay;
    if(e.submitter)e.submitter.disabled=true;
    const result=farmerMode?await FarmLink.command('plan',{id:f.pondId,device:f.device,delay:+f.delay,at,duration:+f.duration}):Plans.add(f.pondId,f.device,at,at+1000*f.duration);
    if(e.submitter)e.submitter.disabled=false;
    if(!dialog.open||!e.target.isConnected)return;
    if(!result.ok){$('.form-error').textContent=result.detail;return}
    Object.assign(ui,{taskPond:'all',tab:'plans'});navigate('tasks');toast(result.detail);
  }else{
    const k=e.submitter.value;
    if(k==='fault'){
      if(!triggerFault(f.pondId)){$('.form-error').textContent='增氧机有未完成的指令或故障，请先处理。';return}
      ui.metric='do';ui.hours=0;ui.updates='logs';locate(f.pondId);return;
    }
    if(Sim.trigger(f.pondId,k)){
      ui.metric=k;ui.hours=0;ui.updates='alarms';locate(f.pondId);toast('已触发模拟异常');
    }else $('.form-error').textContent='该异常尚未恢复或设备正等待回执，请稍后再试。';
  }
});
dialog.addEventListener('click',e=>{if(e.target===dialog&&e.clientX!==0)closeModal()});
let drag=null;
document.addEventListener('pointerdown',e=>{
  const map=e.target.closest('.aerial');
  if(!map||ui.zoom<=1||e.target.closest('button'))return;
  drag={map,x:e.clientX-ui.pan[0],y:e.clientY-ui.pan[1]};map.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove',e=>{
  if(drag){
    const bound=(n,s)=>Math.sign(n)*Math.min(Math.abs(n),s*(ui.zoom-1)/2);
    ui.pan=[bound(e.clientX-drag.x,drag.map.clientWidth),bound(e.clientY-drag.y,drag.map.clientHeight)];
    $('.land').style.transform=`translate(${ui.pan[0]}px, ${ui.pan[1]}px) scale(${ui.zoom})`;
  }
  const graph=e.target.closest?.('.graph');
  if(graph)Trends.hover(graph,Math.round((e.clientX-graph.getBoundingClientRect().left)/graph.clientWidth*48));
});
document.addEventListener('pointerout',e=>{
  const graph=e.target.closest?.('.graph');
  if(graph&&!graph.contains(e.relatedTarget))Trends.hover(graph,null);
});
for(const name of ['pointercancel','pointerup'])document.addEventListener(name,()=>drag=null);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!dialog.open&&ui.expanded){ui.expanded=false;resetZoom();render()}
  if(e.target.matches('.graph')&&['ArrowRight','ArrowLeft','Escape'].includes(e.key)){
    e.preventDefault();
    Trends.hover(e.target,e.key==='Escape'?null:+($('.cursor').dataset.index||24)+(e.key==='ArrowLeft'?-1:1));
  }
});
window.addEventListener('resize',()=>{if(ui.zoom>1){resetZoom();render()}});
document.addEventListener('fullscreenchange',renderShell);
function route(){
  ui.expanded=false;closeModal();resetZoom();
  document.title=farmerMode?Farmer.title()+' · 澜渔智控养殖户端':pages[currentPage()][1]+' · 澜渔智控';
  $('#view').replaceChildren();renderShell();render();window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);
function triggerFault(id){
  if(busy(id,'aerator')||Sim.isFault(id,'aerator'))return false;
  Sim.fault(id,'aerator');
  if(!active(id).some(a=>a.key==='do'))Sim.trigger(id,'do');
  if(!busy(id,'aerator'))Sim.control(id,'aerator',true);
  return true;
}
if(guided){
  ui.pond='B02';ui.hours=0;
  if(exercise==='fault'){triggerFault('B02');ui.updates='logs'}
}
Production.init();Orders.init();Plans.tick();
Trends.sample();route();
let openBefore=active().map(a=>a.id),pendingBefore=Sim.logs.filter(l=>l.status==='pending');
Sim.subscribe(()=>{
  Orders.sync();
  const failed=pendingBefore.find(l=>l.status==='failed');
  if(failed)toast(failed.pondId+' · '+failed.detail+'，请查看工单');
  const done=pendingBefore.find(l=>l.status==='done');
  const restored=Sim.alerts.find(a=>openBefore.includes(a.id)&&a.status==='resolved');
  if(done)toast(done.pondId+' · '+done.detail+'，执行成功');
  if(restored)toast(restored.pondId+' 号塘 · '+metrics[restored.key][0]+'已恢复正常');
  openBefore=active().map(a=>a.id);
  pendingBefore=Sim.logs.filter(l=>l.status==='pending');
  Trends.sample();render();
});
window.FarmLink?.init();
setInterval(()=>Sim.sample(),2000);
setInterval(()=>{if(Plans.tick())render()},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){Plans.tick();render()}});
