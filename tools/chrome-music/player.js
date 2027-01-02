// Runs in the isolated world of one selected music site. Never collect
// page URLs, cookies, listening history, searches or other tabs.
(()=>{
  'use strict';
  if(window!==top || globalThis.__gosterMusic)return;
  globalThis.__gosterMusic=true;
  const ytm=location.hostname==='music.youtube.com';
  let port, retry, timer, previous, current, lastSource, recentElement, seen, stale=[];
  const trim=(value,n)=>typeof value==='string'?value.replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g,' ').trim().slice(0,n):'';
  const media=()=>{
    const all=[...document.querySelectorAll('audio, video')].filter(item=>!item.ended && item.readyState>=1 && !item.muted && item.volume>0);
    return all.find(item=>!item.paused && item===recentElement) || all.find(item=>!item.paused) ||
      all.find(item=>item===recentElement) || all[0];
  };
  const buttons={
    'music.youtube.com':['ytmusic-player-bar .previous-button','ytmusic-player-bar .next-button'],
    'www.youtube.com':['.ytp-prev-button','.ytp-next-button'],
    'open.spotify.com':['[data-testid="control-button-skip-back"]','[data-testid="control-button-skip-forward"]'],
    'music.apple.com':['[data-testid="previous-button"],.previous','[data-testid="next-button"],.next'],
    'soundcloud.com':['.playControls__prev','.playControls__next'],
    'listen.tidal.com':['[data-test="previous"]','[data-test="next"]'],
    'tidal.com':['[data-test="previous"]','[data-test="next"]']
  };
  function button(step){
    const sel=buttons[location.hostname]?.[step];
    const b=sel&&document.querySelector(sel);
    return b&&b.getClientRects().length&&!b.hasAttribute('disabled')&&b.getAttribute('aria-disabled')!=='true'?b:null;
  }
  function get(){
    const el=media(), session=navigator.mediaSession;
    if(!el && session?.playbackState!=='playing')return;
    const bar=ytm&&document.querySelector('ytmusic-player-bar');
    const meta=session?.metadata;
    const label=trim(bar?.querySelector?.('.title')?.textContent,180);
    const different=label&&meta?.title&&label!==trim(meta.title,180);
    const title=label||trim(meta?.title,180);
    if(!title)return;
    const by=bar?.querySelector?.('.byline a')?.textContent||bar?.querySelector?.('.byline')?.textContent?.split(' • ')[0];
    const artist=trim((!different&&meta?.artist)||by,130);
    const art=[...(!different&&meta?.artwork||[])].filter(o=>o.src?.startsWith('https://')).sort((a,b)=>(parseInt(b.sizes)||0)-(parseInt(a.sizes)||0));
    const image=bar?.querySelector?.('img.image, .thumbnail-image-wrapper img, img#img');
    const source=[...new Set([...art.map(x=>x.src),image?.currentSrc||image?.src,el?.poster]
      .filter(a=>typeof a==='string'&&a.startsWith('https://')&&a.length<=1800))];
    // Some players update the text first and leave the previous cover
    // mounted for a beat. A known shared album may legitimately reuse it.
    const album=different?'':trim(meta?.album,100);
    if(seen&&seen.title!==title){
      stale=album&&album===seen.album&&!different?[]:seen.urls;
    }
    const images=source.filter(a=>!stale.includes(a));
    if(images.length||!seen)seen={title,album,urls:source};
    const duration=Number.isFinite(el?.duration)?el.duration:0;
    const seconds=Number.isFinite(el?.currentTime)?el.currentTime:0;
    // Source remains in this document. Prevent clicks on a different track
    // even when some apps reuse a title or swap the element in place.
    const identity=[title,artist,el?.currentSrc||'',album].join('\n');
    if(identity!==previous){previous=identity;current=crypto.randomUUID();}
    const id=current;
    return {el,data:{id,title,artist,playing:el?!el.paused:session.playbackState==='playing',
      duration,seconds,toggle:!!el,previous:!!button(0),next:!!button(1),art:images.slice(0,8)}};
  }
  function tell(value){
    if(!port)return;
    try{port.postMessage(value);}catch{}
  }
  function publish(force=false){
    if(!chrome.runtime?.id){clearInterval(timer);clearTimeout(retry);return;}
    const current=get();
    if(!port){
      if(!current?.data.playing||retry)return;
      try{
        const own=port=chrome.runtime.connect({name:'music'});
        own.onDisconnect.addListener(()=>{
          void chrome.runtime.lastError;
          if(port!==own)return;
          port=null;
          retry=setTimeout(()=>{retry=0;publish(true);},3500);
        });
        own.onMessage.addListener(async msg=>{
          if(own!==port)return;
          if(msg.check){publish(true);return;}
          const live=get();
          let ok=false;
          if(live && live.data.id===msg.id){
            try{
              if(msg.command==='toggle'&&live.el){
                if(live.el.paused)await live.el.play();
                else live.el.pause();
                ok=true;
              }else if(msg.command==='previous'||msg.command==='next'){
                const target=button(msg.command==='next'?1:0);
                if(target){target.click();ok=true;}
              }
            }catch{}
          }
          tell({ack:msg.request,ok,id:msg.id});publish(true);
        });
        force=true;
      }catch{return;}
    }
    const data=current?.data;
    const key=data?[data.id,data.playing,data.art].join('\n'):'';
    if(force||lastSource!==key){lastSource=key;tell({state:data||null});}
  }
  function event(e){
    if(e.type==='playing'&&e.target instanceof HTMLMediaElement)recentElement=e.target;
    publish(true);
  }
  for(const k of ['playing','pause','ended','emptied','loadedmetadata','seeked','durationchange','volumechange'])
    document.addEventListener(k,event,true);
  window.addEventListener('pageshow',()=>publish(true));
  window.addEventListener('pagehide',()=>{port?.disconnect();port=null;});
  // Also discover an already playing tab and a metadata-only track change.
  timer=setInterval(()=>publish(false),3000);publish(true);
})();
