/* 同一故障只生成一张工单。设备与水质各自验证，工单另需值班长复核。 */
const Orders = (()=>{
  const storageKey='aquafarm.work.v1';
  const stages=['待派单','待接单','现场处理','待复核','已关闭'];
  const colors=['danger','warn','blue','purple','ok'];
  let list=[],selected='',filter='open',snapshot=null;
  const remote=()=>window.FarmStore?.remote===true;
  const readOnly=()=>remote()||document.body.classList.contains('farmer');
  const teams=['机电一班','机电二班','塘口巡检组'];
  function save(){
    if(remote())return;
    try{
      const raw=JSON.stringify(list);
      (window.FarmStore||localStorage).setItem(storageKey,raw);
      snapshot=raw;
    }catch{}
  }
  function pull(){
    try{
      const raw=(window.FarmStore||localStorage).getItem(storageKey)??null;
      if(raw===snapshot)return false;
      const saved=raw===null?[]:JSON.parse(raw);
      if(!Array.isArray(saved))return false;
      list=saved.filter(o=>/^W\d+$/.test(o.id)&&pond(o.pondId)&&Object.hasOwn(devices,o.device)&&stages[o.step]&&Array.isArray(o.events));
      snapshot=raw;
      return true;
    }catch{return false}
  }
  function init(){sync()}
  const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const keyOf=d=>({aerator:'do',pump:'temp'})[d];
  const faultFor=o=>Sim.faults.find(f=>f.id===o.fault);
  const open=(id,device)=>list.filter(o=>o.step<4&&(!id||o.pondId===id)&&(!device||o.device===device));
  const faulted=id=>Sim.faults.some(f=>f.pondId===id&&!f.repairedAt);
  const stalled=o=>Sim.isFault(o.pondId,o.device);
  const labelFor=o=>devices[o.device][0]+(o.fault?'运行异常':'现场复查');
  const stateTag=o=>tag(stages[o.step],colors[o.step]);
  function note(o,text,at=Date.now()){o.events.push({text,at});save()}
  function create(pondId,device,fault,alert){
    const id='W'+String(1001+list.length), p=pond(pondId);
    const item={id,pondId,device,at:Date.now(),step:0,owner:'',fault:fault?.id||null,alert:alert?.id||null,
      snapshot:{...p.metrics},events:[]};
    list.unshift(item);
    note(item,fault?'设备异常，系统生成待派工单':'水质告警转现场复查');
    return item;
  }
  function sync(){
    pull();
    if(readOnly())return;
    Sim.pull();
    for(const f of Sim.faults){
      if(f.repairedAt||list.some(o=>o.fault===f.id))continue;
      const existing=open(f.pondId,f.device)[0];
      if(existing){
        existing.fault=f.id;
        if(existing.step===3)existing.step=2;
        note(existing,'设备异常，需重新试机');
      }else create(f.pondId,f.device,f,active(f.pondId).find(a=>a.key===keyOf(f.device)));
    }
  }
  function view(id){
    const item=list.find(o=>o.id===id);
    if(!item)return;
    filter=item.step===4?'closed':'open';selected=id;
    Object.assign(ui,{tab:'orders',pond:item.pondId,taskPond:'all'});
    navigate('tasks');
  }
  // 管理端处理远端申请时不能切换管理端当前页面。重复申请复用同一工单。
  function request(alertId){
    if(remote())return {ok:false,detail:'请通过管理端申请工单'};
    Sim.pull();
    pull();
    const a=Sim.alerts.find(a=>a.id===alertId);
    if(!a||a.status==='resolved')return {ok:false,detail:'告警已恢复或不存在'};
    const device=rule(a.key)[0], existing=open(a.pondId,device)[0];
    const item=existing||create(a.pondId,device,null,a);
    if(existing&&item.alert!==a.id){
      item.alert=a.id;
      if(item.step===3)item.step=2;
      note(item,'新增水质告警，需重新核对读数');
    }
    if(a.status==='open')Sim.ack(a.id);
    return {ok:true,detail:(existing?'已关联工单 ':'已生成工单 ')+item.id};
  }
  async function jump(id,button){
    const a=Sim.alerts.find(a=>a.id===id);
    if(!a)return toast('告警不存在');
    button.disabled=true;
    let result;
    try{
      result=readOnly()&&typeof FarmLink!=='undefined'
        ?await FarmLink.command('work',{id}):request(id);
    }catch{
      return toast('管理端连接失败，请重试');
    }finally{button.disabled=false}
    if(!result?.ok)return toast(result?.detail||'申请失败，请重试');
    Sim.pull();
    pull();
    const item=open(a.pondId,rule(a.key)[0])[0]||list.find(o=>o.alert===id);
    if(item)return view(item.id);
    // 远端确认可能早于新快照到达，先定位对应塘口的工单列表。
    filter='open';selected='';
    Object.assign(ui,{tab:'orders',pond:a.pondId,taskPond:a.pondId});
    navigate('tasks');
  }
  function ticket(a){
    const existing=open(a.pondId,rule(a.key)[0])[0]||list.find(o=>o.alert===a.id);
    if(!existing&&a.status==='resolved')return '';
    return `<button class="link ticket" data-ops="${existing?'view':'from'}" data-id="${existing?.id||a.id}">${icon('ClipboardList',16)}${existing?'查看工单 '+existing.id:'转现场复查'} ${icon('ChevronRight',14)}</button>`;
  }
  function banner(){
    if(ui.expanded)return '';
    const work=open().find(o=>stalled(o))||open()[0], p=pond();
    if(work)return `<div class="job-banner ${stalled(work)?'danger':'blue'}">${icon('ClipboardList',19)}<strong>${work.pondId} · ${labelFor(work)}</strong><span>${stages[work.step]}　${escape(work.owner||'请指定处理班组')}</span><button data-ops="view" data-id="${work.id}">查看工单 ${icon('ArrowRight',15)}</button></div>`;
    if(!guided||p.id!=='B02'||currentPage()!=='home')return '';
    const issue=active('B02').find(a=>a.key==='do'), isOn=p.devices.aerator;
    return `<div class="job-banner ${issue?'blue':'ok'}">${icon(issue?'Activity':'CircleCheck',19)}<strong>低氧演练 · ${issue?(isOn?'观察溶氧恢复':'启动 B02 增氧机'):'水质已恢复'}</strong>
      <span>${issue?(isOn?'设备已启动，请观察近一分钟曲线。':'先核对读数，再从快捷控制启动设备。'):'到执行中心核对指令来源与反馈时间。'}</span>
      ${issue&&!isOn?`<button data-act="alarm" data-id="${issue.id}">处理告警 ${icon('ChevronRight',16)}</button>`:'<button data-act="logs" data-id="B02">查看回执 →</button>'}</div>`;
  }
  function checks(o){
    const p=pond(o.pondId),k=keyOf(o.device), alert=active(p.id).find(a=>a.key===k);
    const log=Sim.logs.find(l=>l.pondId===p.id&&l.device===o.device);
    const pending=busy(p.id,o.device),on=p.devices[o.device],fault=stalled(o);
    const confirmed=!o.fault||Boolean(faultFor(o)?.repairedAt&&Sim.logs.some(l=>l.pondId===p.id&&l.device===o.device&&l.on&&l.status==='done'&&l.at>=faultFor(o).repairedAt));
    const ok=!pending&&!fault&&confirmed&&!alert;
    return {p,k,alert,log,pending,on,fault,ok,confirmed};
  }
  const btn=(o,act,title,disabled=false,primary=true)=>`<button type="button" class="btn ${primary?'primary':''}" data-ops="${act}" data-id="${o.id}" ${disabled?'disabled':''}>${title}</button>`;
  function detail(o){
    const {p,k,alert,log,pending,on,fault,ok,confirmed}=checks(o),closed=o.step===4;
    const sample=closed?o.review:p.metrics;
    const failed=Sim.logs.find(l=>l.faultId&&l.faultId===o.fault&&l.status==='failed');
    const progress=stages.map((s,i)=>`<li class="${i<o.step?'done':i===o.step?'current':''}"><i>${i<o.step?icon('Check',13):i+1}</i>${s}</li>`).join('');
    let hint='',action='';
    if(readOnly()){
      hint=closed?'工单已关闭，以下为关单复测记录。':'由管理端安排现场处理，可在这里查看进度。';
      action=btn(o,'locate','回到塘口',false,false);
    }else if(o.step===0){
      hint='选择值班班组。派单后，可在本页模拟现场人员接单。';
      action=`<label class="select"><select id="team" aria-label="指派班组">${teams.map(t=>`<option>${t}</option>`).join('')}</select>${icon('ChevronDown',14)}</label>`+btn(o,'assign','派单');
    }else if(o.step===1){
      hint='接单后核对控制箱反馈和塘口读数。';action=btn(o,'accept','模拟接单');
    }else if(!closed){
      if(!ok){
        hint=pending?'已下发，等待设备反馈。':fault?'控制器在线，设备无运行反馈。由机电班组完成现场检修后再试机。':!on?'需重新启动设备并核对运行反馈。':'设备已运行，等待水质恢复后可提交复核。';
        action=pending?btn(o,'test','等待回执',true):fault?btn(o,'test','模拟检修并试机'):!on?btn(o,'test','启动'+devices[o.device][0]):btn(o,'submit','等待水质恢复',true);
      }else if(o.step===2){
        hint='复测通过，提交读数快照，交由值班长复核。';action=btn(o,'submit','提交复核');
      }else{
        hint='值班长核对处置过程与当前读数，确认后关闭工单。';
        action=btn(o,'reject','退回复查',false,false)+btn(o,'close','复核关单');
      }
    }else{hint='值班长已复核。以下记录保留关单时的读数。';action=btn(o,'locate','回到塘口',false,false)}
    return `<div class="wo-content">
      <div class="wo-title"><h2>${o.pondId} 号塘 · ${labelFor(o)}</h2>${stateTag(o)}</div>
      <p class="wo-meta">${o.id}　/　${p.species}　/　${escape(o.owner||'待指派')}　/　${stamp(o.at)}</p>
      <ol class="wo-progress">${progress}</ol>
      <div class="wo-values">
        <div><small>${k?'建单时'+metrics[k][0]:'初始反馈'}</small><strong>${k?reading(k,o.snapshot[k]):'无法启动'}</strong></div>
        <div><small>${closed?'关单复测':'当前读数'}</small><strong class="${alert&&!closed?'bad':''}">${k?reading(k,sample[k]):(confirmed?'试机通过':'未通过')}</strong></div>
        <div><small>${devices[o.device][0]}反馈</small><strong>${closed?'已复核':pending?'等待回执':fault?'设备异常':on?'运行中':'已关闭'}</strong></div>
      </div>
      ${!readOnly()&&o.step===2&&ok?'<label class="wo-report">现场记录<input id="wo-note" maxlength="120" placeholder="可补充处理措施或复测情况"></label>':''}
      <div class="wo-next"><p>${hint}</p><div>${action}</div></div>
      <div class="wo-title"><h3>处理记录</h3><button class="link" data-act="logs" data-id="${p.id}">塘口执行记录 ${icon('ChevronRight',14)}</button></div>
      <ol class="wo-events">${[...o.events,...(failed?[{text:failed.detail,at:failed.finishedAt}]:[])].sort((a,b)=>b.at-a.at).map(e=>`<li><time>${time(e.at)}</time>${escape(e.text)}</li>`).join('')}</ol>
    </div>`;
  }
  function page(){
    let rows=list.filter(o=>ui.taskPond==='all'||ui.taskPond===o.pondId);
    const count=rows.filter(o=>o.step<4).length;
    const items=rows.filter(o=>filter==='open'?o.step<4:o.step===4);
    const item=items.find(o=>o.id===selected)||items[0];
    return `<div class="wo"><div class="wo-list"><div class="wo-tabs">
      ${[['open','处理中',count],['closed','已关闭',rows.length-count]].map(([k,n,v])=>`<button data-ops="filter" data-id="${k}" aria-pressed="${k===filter}">${n} ${v}</button>`).join('')}</div>
      ${items.map(o=>`<button class="wo-row" aria-pressed="${o===item}" data-ops="select" data-id="${o.id}"><span>${o.pondId} · ${labelFor(o)} ${stateTag(o)}</span><small>${o.id}　${escape(o.owner||'待指派')}　${time(o.at)}</small></button>`).join('')}</div>
      ${item?detail(item):`<div class="empty">${icon('CircleCheck',26)}暂无匹配的现场工单${!readOnly()&&filter==='open'?'<button data-act="demo" class="btn">模拟设备故障</button>':''}</div>`}</div>`;
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-ops]'); if(!b)return;
    const {ops,id}=b.dataset;
    if(ops==='from')return jump(id,b);
    const team=ops==='assign'?$('#team')?.value:null;
    const memo=ops==='submit'?$('#wo-note')?.value.trim().slice(0,120):'';
    Sim.pull();
    pull();
    if(ops==='view')return view(id);
    if(ops==='filter'){filter=id;render();return}
    if(ops==='select'){selected=id;render();return}
    const o=list.find(o=>o.id===id);
    if(!o)return;
    if(ops==='locate')return locate(o.pondId);
    if(readOnly())return;
    const {p,k,pending,fault,ok}=checks(o);
    if(ops==='assign'&&o.step===0&&teams.includes(team)){
      o.owner=team;o.step=1;note(o,'值班长派单至'+o.owner);
      if(o.alert)Sim.ack(o.alert);
    }else if(ops==='accept'&&o.step===1){
      o.step=2;note(o,o.owner+'已接单');
    }else if(ops==='test'&&[2,3].includes(o.step)&&!pending){
      o.step=2;
      if(fault){Sim.repair(p.id,o.device);note(o,o.owner+'完成模拟检修，重新试机')}
      if(!busy(p.id,o.device)&&!p.devices[o.device])control(p.id,o.device,true);
    }else if(ops==='submit'&&o.step===2&&ok){
      o.step=3;note(o,o.owner+'提交复测'+(k?' · '+reading(k,p.metrics[k]):' · 试机通过')+(memo?' · '+memo:''));
    }else if(ops==='reject'&&o.step===3){
      o.step=2;note(o,'值班长退回，要求重新核对读数');
    }else if(ops==='close'&&o.step===3&&ok){
      o.step=4;o.review={...p.metrics};o.closedAt=Date.now();filter='closed';selected=id;
      note(o,'值班长复核通过，工单关闭');toast('工单 '+o.id+' 已关闭');
    }
    render();
  });
  function reset(){
    if(readOnly())return false;
    pull();list=[];selected='';filter='open';save();
  }
  return {init,sync,pull,request,page,banner,ticket,open,faulted,reset};
})();
