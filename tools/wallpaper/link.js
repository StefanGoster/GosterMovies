// The optional native build has one inherited channel per screen. Portable
// Wallpaper Engine and file builds never attempt to contact any service.
(()=>{
  'use strict';
  const host=location.origin==='https://desktop.goster.invalid'&&window.chrome?.webview;
  if(!host)return;
  const waiting=new Map(),bus=new EventTarget();
  let lastRail=null,printer;
  let seq=0,hot=null,held=null,screen,backdropState,phase='',startX,startY;
  const emit=(type,detail)=>bus.dispatchEvent(new CustomEvent(type,{detail}));
  function request(data){
    if(waiting.size>=16)return Promise.reject(Error('Busy'));
    const n=++seq;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{waiting.delete(n);reject(Error('Unavailable'));},data?.op==='background'?33000:10000);
      waiting.set(n,value=>{
        clearTimeout(timer);waiting.delete(n);
        if(value.error)reject(Error('Unavailable'));else resolve(value.result);
      });
      host.postMessage(JSON.stringify({seq:n,data}));
    });
  }
  // Use the same coordinates for a passive desktop hover and a direct
  // gesture on the shaped player surface. Never request system focus.
  function mouse({x=0,y=0,phase,steps=0}){
    if(phase==='wheel'){
      const target=document.elementFromPoint(x,y);
      target?.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,
        clientX:x,clientY:y,deltaMode:1,deltaY:3*Math.min(12,Math.max(-12,steps))}));
      return;
    }
    const exit=phase==='leave'||phase==='cancel';
    const pointed=!exit?document.elementFromPoint(x,y):null;
    const key=pointed?.closest('button,[data-interactive]');
    if(key!==hot){
      hot?.removeAttribute('data-hot');hot=key;
      hot?.setAttribute('data-hot','');
    }
    const fire=(target,name)=>target?.dispatchEvent(new PointerEvent(name,{bubbles:true,button:0,
      pointerType:'mouse',pointerId:1,isPrimary:true,clientX:x,clientY:y,buttons:held?1:0}));
    if(exit){
      fire(held,'pointercancel');held=null;
      fire(document.getElementById('deck'),'pointerleave');return;
    }
    if(phase==='down'){
      held=key||pointed;startX=x;startY=y;fire(held,'pointerdown');return;
    }
    if(phase==='up'){
      const was=held;held=null;fire(was||pointed,'pointerup');
      if(was&&was===key&&Math.hypot(startX-x,startY-y)<11&&!was.disabled)was.click();
      return;
    }
    fire(held||pointed,'pointermove');
  }
  // The dock, the library and the player never compete for a click.
  // Keep the screen area in device pixels, even when the panel resizes.
  let grip='',sent=null;
  function shape(){
    const browser=document.getElementById('browser'),settings=document.getElementById('settings');
    let area=grip;
    if(settings&&!settings.hidden){
      const r=settings.getBoundingClientRect(),x=Math.max(0,Math.floor(r.left)),y=Math.max(0,Math.floor(r.top));
      area=[x,y,Math.min(innerWidth,Math.ceil(r.right))-x,Math.min(innerHeight,Math.ceil(r.bottom))-y].join(',');
    }else if(browser&&!browser.hidden){
      const x=Math.round(innerWidth*.045),y=Math.round(innerHeight*.02);
      area=[x,y,innerWidth-2*x,innerHeight-2*y].join(',');
    }
    if(area!==sent){sent=area;host.postMessage('area:'+area);}
  }
  const observer=new MutationObserver(shape);
  const size=new ResizeObserver(shape);
  for(const el of [document.getElementById('browser'),document.getElementById('settings')]){
    if(!el)continue;
    observer.observe(el,{attributes:true,attributeFilter:['hidden']});size.observe(el);
  }
  window.addEventListener('resize',shape);
  window.wallDesk={
    connected:true,
    get panel(){return screen?.panel===true;},
    get primary(){return !screen?.number;},
    get projection(){return screen&&{relativeHeight:screen.relativeHeight,offsetTop:screen.offsetTop};},
    preferences:page=>host.postMessage('preferences:'+page),
    work:on=>{if(screen?.work)host.postMessage(on?'work:on':'work:off');},
    hero:()=>host.postMessage('hero:open'),
    area:bounds=>{grip=bounds;shape();},
    request,
    decoded:(token,ok)=>host.postMessage('media:'+token+':'+(ok?'1':'0')),
    rail:command=>host.postMessage('rail:'+command),
    print:(jpeg,stop)=>new Promise((resolve,reject)=>{
      if(printer||!/^[a-z]{3,16}$/.test(stop)||typeof jpeg!=='string'||jpeg.length>5600000)return reject(Error('Busy'));
      const id=setTimeout(()=>{printer=null;reject(Error('Save timed out'));},15000);
      printer=ok=>{clearTimeout(id);printer=null;if(ok)resolve();else reject(Error('Cannot save photo'));};
      host.postMessage('print:'+stop+':'+jpeg);
    }),
    ready:()=>host.postMessage('ready'),
    failed:()=>host.postMessage('failed'),
    on(type,fn){
      const listen=e=>fn(e.detail);
      bus.addEventListener(type,listen);
      if(type==='screen'&&screen)fn(screen);
      if(type==='backdropState'&&backdropState)fn(backdropState);
      if(type==='quiet'&&phase)fn(phase);
      if(type==='rail'&&lastRail)fn(lastRail);
      return ()=>bus.removeEventListener(type,listen);
    },
  };
  host.addEventListener('message',({data})=>{
    if(!data||typeof data!=='object')return;
    if(data.seq)return waiting.get(data.seq)?.(data);
    if(data.type==='rail'){lastRail=data;emit('rail',data);}
    else if(data.type==='printed')printer?.(data.ok===true);
    else if(data.type==='mouse')mouse(data);
    else if(data.type==='background')emit('background',data);
    else if(data.type==='backdropState'){backdropState=data.state;emit(data.type,backdropState);}
    else if(data.type==='quiet'){phase=data.value;emit('quiet',phase);}
    else if(data.type==='screen'){screen=data;emit('screen',data);}
    else if(data.type==='work')emit('work',data);
    else if(data.type==='hero')emit('hero',data);
    else if(data.type==='settings')emit('settings',true);
  });
})();
