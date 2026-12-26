/* 每口塘对应一个在养批次。生产记录和设备指令分开存储，投饵量只取人工登记值。 */
window.Production = (() => {
  'use strict';
  const key='aquafarm.production.v1';
  const types={
    patrol:['巡塘','Eye','blue'], feed:['投喂','Wheat','orange'], sample:['采样','ChartSpline','teal'],
    issue:['异常','TriangleAlert','danger'], check:['复查','CheckCheck','purple']
  };
  const filters={all:'全部记录',pending:'待复查',...Object.fromEntries(Object.entries(types).map(([k,v])=>[k,v[0]]))};
  const readings=['do','temp','ph','nh3'];
  const fieldsByType={patrol:['observation'],feed:['feed','kg','intake'],sample:['count','grams'],issue:[],check:['parent','result']};
  const observations=['活动正常','活动异常','设施完好','设施异常','其他'];
  const intakes=['摄食正常','摄食减弱','有剩料','未观察'];
  const results=['已解决','仍需跟进'];
  const paired=()=>window.FarmStore?.remote===true;
  const farmer=()=>document.body.classList.contains('farmer');
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=t=>new Date(t).getFullYear()+'-'+md(t);
  const round=n=>Number(n.toFixed(2));
  let db, filter='all', ready=false;
  const batch=(p=pond())=>db[p.id];

  function seed(){
    const now=Date.now();
    return Object.fromEntries(Sim.ponds.map((p,i)=>{
      const shrimp=p.species.includes('虾');
      const code=p.id+'-'+date(now-(p.days-1)*86400000).slice(2).replaceAll('-','');
      const rows=[];
      function add(minutes,type,operator,note,fields={}){
        const water={do:round(6.47+i*.07+rows.length*.08),temp:round(26.2+i*.2+rows.length*.1),ph:7.7,nh3:.11};
        const at=now-minutes*60000;
        for(const a of Sim.alerts)if(a.pondId===p.id&&a.at<=at&&(!a.resolvedAt||a.resolvedAt>at))water[a.key]=a.value;
        rows.push({id:code+'-'+(rows.length+1),at,type,operator,note,water,...fields});
      }
      add(26*60+i,'sample','陈工',shrimp?'料台两侧取样':'分两网取样',{count:shrimp?50:10,grams:[1210,1860,1160,495,450,575][i]});
      add(215+i,'patrol','小林',shrimp?'已检查围网和进水口':'已检查塘埂和进水口',{observation:'设施完好'});
      if(i===0 || i===4) add(85+i,'issue','小林',i?'西侧料台网面有破损，已交班。':'东侧浮标固定绳松动，已临时加固。');
      add(i===1?7:42+i,'feed','吴师傅',shrimp?'已查看料台':'已检查投喂区',
        {kg:[12.5,18,10.5,6.8,5.5,8][i],feed:shrimp?'虾用配合料':'鱼用颗粒料',intake:'摄食正常'});
      add(4+i,'patrol','小林',shrimp?'进水口无杂物':'塘边水色均匀',{observation:'现场巡查'});
      return [p.id,{code,rows:rows.reverse()}];
    }));
  }

  function save(){
    if(paired())return false;
    try{(window.FarmStore||localStorage).setItem(key,JSON.stringify(db));return true}catch{return false}
  }
  function reset(){
    filter='all';
    if(paired()){if(!pull())db=seed();return}
    db=seed();save();
  }
  // 由页面统一监听跨标签或配对消息。重读不写入，也不打断当前的筛选和表单。
  function pull(){
    try{
      const stored=JSON.parse((window.FarmStore||localStorage).getItem(key));
      if(Sim.ponds.every(p=>typeof stored?.[p.id]?.code==='string'&&stored[p.id].code.startsWith(p.id+'-')&&
        /^\w{3}-\d{6}$/.test(stored[p.id].code)&&Array.isArray(stored[p.id].rows)&&
        stored[p.id].rows.every(r=>Object.hasOwn(types,r.type)&&typeof r.id==='string'&&
          Number.isFinite(r.at)&&readings.every(k=>Number.isFinite(r.water[k]))))){
        db=stored;
        return true;
      }
    }catch{ /* 禁用浏览器存储时，保留当前页面录入。 */ }
    return false;
  }

  const find=id=>batch().rows.find(r=>r.id===id);
  const incident=r=>r.type==='issue'||(r.type==='patrol'&&['活动异常','设施异常'].includes(r.observation));
  const needsReview=(r,rows)=>incident(r)&&rows.find(c=>c.type==='check'&&c.parent===r.id)?.result!=='已解决';
  const pending=r=>needsReview(r,batch().rows);
  const incidentText=r=>r?.note||r?.observation||'现场异常';
  function summary(r){
    switch(r.type){
      case 'feed':return r.feed+' · '+r.kg+' kg · '+r.intake;
      case 'sample':return r.count+' 尾 · 均重 '+round(r.grams/r.count)+' g/尾';
      case 'patrol':return r.observation;
      case 'check':return r.result+' · '+incidentText(find(r.parent));
      case 'issue':return r.note;
    }
  }
  function status(r){
    if(incident(r)) return pending(r)?['待复查','warn']:['已解决','ok'];
    if(r.type==='check') return [r.result,r.result==='已解决'?'ok':'warn'];
    return ['已记录','grey'];
  }
  const button=(act,text,id='',cls='link')=>`<button type="button" class="${cls}" data-prod-act="${act}" data-prod-id="${esc(id)}">${text}</button>`;
  const options=(values,selected)=>Object.entries(values).map(([k,v])=>`<option value="${esc(k)}" ${k===selected?'selected':''}>${esc(v)}</option>`).join('');
  const select=(field,name,opts,value)=>`<label class="select"><select aria-label="${name}" data-prod-select="${field}">${options(opts,value)}</select>${icon('ChevronDown',15)}</label>`;

  function overview(p){
    const {code,rows}=batch(p), today=date(Date.now());
    const kg=rows.reduce((sum,r)=>r.type==='feed'&&date(r.at)===today?sum+r.kg:sum,0);
    const sample=rows.find(r=>r.type==='sample');
    const log=Sim.logs.find(l=>l.pondId===p.id&&l.device==='feeder'&&l.status==='done');
    const ponds=Object.fromEntries(Sim.ponds.map(item=>[item.id,item.id+' 号塘']));
    return `<div class="prod-overview">
      <section class="card prod-batch">
        <div class="detail-hero">
          <div><div class="row-flex">${select('pond','切换在养塘口',ponds,p.id)}${statusTag(p)}</div>
          <div class="meta">${esc(p.species)}<i></i>${p.area} 亩<i></i>养殖 ${p.days} 天</div></div>${fish(p)}
        </div>
        <div class="prod-stats">
          <div><small>今日登记用料</small><div><b>${round(kg)}</b> kg</div></div>
          <div><small>最新均重</small><div><b>${sample?round(sample.grams/sample.count):'—'}</b> g/尾</div></div>
          ${button('pending',`<small>待复查 ${icon('ChevronRight',13)}</small><div><b>${rows.filter(pending).length}</b> 项</div>`)}
        </div>
      </section>
      <section class="card prod-water">
        <div class="cardtop"><h2>当前水质</h2><small>在养批次　${esc(code)}</small></div>
        <div class="prod-readings">${readings.map(k=>{
          const [name,u,ic,c]=metrics[k];
          return `<div><small style="--m:${c}">${icon(ic,17)}${name}</small><div class="${active(p.id).some(a=>a.key===k)?'bad':''}"><b>${val(k,p.metrics[k])}</b> ${u}</div></div>`;
        }).join('')}</div>
        <div class="prod-receipt">${icon('Wheat',19)}
          <div><strong>投饵机</strong> ${log?button('receipt',esc(stamp(log.at))+' · '+esc(log.source)+(log.on?'开启':'关闭')+icon('ChevronRight',14),log.id):'暂无执行回执'}
          <small>开机不计用料，按人工登记量统计。</small></div>
          ${button('feed','登记投喂','','btn')}
        </div>
      </section>
    </div>`;
  }
  function row(r){
    const [type,ic,c]=types[r.type], [label,cls]=status(r);
    return `<div class="prod-row">
      <span class="prod-kind"><i class="bubble ${c}">${icon(ic,18)}</i>${type}</span>
      <span class="prod-time">${stamp(r.at)}</span>
      <div class="prod-note"><strong>${esc(summary(r))}</strong>${r.type!=='issue'&&r.note?`<small>${esc(r.note)}</small>`:''}</div>
      <span class="prod-person">${esc(r.operator)}</span>
      <span class="prod-state">${tag(esc(label),cls,false)}</span>
      <div class="prod-links">${button('detail','详情',r.id)}${pending(r)?button('review','去复查',r.id):''}</div>
    </div>`;
  }
  function page(){
    const p=pond(),rows=batch(p).rows.filter(r=>filter==='all'||r.type===filter||(filter==='pending'&&pending(r))||(filter==='issue'&&incident(r)));
    return `<div class="stack prod">${overview(p)}<section class="card prod-ledger">
      <div class="cardtop"><h2>生产记录</h2>${select('type','筛选生产记录',filters,filter)}
        ${button('new',icon('Plus',16)+'新增记录','','btn primary')}</div>
      <div class="prod-row prod-head"><span>类型</span><span>登记时间</span><span>现场记录</span><span>登记人</span><span>状态</span><span>操作</span></div>
      ${rows.map(row).join('')||empty('当前批次暂无此类记录')}
      <div class="tablefooter">共 ${rows.length} 条 · 本批累计登记用料 ${round(batch(p).rows.reduce((sum,r)=>r.type==='feed'?sum+r.kg:sum,0))} kg · 详情可查看登记时的模拟水质</div>
    </section></div>`;
  }

  function detail(r){
    const parent=r.type==='check'?find(r.parent):null;
    const pairs=[['登记时间',date(r.at)+' '+time(r.at)],['登记人',esc(r.operator)],['登记来源',esc(r.origin||'管理端')]];
    if(r.type==='feed')pairs.push(['饲料',esc(r.feed)],['登记用料',esc(r.kg)+' kg'],['摄食情况',esc(r.intake)]);
    if(r.type==='sample')pairs.push(['样本',esc(r.count)+' 尾 · '+esc(r.grams)+' g'],['平均体重',round(r.grams/r.count)+' g/尾']);
    if(r.type==='patrol')pairs.push(['巡塘观察',esc(r.observation)]);
    if(parent)pairs.push(['原异常',esc(incidentText(parent))]);
    if(r.note)pairs.push([r.type==='issue'?'异常描述':r.type==='check'?'复查情况':'备注',esc(r.note)]);
    const checks=batch().rows.filter(item=>item.parent===r.id);
    const [label,cls]=status(r);
    show(types[r.type][0]+'详情',`<div class="prod-detail">
      <div class="modal-heading">批次 ${esc(batch().code)} ${tag(esc(label),cls,false)}</div>${dl(pairs)}
      <div class="prod-snapshot"><strong>登记时的水质快照</strong>
      ${dl(readings.map(k=>[metrics[k][0],reading(k,r.water[k])]))}</div>
      ${checks.map(c=>`<p>${esc(stamp(c.at))} · ${esc(c.operator)} · ${esc(c.result)}<br>${esc(c.note)}</p>`).join('')}
      ${actions(button('close','关闭','','btn')+(pending(r)?button('review','登记复查',r.id,'btn primary'):parent?button('detail','查看原异常',parent.id,'btn primary'):''))}
    </div>`);
  }
  const choice=(name,title,items)=>`<label>${title}<select name="${name}" required><option value="">请选择</option>${items.map(s=>`<option>${s}</option>`).join('')}</select></label>`;
  const input=(name,title,attrs)=>`<label>${title}<input name="${name}" required ${attrs}></label>`;
  function fields(type){
    switch(type){
      case 'patrol':return choice('observation','巡塘观察',observations);
      case 'feed':return input('feed','饲料名称','maxlength="32" placeholder="品名或批号"')+
        input('kg','实际用料（kg）','type="number" step="0.01" min="0.01" max="99999"')+
        choice('intake','摄食情况',intakes);
      case 'sample':return input('count','样本（尾）','type="number" min="1" max="99999" step="1"')+
        input('grams','总重（g）','type="number" min="0.01" step="0.01" max="9999999"');
      case 'check':return choice('result','复查结果',results);
      default:return '';
    }
  }
  function editor(type='patrol',parent=null){
    if(!Object.hasOwn(types,type)||type==='check'&&!parent)return;
    const kinds=Object.fromEntries(Object.entries(types).filter(([k])=>k!=='check').map(([k,v])=>[k,v[0]]));
    show(parent?'登记复查':'新增生产记录',`<form data-prod-form="${esc(parent?.id||'')}" data-pond-id="${esc(pond().id)}" data-batch="${esc(batch().code)}" data-paired="${paired()}" class="prod-form">
      <div class="prod-context">${esc(pond().species)} · 批次 ${esc(batch().code)}</div>
      ${parent?`<p>原异常 · ${esc(incidentText(parent))}</p>`:`<label>记录类型<select name="type" data-prod-kind>${options(kinds,type)}</select></label>`}
      <div data-prod-fields>${fields(type)}</div>
      ${input('operator','登记人',`maxlength="16" value="${farmer()?'养殖户':'管理员'}"`)}
      <label class="prod-memo"><span>${parent?'复查情况':type==='issue'?'异常描述':'备注'}</span>
        <textarea name="note" maxlength="180" rows="3" ${parent||type==='issue'?'required':'placeholder="选填"'}></textarea></label>
      <small>保存时同步记录模拟水质。现场复查与系统告警分别管理。</small>
      <div class="form-error" role="alert"></div>
      ${actions(button('close','取消','','btn')+'<button class="btn primary" type="submit">保存记录</button>')}
    </form>`);
  }
  const fail=detail=>({ok:false,detail});
  const textOk=(s,max)=>typeof s==='string'&&s.length<=max&&s.trim()!==''&&!/[\x00-\x1f\x7f]/.test(s);
  const weight=(n,max)=>Number.isFinite(n)&&n>=.01&&n<=max&&round(n)===n;

  // 设备时间、快照、编号和来源均由接收端填写。只接受当前批次对应表单的字段。
  function validate(data){
    if(!data||typeof data!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(data)))return '记录格式无效';
    if(typeof data.type!=='string'||!Object.hasOwn(types,data.type))return '请选择记录类型';
    const names=['pondId','code','type','operator','note',...fieldsByType[data.type]];
    if(Reflect.ownKeys(data).length!==names.length||!names.every(k=>Object.hasOwn(data,k)))return '记录字段不匹配';
    const p=Sim.ponds.find(p=>p.id===data.pondId);
    if(!p||batch(p)?.code!==data.code)return '塘口或在养批次已变更，请重新登记';
    if(!textOk(data.operator,16))return '请填写登记人，最多 16 个字';
    if(typeof data.note!=='string'||data.note.length>180||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(data.note))return '请检查现场说明，最多 180 个字';
    if(['check','issue'].includes(data.type)&&!data.note.trim())return '请补充现场情况';
    switch(data.type){
      case 'feed':
        if(!textOk(data.feed,32)||!weight(data.kg,99999)||!intakes.includes(data.intake))return '请检查饲料名称、实际用料与摄食情况';
        break;
      case 'sample':
        if(!Number.isInteger(data.count)||data.count<1||data.count>99999||!weight(data.grams,9999999))return '请检查样本尾数和总重';
        break;
      case 'patrol':
        if(!observations.includes(data.observation))return '请选择巡塘观察结果';
        break;
      case 'check':{
        if(!results.includes(data.result))return '请选择复查结果';
        const rows=batch(p).rows;
        const parent=rows.find(r=>r.id===data.parent);
        if(!parent||!needsReview(parent,rows))return '该异常已完成复查或不属于本批次';
        break;
      }
    }
    return '';
  }

  function append(data,fromPeer){
    if(paired())return fail('请由管理端保存记录');
    const fresh=pull();
    if(!fresh&&fromPeer)return fail('管理端无法读取台账，请稍后重试');
    const error=validate(data);
    if(error)return fail(error);
    const p=Sim.ponds.find(p=>p.id===data.pondId);
    const {code,rows}=batch(p),at=Date.now(),id=code+'-'+(rows.length+1);
    if(!Number.isSafeInteger(at)||at<=0||!Number.isFinite(new Date(at).getTime())||rows.some(r=>r.id===id))return fail('请检查管理端时间和台账编号');
    if(!readings.every(k=>Number.isFinite(p.metrics[k])))return fail('水质快照不完整，请稍后重试');
    const r={id,at,type:data.type,operator:data.operator.trim(),note:data.note.trim(),
      origin:fromPeer||farmer()?'养殖户':'管理端',water:Object.fromEntries(readings.map(k=>[k,p.metrics[k]]))};
    for(const k of fieldsByType[data.type])r[k]=typeof data[k]==='string'?data[k].trim():data[k];
    rows.unshift(r);
    const saved=save();
    if(!saved&&fromPeer){
      rows.shift();
      return fail('管理端未能保存记录，请检查存储空间');
    }
    return {ok:true,detail:saved?'已保存'+types[data.type][0]+'记录及水质快照':'浏览器存储不可用，本条记录仅保留至页面关闭'};
  }
  function receive(payload){
    return append(payload,true);
  }

  async function submit(e){
    const form=e.target;
    if(!form.matches('[data-prod-form]'))return;
    e.preventDefault();e.stopPropagation();
    if(form.hasAttribute('aria-busy'))return;
    const error=text=>form.querySelector('.form-error').textContent=text;
    if(form.dataset.paired!==String(paired()))return error('连接状态已更新，请重新打开登记表');
    const data=Object.fromEntries(new FormData(form));
    data.pondId=form.dataset.pondId;
    data.code=form.dataset.batch;
    if(form.dataset.prodForm){data.type='check';data.parent=form.dataset.prodForm}
    for(const k of ['kg','grams','count'])if(Object.hasOwn(data,k))data[k]=Number(data[k]);
    const waiting=paired();
    const submitBtn=form.querySelector('[type=submit]');
    form.setAttribute('aria-busy','true');submitBtn.disabled=true;error('');
    try{
      let result;
      if(waiting){
        pull();
        const reason=validate(data);
        if(reason)return error(reason);
        submitBtn.textContent='提交中…';
        result=await FarmLink.command('record',data);
      }else{
        // 多标签同时提交时，将读取最新台账和追加记录放在同一把浏览器锁内。
        result=navigator.locks?await navigator.locks.request(key,()=>append(data,false)):append(data,false);
      }
      if(result?.ok!==true)return error(result?.detail||'登记失败，请重试');
      if(waiting)pull();
      if(form.isConnected&&form.closest('dialog[open]')){filter='all';closeModal();render()}
      toast(result.detail);
    }catch{
      error(waiting?'管理端未响应，请核对连接后重试':'保存失败，请稍后重试');
    }finally{
      form.removeAttribute('aria-busy');submitBtn.disabled=false;submitBtn.textContent='保存记录';
    }
  }

  function csvCell(v){
    let text=String(v??'').replace(/[\x00-\x1f]+/g,' ');
    if(/^[\s\u200b-\u200f]*[=+@\-＝＋＠－]/u.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  }
  function exportData(){
    const p=pond(),{code,rows}=batch(p);
    const table=[['塘口','品种','批次','记录编号','登记时间','类型','登记人','巡塘观察','饲料','实际用料(kg)','摄食情况','样本尾数','总重(g)','均重(g/尾)','状态','关联异常编号','现场说明','溶解氧(mg/L)','水温(°C)','pH','氨氮(mg/L)','登记来源','数据来源'],
      ...rows.map(r=>[p.id,p.species,code,r.id,date(r.at)+' '+time(r.at),types[r.type][0],r.operator,r.observation,r.feed,r.kg,r.intake,r.count,r.grams,r.type==='sample'?round(r.grams/r.count):'',status(r)[0],r.parent,r.note,...readings.map(k=>val(k,r.water[k])),r.origin||'管理端','模拟'])];
    const csv=table.map(row=>row.map(csvCell).join(',')).join('\r\n');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}));
    link.download='生产台账-'+code+'-模拟数据.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    toast('已导出本批次全部 '+rows.length+' 条模拟记录');
  }
  function init(){
    if(ready)return;
    ready=true;
    if(!pull())reset();
    document.addEventListener('submit',submit,true);
    document.addEventListener('change',e=>{
      const el=e.target;
      if(el.matches('[data-prod-kind]')){
        const form=el.form,issue=el.value==='issue';
        form.querySelector('[data-prod-fields]').innerHTML=fields(el.value);
        form.querySelector('.prod-memo span').textContent=issue?'异常描述':'备注';
        form.elements.note.required=issue;
        form.elements.note.placeholder=issue?'记录观察到的异常和处理情况':'选填';
        form.querySelector('.form-error').textContent='';
      }else if(el.dataset.prodSelect==='pond'){
        ui.pond=el.value;filter='all';render();
      }else if(el.dataset.prodSelect==='type'){
        filter=el.value;render();
      }
    });
    document.addEventListener('click',e=>{
      const el=e.target.closest('[data-prod-act]');
      if(!el)return;
      const {prodAct:act,prodId:id}=el.dataset;
      if(act==='new')editor();
      if(act==='feed')editor('feed');
      if(act==='pending'){filter='pending';render()}
      if(act==='detail')detail(find(id));
      if(act==='review')editor('check',find(id));
      if(act==='close')closeModal();
      if(act==='receipt')receiptModal(id);
      if(act==='export')exportData();
    });
  }
  return {init,reset,pull,receive,editor,page,exportData};
})();
