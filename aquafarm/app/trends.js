/* 按固定时间采样生成演示底图，再叠加本次演示的异常与实测点。 */
const Trends = (() => {
  const conf={
    do: [6.56,0.72,3,8,1,5], temp:[26.7,1.9,20,35,3,30],
    ph:[7.64,.32,6.5,9,.5], nh3:[.12,.041,0,.25,.05]
  };
  const history = new Map();
  let data=[];
  function sample(){
    const t=Date.now();
    for(const p of Sim.ponds){
      const h=history.get(p.id)||[];
      h.push({t,...p.metrics});
      if(h.length>1900) h.shift();
      history.set(p.id,h);
    }
  }
  function reset(){ history.clear(); sample(); }
  // Catmull-Rom 曲线在极值处保留数据点，曲线控制点限制在相邻点范围内。
  function line(pts){
    const clamp=(n,a,b)=>Math.min(Math.max(a,b),Math.max(Math.min(a,b),n));
    return pts.reduce((s,[x,y],i)=>{
      if(!i)return 'M'+x+','+y;
      const [a,b]=pts[i-1], d=(x-a)/3;
      const c=clamp(b+(y-(pts[i-2]?.[1]??b))/6,b,y);
      const e=clamp(y-((pts[i+1]?.[1]??y)-b)/6,b,y);
      return s+` C${a+d},${c} ${x-d},${e} ${x},${y}`;
    },'');
  }
  function series(p,k,hours,n){
    const [mean,amp]=conf[k], idx=Sim.ponds.indexOf(p);
    const phase=idx*.84+Object.keys(conf).indexOf(k)*1.76+(hours===1?2:hours===168?4:0);
    const now=Date.now(), h=history.get(p.id)||[];
    const incidents=Sim.alerts.filter(a=>a.pondId===p.id&&a.key===k);
    return Array.from({length:n+1},(_,i)=>{
      const f=i/n, x=f*24, t=now-(1-f)*(hours?hours*3600000:60000);
      let v=mean+amp*(Math.sin(x*.62+phase-1)*.71+Math.sin(x*1.21+phase)*.32+Math.cos(x*2.62+phase)*.17+Math.sin(x*4.77+phase)*.08+Math.sin(x*.29+phase)*.41);
      const event=incidents.find(a=>a.at<=t&&(!a.resolvedAt||a.resolvedAt>t));
      if(event) v=event.value;
      if(h.length&&t>=h[0].t) v=h.findLast(pt=>pt.t<=t)?.[k]??v;
      if(i===n) v=p.metrics[k];
      return {t,v:+val(k,v)};
    });
  }
  function spark(p,k,color){
    const id='mini-'+k, vs=series(p,k,24,26).map(o=>o.v);
    const min=Math.min(...vs), span=Math.max(...vs)-min||1;
    const d=line(vs.map((v,i)=>[i*4,29-(v-min)/span*24]));
    return `<svg class="spark" viewBox="0 0 104 40" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".25"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>
      <path d="${d} V40H0Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="1.65" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function chart(p,k,hours){
    data=series(p,k,hours,48);
    const [name,u,,c]=metrics[k], [,,min,max,step,limit]=conf[k];
    const span=max-min, height=180, y=v=>height-(v-min)/span*height;
    const d=line(data.map(({v},i)=>[i*15,y(v)]));
    const labels = Array.from({length:6},(_,i)=>+(min+i*step).toFixed(2));
    const xlabels=data.map(({t},i)=>({label:hours===168?md(t):time(t,hours===0),i})).filter(a=>a.i%8===0);
    return `<div class="plot" style="--m:${c}">
      <div class="units">${name}${u?' ('+u+')':''}</div>
      <div class="graph" tabindex="0" aria-label="${p.id} ${name}趋势，当前 ${reading(k,p.metrics[k])}，方向键切换采样点">
        ${labels.map(v=>`<span class="gridline" style="top:${y(v)/height*100}%"><b>${v}</b></span>`).join('')}
        ${xlabels.map(({label,i})=>`<span class="xtick x${i}" style="left:${i/48*100}%">${label}</span>`).join('')}
        <svg viewBox="0 0 720 180" preserveAspectRatio="none" aria-hidden="true"><defs>
          <linearGradient id="fill" x1="0" x2="0" y2="1"><stop stop-color="${c}" stop-opacity=".24"/><stop offset="1" stop-color="${c}" stop-opacity=".015"/></linearGradient>
        </defs><path d="${d} V180H0Z" fill="url(#fill)"/><path d="${d}" stroke="${c}" stroke-width="2.5" fill="none" vector-effect="non-scaling-stroke"/></svg>
        ${limit?`<span class="limit" style="top:${y(limit)/height*100}%"><span>${k==='do'?'下限':'上限'} ${limit}</span></span>`:''}
        <i class="lastpoint" style="top:${y(data.at(-1).v)/height*100}%"></i>
        <div class="cursor" hidden><i></i><div></div></div>
      </div></div>`;
  }
  function hover(graph,i){
    const cursor=graph.querySelector('.cursor'), k=ui.metric;
    if(i===null){cursor.hidden=true;return}
    i=Math.max(0,Math.min(i,48));
    const [,,min,max]=conf[k], {t,v}=data[i];
    cursor.hidden=false;
    cursor.dataset.index=i;
    cursor.style.left=i/48*100+'%';
    cursor.querySelector('i').style.top=(max-v)/(max-min)*100+'%';
    const tip=cursor.querySelector('div');
    tip.style.transform=i>23?'translateX(calc(-100% - 12px))':'translateX(12px)';
    tip.innerHTML=`${md(t)} ${time(t,Number(ui.hours)===0)}<br>${metrics[k][0]}　<b>${reading(k,v)}</b>`;
  }
  return {chart,spark,sample,reset,hover};
})();
