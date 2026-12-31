// The optional native build has one inherited channel per screen. Portable
// Wallpaper Engine and file builds never attempt to contact any service.
(()=>{
  'use strict';
  const host=location.origin==='https://desktop.goster.invalid'&&window.chrome?.webview;
  if(!host)return;
  const waiting=new Map(),bus=new EventTarget();
  let seq=0,hot=null,held=null,screen,phase='',startX,startY;
  const emit=(type,detail)=>bus.dispatchEvent(new CustomEvent(type,{detail}));
  function request(data){
    if(waiting.size>=16)return Promise.reject(Error('Busy'));
    const n=++seq;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{waiting.delete(n);reject(Error('Unavailable'));},10000);
      waiting.set(n,value=>{
        clearTimeout(timer);waiting.delete(n);
        if(value.error)reject(Error('Unavailable'));else resolve(value.result);
      });
      host.postMessage(JSON.stringify({seq:n,data}));
    });
  }
  // Explorer keeps the desktop mouse. Forward only empty-surface clicks,
  // without focus, key logging, popups or pointer capture outside this view.
  function mouse({x=0,y=0,phase}){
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
  window.wallDesk={
    connected:true,
    request,
    ready:()=>host.postMessage('ready'),
    failed:()=>host.postMessage('failed'),
    on(type,fn){
      bus.addEventListener(type,e=>fn(e.detail));
      if(type==='screen'&&screen)fn(screen);
      if(type==='quiet'&&phase)fn(phase);
    },
  };
  host.addEventListener('message',({data})=>{
    if(!data||typeof data!=='object')return;
    if(data.seq)return waiting.get(data.seq)?.(data);
    if(data.type==='mouse')mouse(data);
    else if(data.type==='quiet'){phase=data.value;emit('quiet',phase);}
    else if(data.type==='screen'){screen=data;emit('screen',data);}
    else if(data.type==='settings')emit('settings',true);
  });
})();
