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
    try{(window.FarmStore||localStorage).setItem(key,JSON.stringify(db));return true}catch{return false}
  }
  function reset(){filter='all';db=seed();save()}
  function restore(){
    try{
      const stored=JSON.parse((window.FarmStore||localStorage).getItem(key));
      if(Sim.ponds.every(p=>stored?.[p.id]?.code?.startsWith(p.id+'-')&&
        stored[p.id].rows.every(r=>Object.hasOwn(types,r.type)&&typeof r.id==='string'&&
          Number.isFinite(r.at)&&readings.every(k=>Number.isFinite(r.water[k]))))){
        db=stored;
        return;
      }
    }catch{ /* 禁用浏览器存储时，保留当前页面录入。 */ }
    reset();
  }

  const find=id=>batch().rows.find(r=>r.id===id);
  const lastReview=id=>batch().rows.find(r=>r.type==='check'&&r.parent===id);
  const incident=r=>r.type==='issue'||(r.type==='patrol'&&['活动异常','设施异常'].includes(r.observation));
  const pending=r=>incident(r)&&lastReview(r.id)?.result!=='已解决';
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
    const pairs=[['登记时间',date(r.at)+' '+time(r.at)],['登记人',esc(r.operator)]];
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
      case 'patrol':return choice('observation','巡塘观察',['活动正常','活动异常','设施完好','设施异常','其他']);
      case 'feed':return input('feed','饲料名称','maxlength="32" placeholder="品名或批号"')+
        input('kg','实际用料（kg）','type="number" step="0.01" min="0.01" max="99999"')+
        choice('intake','摄食情况',['摄食正常','摄食减弱','有剩料','未观察']);
      case 'sample':return input('count','样本（尾）','type="number" min="1" max="99999" step="1"')+
        input('grams','总重（g）','type="number" min="0.01" step="0.01" max="9999999"');
      case 'check':return choice('result','复查结果',['已解决','仍需跟进']);
      default:return '';
    }
  }
  function editor(type='patrol',parent=null){
    const kinds=Object.fromEntries(Object.entries(types).filter(([k])=>k!=='check').map(([k,v])=>[k,v[0]]));
    show(parent?'登记复查':'新增生产记录',`<form data-prod-form="${esc(parent?.id||'')}" class="prod-form">
      <div class="prod-context">${esc(pond().species)} · 批次 ${esc(batch().code)}</div>
      ${parent?`<p>原异常 · ${esc(incidentText(parent))}</p>`:`<label>记录类型<select name="type" data-prod-kind>${options(kinds,type)}</select></label>`}
      <div data-prod-fields>${fields(type)}</div>
      ${input('operator','登记人','maxlength="16" value="管理员"')}
      <label class="prod-memo"><span>${parent?'复查情况':type==='issue'?'异常描述':'备注'}</span>
        <textarea name="note" maxlength="180" rows="3" ${parent||type==='issue'?'required':'placeholder="选填"'}></textarea></label>
      <small>保存时同步记录模拟水质。现场复查与系统告警分别管理。</small>
      <div class="form-error" role="alert"></div>
      ${actions(button('close','取消','','btn')+'<button class="btn primary" type="submit">保存记录</button>')}
    </form>`);
  }
  function submit(e){
    const form=e.target;
    if(!form.matches('[data-prod-form]'))return;
    e.preventDefault();e.stopPropagation();
    const f=Object.fromEntries(new FormData(form)),parent=form.dataset.prodForm;
    const error=text=>form.querySelector('.form-error').textContent=text;
    const {rows,code}=batch();
    const type=parent?'check':f.type;
    const r={id:code+'-'+(rows.length+1),at:Date.now(),type,operator:f.operator.trim(),note:f.note.trim(),water:{...pond().metrics}};
    if(!r.operator||r.operator.length>16)return error('请填写登记人');
    if((type==='check'||type==='issue')&&!r.note)return error('请补充现场情况');
    if(type==='feed'){
      if(!f.feed.trim()||!(+f.kg>0&&+f.kg<=99999))return error('请填写饲料名称与实际用料');
      Object.assign(r,{kg:+f.kg,feed:f.feed.trim(),intake:f.intake});
    }else if(type==='sample'){
      if(!Number.isInteger(+f.count)||+f.count<1||!(+f.grams>0&&+f.grams<=9999999))return error('请填写样本尾数和总重');
      Object.assign(r,{count:+f.count,grams:+f.grams});
    }else if(type==='patrol'){
      r.observation=f.observation;
    }else if(type==='check'){
      if(!find(parent)||!pending(find(parent)))return error('该异常已完成复查');
      Object.assign(r,{parent,result:f.result});
    }else if(type!=='issue')return error('请选择记录类型');
    rows.unshift(r);
    const saved=save();
    filter='all';closeModal();render();
    toast(saved?'已保存'+types[type][0]+'记录及水质快照':'浏览器存储不可用，本条记录仅保留至页面关闭');
  }

  function csvCell(v){
    let text=String(v??'').replace(/[\x00-\x1f]+/g,' ');
    if(/^[\s\u200b-\u200f]*[=+@\-＝＋＠－]/u.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  }
  function exportData(){
    const p=pond(),{code,rows}=batch(p);
    const table=[['塘口','品种','批次','记录编号','登记时间','类型','登记人','巡塘观察','饲料','实际用料(kg)','摄食情况','样本尾数','总重(g)','均重(g/尾)','状态','关联异常编号','现场说明','溶解氧(mg/L)','水温(°C)','pH','氨氮(mg/L)','数据来源'],
      ...rows.map(r=>[p.id,p.species,code,r.id,date(r.at)+' '+time(r.at),types[r.type][0],r.operator,r.observation,r.feed,r.kg,r.intake,r.count,r.grams,r.type==='sample'?round(r.grams/r.count):'',status(r)[0],r.parent,r.note,...readings.map(k=>val(k,r.water[k])),'模拟'])];
    const csv=table.map(row=>row.map(csvCell).join(',')).join('\r\n');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}));
    link.download='生产台账-'+code+'-模拟数据.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    toast('已导出本批次全部 '+rows.length+' 条模拟记录');
  }
  function init(){
    if(ready)return;
    ready=true;restore();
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
  return {init,reset,page,exportData};
})();
