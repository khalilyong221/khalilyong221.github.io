/* 同源页面直接共享本机存档。配对期间手机只读管理端的内存副本，操作由管理端校验、落盘并返回结果。 */
window.FarmLink=(()=>{
  'use strict';
  const guest=document.body.classList.contains('farmer');
  const names=['sim','plans','work','production'];
  const keys=names.map(k=>'aquafarm.'+k+'.v1');
  const remote=()=>window.FarmStore?.remote===true;
  const fail=detail=>({ok:false,detail});
  const pending=new Map();
  let last=[],requestId=0,cache={},session='',waiting=false,watchdog;
  const peer=()=>!!window.PondPair?.connected;
  function refresh(){
    Plans.pull();Orders.pull();Production.pull();
    const before=Sim.ponds[0];
    if(!Sim.pull())render();
    if(before!==Sim.ponds[0]){
      closeModal();
      Trends.reset();render();
    }
  }
  function transmit(force=false){
    if(guest||!peer())return;
    try{
      const data=keys.map((k,i)=>localStorage.getItem(k)??[null,'{"list":[],"commands":{}}','[]',null][i]);
      if(!data[0]||!data[3])throw Error();
      if(!force&&data.every((x,i)=>x===last[i]))return;
      const changes=data.map((x,i)=>force||last[i]!==x?x:null);
      if(!PondPair.send({type:'data',changes}))throw Error();
      last=data;
    }catch{
      PondPair.close();toast('无法共享当前存档，请检查浏览器存储或连接');
    }
  }
  function execute(action,p){
    if(!p||typeof p!=='object')return fail('请求无效');
    const {id,device,on}=p;
    const valid=typeof id==='string'&&!!pond(id);
    switch(action){
      case 'control':{
        if(!valid||typeof device!=='string'||!Object.hasOwn(devices,device)||typeof on!=='boolean')break;
        if(p.alertId){
          const alarm=active(id).find(a=>a.id===p.alertId);
          if(!alarm||!on||rule(alarm.key)[0]!==device)return fail('告警状态已变更，请重新查看');
          Sim.ack(alarm.id);
        }
        const log=Sim.control(id,device,on,'手动','养殖户');
        return {ok:log.status==='pending',detail:id+' · '+log.detail};
      }
      case 'auto':if(valid&&typeof on==='boolean'&&Sim.setAuto(id,on))return {ok:true,detail:id+' 智能联动已'+(on?'开启':'关闭')};break;
      case 'ack':if(Sim.ack(id))return {ok:true,detail:'告警已确认'};return fail('告警状态已更新');
      case 'plan':if(valid&&Number.isSafeInteger(p.duration)&&[10,60,300,900,1800].includes(p.duration)){
        const at=[5,60,300,1800].includes(p.delay)?Date.now()+p.delay*1000:p.at;
        if(Number.isSafeInteger(at))return Plans.add(id,device,at,at+p.duration*1000);
      }break;
      case 'cancel':return Plans.cancel(id)?{ok:true,detail:'计划已取消'}:fail('计划状态已变更');
      case 'record':return Production.receive(p);
      case 'work':return Orders.request(id);
    }
    return fail('请求无效，请刷新后重试');
  }
  function command(action,payload){
    if(!remote()&&!waiting){
      const result=execute(action,payload);render();return Promise.resolve(result);
    }
    if(!peer()||waiting)return Promise.resolve(fail('等待管理端同步，请稍后再试'));
    return new Promise(resolve=>{
      const id=++requestId;
      const timer=setTimeout(()=>finish(fail('回执超时，请先核对执行记录')),10000);
      function finish(result){clearTimeout(timer);pending.delete(id);resolve(result)}
      pending.set(id,finish);
      if(!PondPair.send({type:'command',id,session,action,payload}))finish(fail('发送失败，请检查连接'));
    });
  }
  // 仅允许四类演示数据。自由输入的台账和工单文字由对应视图转义。
  function parse(raw){
    if(typeof raw!=='string')throw Error();
    return JSON.parse(raw,(key,value)=>{
      if(['constructor','__proto__','prototype'].includes(key)||/[<>&"']/.test(key))throw Error();
      if(typeof value==='string'&&/[<>&"']/.test(value)&&!['note','text','operator','feed','owner'].includes(key))throw Error();
      return value;
    });
  }
  function accept(changes){
    if(!Array.isArray(changes)||changes.length!==keys.length)throw Error();
    const next={...cache};
    for(const [i,value] of changes.entries())if(value!==null){
      const data=parse(value);
      if(!i){
        if(data.ponds.length!==6||data.ponds.some((p,j)=>p.id!==Sim.ponds[j].id||
          !Object.keys(metrics).every(k=>Number.isFinite(p.metrics[k]))||
          !Object.keys(devices).every(k=>typeof p.devices[k]==='boolean')))throw Error();
        session=data.session;
      }
      next[keys[i]]=value;
    }
    if(keys.some(k=>!next[k]))throw Error();
    cache=next;
    const first=!remote();
    window.FarmStore={remote:true,getItem:k=>cache[k]??null,setItem(){},removeItem(){}};
    waiting=false;clearTimeout(watchdog);
    refresh();
    if(first){closeModal();toast('已连接管理端，正在使用管理端数据')}
  }
  function message(m){
    if(guest){
      if(m.type==='reply'&&typeof m.detail==='string')pending.get(m.id)?.({ok:m.ok===true,detail:m.detail});
      if(m.type==='data')try{accept(m.changes)}catch{PondPair.close();toast('未能读取数据，已退出配对')}
    }else if(m.type==='command'&&Number.isSafeInteger(m.id)){
      let result;
      try{
        const activeSession=JSON.parse(localStorage.getItem(keys[0])).session;
        result=m.session===activeSession?execute(m.action,m.payload):fail('演示数据已重置，请重新操作');
        render();
      }catch{result=fail('操作失败，请核对输入')}
      transmit();
      PondPair.send({type:'reply',id:m.id,ok:result.ok,detail:result.detail});
    }
  }
  function status(value){
    if(value==='connected'){
      if(guest){
        waiting=true;closeModal();
        watchdog=setTimeout(()=>{if(waiting)PondPair.close()},12000);
      }else{transmit(true);if(peer())toast('养殖户端已连接')}
    }else if(value==='disconnected'){
      clearTimeout(watchdog);waiting=false;last=[];
      for(const finish of pending.values())finish(fail('连接已断开，请核对管理端记录'));
      if(remote()){
        cache={};session='';delete window.FarmStore;closeModal();
        refresh();Trends.reset();
        show('已断开配对','<p>已恢复本机模拟数据。配对期间的操作保存在管理端，请重新配对查看。</p>'+actions('<button class="btn primary" data-act="close">知道了</button>'));
      }else toast('配对已断开');
    }
    render();
  }
  function init(){
    if(guided)return;
    addEventListener('storage',e=>{if(!remote()&&keys.includes(e.key))refresh()});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!remote())refresh()});
    if(!window.PondPair)return;
    const guestUrl=new URL(document.body.dataset.farmer||location.pathname,location.href).href;
    PondPair.init({role:guest?'guest':'host',guestUrl,onMessage:message,onStatus:status});
    if(!guest)setInterval(transmit,400);
  }
  function open(){
    closeModal();
    if(guided||!window.PondPair){toast('请从官网常规模式进入配对');return}
    PondPair.open();
  }
  return {init,command,open,peer};
})();
