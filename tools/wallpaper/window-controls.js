// The two WebViews get an anchor on wake and speed changes. Ordinary
// frames read only a monotonic clock. There is no per-frame IPC.
export function trainTime(link,wake,main){
  let packet,joined='',route='',rate='',lastStop='',adjust=0,at=0;
  let lastLocal,pace=1,current=0,resetting=false,skip=0,skippedAt=-10;
  const disconnect=link?.on('rail',m=>{
    if(!Number.isFinite(m.time)||!Number.isFinite(m.shift)||!Number.isFinite(m.sent))return;
    packet=m;resetting=false;
    skip=Number.isFinite(m.skip)&&m.skip>0&&m.skip<=288?m.skip:0;
    skippedAt=Number.isFinite(m.skippedAt)?m.skippedAt:-10;
    at=performance.now()-Math.max(0,Math.min(1500,Date.now()-m.sent));
    wake();
  });
  function send(command){
    link?.rail?.(command);
  }
  return {
    get slow(){return packet?!!packet.slow:pace!==1;},
    get still(){return joined==='still';},
    remember(key){lastStop=key;},
    advance(stop){
      const delta=stop.left+(joined==='still'?4:-4);
      if(!Number.isFinite(delta)||delta<.08||Math.abs(stop.gate)<3.95)return false;
      send('next,'+Math.round(delta*1000));
      if(!packet){skip=delta;skippedAt=current;adjust+=delta;pace=1;}
      wake();return true;
    },
    toggle(){
      send('pace');
      if(!packet){pace=pace===1?.32:1;}
      wake();
    },
    sample(inputs,settings){
      const moving=!inputs.still;
      const mode=moving?'on':'still';
      if(mode!==joined){joined=mode;send(mode);}
      if(packet){
        const delta=packet.active&&moving?Math.max(0,performance.now()-at)*.001:0;
        current=packet.time+delta*(packet.slow?.32:1);
        if(!resetting)adjust=packet.shift;
      }else{
        current=lastLocal===undefined?inputs.time:current+Math.max(0,inputs.time-lastLocal)*pace;
        lastLocal=inputs.time;
      }
      if(main&&route&&(settings.route!==route||settings.dwell!==rate)){
        const index=settings.route===route?Math.max(0,route.split(',').indexOf(lastStop)):0;
        const cursor=index*Number(settings.dwell||144);
        adjust=cursor-current;skip=0;
        if(packet){resetting=true;send('start,'+Math.round(cursor*1000));}
      }
      route=settings.route;rate=settings.dwell;
      const age=current-skippedAt;
      return {time:current,position:packet||adjust||link?Math.max(0,current+adjust):undefined,
        approach:age>=0&&age<=5?skip:0};
    },
    dispose(){if(joined)send('off');disconnect?.();}
  };
}

export function tableControls(wake,clock){
  const link=window.wallDesk,places=window.gosterOptions?.landmarks||{};
  const el=id=>document.getElementById(id);
  const table=el('trainTools');
  if(!link||!table)return;
  const cup=el('takeTime'),ticket=el('boarding'),shutter=el('camera');
  const print=el('print'),picture=el('photo'),keep=el('savePhoto'),close=el('closePhoto');
  const controller=new AbortController(),signal=controller.signal;
  const listen=(n,key,fn)=>n.addEventListener(key,fn,{signal});
  let view,renderer,stop,blob,negative,locationKey,working=false,timeout,revision=0,upcoming='',slow=false,still=false,until=0,blocked=false;
  const motion={camera:8,cup:8,ticket:8,hover:'',reduced:false};
  const pressed={camera:-8000,cup:-8000,ticket:-8000};
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const live=()=>document.body.dataset.table==='live'&&!reduce.matches&&!clock.still;
  const press=key=>{
    const now=performance.now();
    // A second tap can change speed straight away. Finish the cup's
    // current arc instead of popping it back to its starting point.
    if(key!=='cup'||now-pressed.cup>=1200)pressed[key]=now;
    wake();
  };
  let developing;
  function setArea(){
    const active=print.hidden?[cup,ticket,shutter]:[keep,close];
    if(print.hidden)for(const key of ['guest','remark']){const node=el(key);if(node&&!node.hidden)active.push(node);}
    const zones=[];
    for(const control of active){
      const r=control.getBoundingClientRect();
      const x=Math.max(0,Math.floor(r.x)),y=Math.max(0,Math.floor(r.y));
      const w=Math.min(innerWidth,Math.ceil(r.right))-x,h=Math.min(innerHeight,Math.ceil(r.bottom))-y;
      if(w>0&&h>0)zones.push([x,y,w,h].join(','));
    }
    link.area(zones.join(';'));
  }
  const sizes=new ResizeObserver(setArea);
  for(const node of [cup,ticket,shutter,print])sizes.observe(node);
  listen(window,'resize',setArea);
  function clear(){
    ++revision;
    clearTimeout(developing);working=false;
    clearTimeout(timeout);
    print.hidden=true;keep.disabled=false;keep.textContent='Save photo';
    print.classList.remove('ready');
    picture.removeAttribute('src');table.classList.remove('printing');
    if(blob)URL.revokeObjectURL(blob);
    blob=negative=undefined;setArea();
  }
  function retreat(ms=14000){
    clearTimeout(timeout);
    timeout=setTimeout(()=>{
      if(print.querySelector('[data-hot],:hover')||working)retreat(4200);
      else clear();
    },ms);
  }
  function title(node,text){
    node.setAttribute('aria-label',text);
    node.querySelector('span').textContent=text;
  }
  function animate(node,motion){
    if(reduce.matches||live())return;
    node.getAnimations().forEach(a=>a.cancel());
    node.animate(motion,{duration:690,easing:'cubic-bezier(.17,.71,.2,1)'});
  }
  listen(cup,'click',()=>{
    if(motion.suppress==='cup')return;
    if(!print.hidden||!stop)return;
    if(clock.still){link.preferences('wide');return;}
    press('cup');clock.toggle();until=performance.now()+4200;
    animate(cup.querySelector('i'),[{opacity:0,transform:'scale(.32)'},{opacity:.87,transform:'scale(.96)'},{opacity:0,transform:'scale(1.2)'}]);
  });
  listen(ticket,'click',()=>{
    if(motion.suppress==='ticket')return;
    if(!print.hidden||!stop||blocked)return;
    if(stop.next===stop.key){link.preferences('wide');return;}
    if(clock.advance(stop)){
      press('ticket');
      animate(ticket.querySelector('i'),[{opacity:0,transform:'scale(2.3)'},{opacity:.96,transform:'scale(.95)',offset:.24},{opacity:0,transform:'scale(1)'}]);
    }
  });
  listen(shutter,'click',()=>{
    if(motion.suppress==='camera')return;
    if(working||!print.hidden||!view||!stop)return;
    const name=places[stop.key]||'Observation car';
    const exposure=stop.key;
    const n=++revision;
    working=true;press('camera');
    animate(shutter.querySelector('i'),[{opacity:.06,transform:'scale(1.2)'},{opacity:.96,transform:'scale(.62)'},{opacity:0,transform:'scale(.06)'}]);
    try{
      const film=view.photograph(renderer);
      film.toBlob(image=>{
        if(signal.aborted||n!==revision)return;
        if(!image){working=false;title(shutter,'Try the camera again');return;}
        const display=()=>{
          if(signal.aborted||n!==revision)return;
          working=false;
          negative=image;locationKey=exposure;blob=URL.createObjectURL(image);
          picture.src=blob;
          el('photoLocation').textContent=name;
          el('photoDate').textContent=new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
          print.hidden=false;table.classList.add('printing');setArea();
          if(reduce.matches)print.classList.add('ready');
          retreat();
        };
        // Freeze the scene on the actual press. Show it as the shutter
        // closes, even if JPEG encoding finishes earlier on a fast GPU.
        const after=live()?pressed.camera+995-performance.now():0;
        if(after>0)developing=setTimeout(display,after);
        else display();
      },'image/jpeg',.968);
    }catch{working=false;title(shutter,'Try the camera again');}
  });
  listen(print,'animationend',()=>{if(!print.hidden){print.classList.add('ready');setArea();}});
  listen(close,'click',clear);
  listen(keep,'click',async()=>{
    if(!blob||!negative||working||keep.disabled)return;
    keep.disabled=true;working=true;
    const n=revision;
    keep.textContent='Saving…';
    try{
      const data=negative;
      const jpeg=await new Promise((ok,fail)=>{
        const reader=new FileReader();
        reader.onload=()=>ok(reader.result.split(',')[1]);
        reader.onerror=()=>fail(Error('Read failed'));
        reader.readAsDataURL(data);
      });
      if(signal.aborted||n!==revision)return;
      await link.print(jpeg,locationKey);
      if(n===revision){keep.textContent='Saved in Pictures';retreat(3000);}
    }catch{
      if(n===revision){keep.textContent='Retry save';keep.disabled=false;}
    }finally{working=false;setArea();}
  });
  const hide=link.on('quiet',mode=>{if(mode&&(working||!print.hidden))clear();});
  table.hidden=false;setArea();
  return {
    motion,signal,setArea,
    update(outside,r,here){
      const now=performance.now();
      motion.reduced=reduce.matches;
      motion.camera=(now-pressed.camera)/1000;
      motion.cup=(now-pressed.cup)/1000;
      motion.ticket=(now-pressed.ticket)/1000;
      const hot='[data-hot],:hover,:focus-visible';
      motion.hover=!print.hidden?'':shutter.matches(hot)?'camera':cup.matches(hot)?'cup':ticket.matches(hot)?'ticket':'';
      stop=here;view=outside;renderer=r;
      if(upcoming!==stop.next||blocked!==(Math.abs(stop.gate)<4)){
        blocked=Math.abs(stop.gate)<4;upcoming=stop.next;
        title(ticket,blocked?'Passing through':stop.next===stop.key?'Choose a route':'Next · '+(places[stop.next]||'Next stop'));
        ticket.setAttribute('aria-disabled',String(blocked));
      }
      if(slow!==clock.slow||still!==clock.still){
        still=clock.still;slow=clock.slow;cup.setAttribute('aria-pressed',String(slow));
        title(cup,still?'Change trip speed':slow?'Return to full speed':'Slow the ride');
      }
      return Math.max(0,(until-now)/4200);
    },
    dispose(){
      hide?.();controller.abort();sizes.disconnect();clear();table.hidden=true;link.area('');
    }
  };
}
