// Wallpaper Engine provides optional, read-only media events. No account,
// saved state, browser session, loopback server, game or network access.
(() => {
  'use strict';
  const byId=id=>document.getElementById(id);
  const rooms={kowloon:'#a9f8ff',north:'#a2ffe8',reading:'#ffcf96',cirrus:'#ffe0d8',dossier:'#fff2b0',punchline:'#ffdc9c'};
  let scene,room='kowloon',still=false,paused=false,limit=20,showClock=true,clock24=false,showMedia=false;
  let supports=true,title='',artist='',playing=false,stopped=false,position=0,duration=0,readAt=0;
  function time(){
    const t=new Date(),hour=t.getHours(),pad=n=>String(n).padStart(2,'0');
    const value=(clock24?pad(hour):(hour%12||12))+':'+pad(t.getMinutes());
    byId('clock').hidden=!showClock;
    byId('ampm').textContent=clock24?'':hour>=12?'PM':'AM';
    if(byId('time').textContent!==value){
      byId('time').textContent=value;
      byId('date').textContent=t.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
    }
  }
  const current=()=>Math.max(0,position+(playing?(performance.now()-readAt)/1000:0));
  function present(){
    if(paused)return;
    time();
    const on=Boolean(showMedia&&supports&&!stopped&&title);
    byId('media').hidden=!on;
    if(byId('track').textContent!==(on?title:''))byId('track').textContent=on?title:'';
    if(byId('artist').textContent!==(on?artist:''))byId('artist').textContent=on?artist:'';
    byId('artist').hidden=!artist;
    byId('line').hidden=!duration;
    const ratio=on&&duration?Math.min(1,current()/duration):0;
    byId('line').firstElementChild.style.transform='scaleX('+ratio+')';
    scene?.sync(on?title:'',on&&playing,ratio);
  }
  function refresh(){
    document.documentElement.style.setProperty('--ice',rooms[room]);
    scene?.busy(paused);scene?.still(still);scene?.fps(limit);
    if(scene&&byId('deck').dataset.room!==room)scene.background(room);
    present();
  }
  window.wallpaperPropertyListener={
    applyUserProperties(p){
      const key=p.room?.value;
      if(Object.hasOwn(rooms,key))room=key;
      if(p.motion)still=p.motion.value===false;
      if(p.clock)showClock=p.clock.value===true;
      if(p.clock24)clock24=p.clock24.value===true;
      if(p.showmedia)showMedia=p.showmedia.value===true;
      refresh();
    },
    applyGeneralProperties(p){if(p.fps){limit=p.fps;scene?.fps(limit);}},
    setPaused(value){paused=Boolean(value);scene?.busy(paused);if(!paused)present();},
  };
  window.wallpaperRegisterMediaStatusListener?.(e=>{
    supports=!!e.enabled;
    if(!supports){title=artist='';playing=false;duration=position=0;}
    present();
  });
  window.wallpaperRegisterMediaPropertiesListener?.(e=>{
    if(!supports)return;
    if(e.title!==title){duration=position=0;readAt=performance.now();}
    title=String(e.title||'').slice(0,240);artist=String(e.artist||'').slice(0,180);present();
  });
  window.wallpaperRegisterMediaPlaybackListener?.(e=>{
    if(!supports)return;
    position=current();readAt=performance.now();
    playing=e.state===1;stopped=e.state===0;
    if(stopped){title=artist='';duration=position=0;}
    present();
  });
  window.wallpaperRegisterMediaTimelineListener?.(e=>{
    if(!supports)return;
    position=Math.max(0,Number(e.position)||0);duration=Math.max(0,Number(e.duration)||0);
    readAt=performance.now();present();
  });
  const failed=()=>{document.body.classList.add('fallback');};
  window.gosterScene.then(({mount})=>{
    scene=mount(byId('deck'),{room,wallpaper:true,failed});refresh();
  }).catch(failed);
  setInterval(present,1000);present();
})();
