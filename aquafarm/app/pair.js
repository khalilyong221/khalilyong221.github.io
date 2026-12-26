/* Manual, single-use signaling. No remote signaling endpoints, STUN or TURN. */
window.PondPair = (() => {
  'use strict';
  const maxBytes=2*1024*1024, chunk=15000;
  const encode=s=>btoa(s).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  const decode=s=>atob(s.replaceAll('-','+').replaceAll('_','/'));
  const id=()=>encode(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12))));
  const check=(condition,reason='口令格式不正确，请复制完整的配对内容。')=>{
    if(!condition)throw new Error(reason);
  };
  const integer=(v,max)=>/^[1-9]\d{0,9}$/.test(v)&&Number(v)<=max;
  const local=host=>{
    if(/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.local$/i.test(host))return true;
    if(/^(?:f[cd]|fe[89ab])[a-f0-9:]{1,37}$/i.test(host)){
      try{return !!new URL('http://['+host+']/').hostname}catch{return false}
    }
    const parts=host.split('.');
    if(parts.length!==4||!parts.every(v=>/^(?:0|[1-9]\d{0,2})$/.test(v)&&Number(v)<=255))return false;
    const [a,b]=parts.map(Number);
    return a===10||a===127||a===192&&b===168||a===172&&b>=16&&b<=31||a===169&&b===254;
  };

  // Only exchange the parameters needed for one data channel. Never load pasted URLs or accept arbitrary SDP.
  function pack(description,session){
    const lines=description.sdp.split(/\r?\n/);
    const field=name=>lines.find(s=>s.startsWith('a='+name+':'))?.slice(name.length+3);
    const candidates=[];
    for(const line of lines.filter(l=>l.startsWith('a=candidate:'))){
      const [,component,transport,priority,address,port,typ,kind]=line.split(' ');
      if(transport.toLowerCase()!=='udp'||component!=='1'||typ!=='typ'||kind!=='host'||!local(address))continue;
      candidates.push([encode(address),port,priority].join('~'));
      if(candidates.length===8)break;
    }
    check(candidates.length,'没有可用的局域网地址。请连接同一 Wi-Fi，再用正常浏览窗口重试。');
    const fp=field('fingerprint')?.match(/^sha-256 ((?:[\dA-F]{2}:){31}[\dA-F]{2})$/i);
    check(fp,'当前浏览器无法生成配对码，请换用较新版本的浏览器。');
    const fingerprint=encode(String.fromCharCode(...fp[1].split(':').map(v=>parseInt(v,16))));
    return [description.type==='offer'?'AQ1H':'AQ1G',session,encode(field('ice-ufrag')),encode(field('ice-pwd')),
      fingerprint,field('setup'),field('mid'),field('sctp-port'),field('max-message-size')||'65536',...candidates].join('.');
  }
  function unpack(input,answer,expected){
    check(typeof input==='string'&&input.length<=4096);
    const code=input.trim().split('#pair=').at(-1);
    check(code.length<=2048&&/^[A-Za-z0-9_.~-]+$/.test(code));
    const [prefix,session,user,pass,fp,setup,mid,sctp,maximum,...list]=code.split('.');
    check(prefix===(answer?'AQ1G':'AQ1H'),answer?'请粘贴养殖户端的回传码。':'请粘贴管理端生成的配对链接。');
    check(/^[A-Za-z0-9_-]{16}$/.test(session)&&list.length>0&&list.length<=8);
    if(answer)check(session===expected,'回传码与本次邀请不符，请使用当前二维码重新配对。');
    const u=decode(user),pwd=decode(pass),fingerprint=decode(fp);
    check(/^[a-zA-Z0-9+/]{4,256}$/.test(u)&&/^[a-zA-Z0-9+/]{22,256}$/.test(pwd)&&fingerprint.length===32);
    check(answer?['active','passive'].includes(setup):setup==='actpass');
    check(/^[a-zA-Z0-9_-]{1,16}$/.test(mid)&&integer(sctp,65535)&&integer(maximum,4294967295)&&Number(maximum)>=16384);
    const hosts=list.map((entry,i)=>{
      const parts=entry.split('~'),[ip,port,priority]=parts;
      check(parts.length===3&&integer(port,65535)&&Number(port)>1023&&integer(priority,2147483647));
      const addr=decode(ip);
      check(local(addr));
      return 'a=candidate:'+(i+1)+' 1 udp '+priority+' '+addr+' '+port+' typ host';
    });
    const sha=[...fingerprint].map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join(':').toUpperCase();
    const sdp=['v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE '+mid,
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
      'a=ice-ufrag:'+u,'a=ice-pwd:'+pwd,'a=fingerprint:sha-256 '+sha,'a=setup:'+setup,
      'a=mid:'+mid,'a=sctp-port:'+sctp,'a=max-message-size:'+maximum,...hosts,'a=end-of-candidates',''].join('\r\n');
    return {session,description:{type:answer?'answer':'offer',sdp}};
  }
  let cfg,host,dialog,pc,channel,online=false,session,expires,disconnectTimer,stream,scanTimer,scanVersion=0;
  const el=name=>dialog.querySelector('#pair-'+name);
  const text=(name,value)=>{el(name).textContent=value};
  const visible=(name,show)=>{el(name).hidden=!show};
  const notify=state=>cfg.onStatus?.(state);
  function dispose(){
    stopCamera();
    clearTimeout(expires);clearTimeout(disconnectTimer);
    const old=pc,oldChannel=channel,wasOnline=online;
    pc=channel=null;online=false;
    if(oldChannel?.readyState==='open')oldChannel.close();
    old?.close();
    if(wasOnline)notify('disconnected');
  }
  function end(reason){
    dispose();
    view('ended');
    text('error',reason);
  }
  function timeout(ms,reason){
    clearTimeout(expires);
    expires=setTimeout(()=>end(reason),ms);
  }
  function connect(openChannel){
    const current=pc;
    channel=openChannel;
    channel.binaryType='arraybuffer';
    channel.onopen=()=>{
      if(current!==pc||online)return;
      clearTimeout(expires);
      online=true;stopCamera();view('live');dialog.close();
      notify('connected');
    };
    channel.onclose=channel.onerror=()=>{if(current===pc)end('配对已断开，可重新发起。')};
    const parts=[];
    let size=0;
    channel.onmessage=e=>{
      if(current!==pc)return;
      let object;
      try{
        const data=new Uint8Array(e.data);
        check(e.data instanceof ArrayBuffer&&data.length>1&&data.length<=chunk+1&&(data[0]===0||data[0]===1));
        size+=data.length-1;
        check(size<=maxBytes&&parts.length<=Math.ceil(maxBytes/chunk));
        parts.push(data.subarray(1));
        if(!data[0])return;
        const bytes=new Uint8Array(size);
        let i=0;
        for(const part of parts){bytes.set(part,i);i+=part.length}
        parts.length=size=0;
        object=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes),(k,v)=>{
          check(!['__proto__','constructor','prototype'].includes(k));
          return v;
        });
        check(object&&typeof object==='object'&&!Array.isArray(object));
      }catch{end('数据格式不符，连接已关闭。');return}
      cfg.onMessage?.(object);
    };
    if(channel.readyState==='open')channel.onopen();
  }
  function send(object){
    if(!online||channel?.readyState!=='open'||!object||typeof object!=='object'||Array.isArray(object))return false;
    let data;
    try{data=new TextEncoder().encode(JSON.stringify(object))}catch{return false}
    if(!data.length||data.length>maxBytes||channel.bufferedAmount+data.length>4*maxBytes)return false;
    try{
      for(let i=0;i<data.length;i+=chunk){
        const piece=data.subarray(i,i+chunk),frame=new Uint8Array(piece.length+1);
        frame[0]=+(i+chunk>=data.length);frame.set(piece,1);
        channel.send(frame);
      }
      return true;
    }catch{end('发送失败，请检查连接并重新配对。');return false}
  }
  function create(){
    check(window.RTCPeerConnection,'当前浏览器不支持 WebRTC，请换用 Chrome、Safari 或 Edge。');
    const current=pc=new RTCPeerConnection({iceServers:[],iceCandidatePoolSize:0});
    current.onconnectionstatechange=()=>{
      if(current!==pc)return;
      clearTimeout(disconnectTimer);
      if(['failed','closed'].includes(pc.connectionState))end('两端未能连通。请检查是否处于同一网络，且允许设备互访。');
      else if(pc.connectionState==='disconnected')disconnectTimer=setTimeout(()=>end('网络中断，请重新配对。'),8000);
    };
    if(host)connect(current.createDataChannel('pond-v1',{ordered:true}));
    else current.ondatachannel=e=>{
      if(current!==pc)return;
      if(channel||e.channel.label!=='pond-v1'){end('对端协议不符。');return}
      connect(e.channel);
    };
    return current;
  }
  async function gather(current,description){
    await current.setLocalDescription(description);
    if(current.iceGatheringState!=='complete')await new Promise(resolve=>{
      const finish=()=>{clearTimeout(timer);current.onicegatheringstatechange=null;resolve()};
      const timer=setTimeout(finish,4000);
      current.onicegatheringstatechange=()=>{if(current.iceGatheringState==='complete')finish()};
    });
    if(pc!==current)return;
    const code=pack(current.localDescription,session);
    let out=code;
    if(host&&cfg.guestUrl){
      const url=new URL(cfg.guestUrl,location.href);
      if(['https:','http:'].includes(url.protocol)&&!url.username&&!url.password){
        url.hash='pair='+code;out=url.href;
      }
    }
    view('share');
    el('out').value=out;
    draw(out);
    timeout(5*60*1000,'本次配对已过期，请重新生成邀请。');
  }
  function errorMessage(e){
    return e?.constructor===Error?e.message:'无法处理配对信息，请核对完整口令并检查局域网连接。';
  }
  async function start(){
    dispose();view(host?'loading':'input');
    if(!host)return;
    let current;
    try{
      session=id();current=create();
      await gather(current,await current.createOffer());
    }catch(e){if(!current||pc===current)end(errorMessage(e))}
  }
  async function confirm(){
    let remote;
    try{remote=unpack(el('in').value,host,session)}
    catch(e){text('error',errorMessage(e));return}
    stopCamera();
    let current;
    try{
      view(host?'waiting':'loading');
      session=remote.session;
      current=host?pc:create();
      await current.setRemoteDescription(remote.description);
      if(pc!==current)return;
      if(host){
        if(!online)timeout(25000,'连接超时。请确认两端在同一网络，且 Wi-Fi 允许设备互访。');
      }else await gather(current,await current.createAnswer());
    }catch(e){if(!current||pc===current)end(errorMessage(e))}
  }

  function draw(value){
    const canvas=el('qr');
    try{
      const qr=window.qrcode(0,'M');
      qr.addData(value,'Byte');qr.make();
      const n=qr.getModuleCount(),side=(n+8)*7;
      canvas.width=canvas.height=side;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,side,side);ctx.fillStyle='#0b203e';
      for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))ctx.fillRect((c+4)*7,(r+4)*7,7,7);
      visible('qr',true);
    }catch{visible('qr',false);text('error','二维码不可用，请使用文本口令。')}
  }
  async function copy(){
    try{
      await navigator.clipboard.writeText(el('out').value);
      text('copy','已复制');
    }catch{
      el('out').focus();el('out').select();
      text('error','口令已选中，请手动复制。');
    }
  }
  function stopCamera(){
    ++scanVersion;clearTimeout(scanTimer);
    stream?.getTracks().forEach(t=>t.stop());stream=null;
    if(dialog){el('video').srcObject=null;visible('video',false);text('scan','扫码识别')}
  }
  async function scan(){
    if(stream){stopCamera();return}
    text('error','');
    if(!navigator.mediaDevices?.getUserMedia||!window.jsQR){
      text('error','此浏览器或地址不支持摄像头，请粘贴对方的口令。');return;
    }
    const version=++scanVersion,video=el('video');
    try{
      const camera=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:host?'user':'environment'},width:{ideal:1280}}});
      if(version!==scanVersion){camera.getTracks().forEach(t=>t.stop());return}
      stream=camera;video.srcObject=stream;visible('video',true);text('scan','停止扫码');
      await video.play();
      if(version!==scanVersion)return;
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
      const until=Date.now()+60000;
      const frame=()=>{
        if(version!==scanVersion)return;
        if(Date.now()>until){stopCamera();text('error','识别超时，可重新扫码或粘贴口令。');return}
        if(video.readyState>=2&&video.videoWidth){
          const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
          const w=canvas.width=Math.floor(video.videoWidth*scale),h=canvas.height=Math.floor(video.videoHeight*scale);
          ctx.drawImage(video,0,0,w,h);
          const result=window.jsQR(ctx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'});
          if(result){
            stopCamera();
            try{
              unpack(result.data,host,session);
              el('in').value=result.data;
              text('error','已识别，请确认来自可信设备后继续。');el('confirm').focus();
            }catch(e){text('error',errorMessage(e))}
            return;
          }
        }
        scanTimer=setTimeout(frame,230);
      };
      frame();
    }catch{
      if(version===scanVersion){stopCamera();text('error','未能打开摄像头，请粘贴口令继续。')}
    }
  }
  function view(state){
    const share=state==='share',input=state==='input'||(host&&share),live=state==='live';
    dialog.dataset.state=state;
    el('in').value=el('out').value='';text('error','');
    text('title',live?'跨设备已连接':'跨设备配对');
    text('intro',{
      loading:'正在收集本机局域网地址…',
      input:'请粘贴或扫描管理端的配对链接，确认后生成回传码。',
      share:host?'① 用手机相机扫码打开养殖户端，或将下方链接复制给对方。':'请让管理端扫描下方回传码，或将文本复制给对方。等待管理端确认。',
      waiting:'正在建立两端的直接连接，请保持两个页面打开。',
      ended:'配对未完成。请让管理端重新生成配对码。',
      live:'当前已连接'+(host?'养殖户端':'管理端')+'，两端可同步本次演示。'
    }[state]);
    text('copy',host?'复制邀请':'复制回传码');
    text('prompt',host?'② 粘贴或扫描养殖户端的回传码':'管理端配对链接');
    text('confirm',host?'确认连接':'确认并生成回传码');
    text('restart',host?'重新生成':'重新配对');
    visible('share',share);visible('input',input);visible('disconnect',live);
    visible('confirm',input);visible('restart',['share','ended','waiting'].includes(state));
    visible('local',host&&share&&(['localhost','127.0.0.1','[::1]'].includes(location.hostname)||location.protocol==='file:'));
  }
  function open(){
    if(!dialog.open)dialog.showModal();
    if(online)view('live');
    else if(!pc)start();
  }
  function close(){
    dispose();dialog?.close();
  }
  function receiveInvite(){
    if(!cfg||host||!location.hash.startsWith('#pair='))return;
    const input=location.hash.slice(6);
    try{history.replaceState(history.state,'',location.pathname+location.search)}catch{}
    if(online)return;
    open();
    if(pc){text('error','当前正在配对，如需切换邀请请先重新配对。');return}
    if(input.length&&input.length<=2048)el('in').value=input;
    else text('error','无效的配对口令，请重新获取。');
  }
  function init(config){
    if(dialog){close();dialog.remove()}
    cfg=config;host=cfg.role==='host';
    dialog=document.createElement('dialog');
    dialog.id='pair-dialog';dialog.setAttribute('aria-labelledby','pair-title');
    dialog.innerHTML=`
      <div class="pair-top"><h2 id="pair-title">跨设备配对</h2><button type="button" id="pair-hide" aria-label="收起配对窗口">×</button></div>
      <div class="pair-body">
        <p class="pair-note">仅与同一网络下的可信设备配对。双方将共享模拟台账和控制数据，连接期间请保持两端页面打开。</p>
        <p id="pair-intro" aria-live="polite"></p>
        <div id="pair-share">
          <canvas id="pair-qr" aria-label="本次配对二维码"></canvas>
          <div class="pair-copy"><textarea id="pair-out" readonly rows="1" aria-label="本机配对信息" spellcheck="false"></textarea><button type="button" id="pair-copy"></button></div>
          <small id="pair-local">本机地址无法在另一台设备直接访问。请在手机上单独打开养殖户端，再粘贴完整口令。</small>
        </div>
        <div id="pair-input">
          <div class="pair-label"><label id="pair-prompt" for="pair-in"></label><button type="button" id="pair-scan">扫码识别</button></div>
          <video id="pair-video" muted playsinline hidden></video>
          <textarea id="pair-in" rows="2" maxlength="4096" spellcheck="false" placeholder="粘贴对方提供的完整内容"></textarea>
        </div>
        <p role="alert" id="pair-error"></p>
        <div class="pair-buttons"><button type="button" id="pair-restart"></button><button type="button" id="pair-confirm"></button><button type="button" id="pair-disconnect">断开连接</button></div>
      </div>`;
    document.body.append(dialog);
    el('hide').onclick=()=>{stopCamera();dialog.close()};
    el('scan').onclick=scan;el('copy').onclick=copy;
    el('confirm').onclick=confirm;el('restart').onclick=start;el('disconnect').onclick=close;
    dialog.addEventListener('close',stopCamera);
    receiveInvite();
  }
  window.addEventListener('hashchange',receiveInvite);
  window.addEventListener('pagehide',close);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera()});
  return {init,open,close,send,get connected(){return online}};
})();
