// Wallpaper Engine provides optional, read-only media events. No account,
// saved state, browser session, loopback server, game or network access.
(() => {
  'use strict';
  const byId=id=>document.getElementById(id);
  const rooms={kowloon:'#ffc890',north:'#dae6ac',reading:'#ffcf96',cirrus:'#ffddb3',dossier:'#fff2b0',punchline:'#ffdc9c'};
  const names={kowloon:'Kowloon',north:'Northern Lights',reading:'After Hours',cirrus:'Cloud Nine',dossier:'Case Files',punchline:'Laugh Track'};
  const orientation=matchMedia('(max-aspect-ratio:1/1)');
  const media=window.wallpaperMediaIntegration||{PLAYBACK_PLAYING:1,PLAYBACK_STOPPED:0};
  let layout='auto',calendar=true,offset=0,dayKey='',shown='';
  let scene,room='reading',still=false,paused=false,limit=60,showClock=true,clock24=false,showMedia=false;
  let supports=true,title='',artist='',playing=false,stopped=false,position=0,duration=0,readAt=0;
  function month(t){
    const key=[t.getFullYear(),t.getMonth(),t.getDate(),offset].join('-');
    if(dayKey===key)return;
    dayKey=key;
    const first=new Date(t.getFullYear(),t.getMonth()+offset,1,12);
    const count=new Date(first.getFullYear(),first.getMonth()+1,0,12).getDate();
    const year=document.createElement('small');year.textContent=first.getFullYear();
    byId('month').replaceChildren(first.toLocaleString('en-US',{month:'long'}),year);
    const days=byId('days');
    days.replaceChildren();
    for(const d of ['MO','TU','WE','TH','FR','SA','SU']){
      const b=document.createElement('span');b.textContent=d;b.className='name';days.append(b);
    }
    for(let day=1;day<=count;day++){
      const b=document.createElement('span');b.textContent=day;
      if(day===1)b.style.gridColumnStart=String((first.getDay()+6)%7+1);
      if(offset===0&&day===t.getDate())b.setAttribute('aria-current','date');
      days.append(b);
    }
  }
  function time(){
    const t=new Date(),hour=t.getHours(),pad=n=>String(n).padStart(2,'0');
    const value=(clock24?pad(hour):(hour%12||12))+':'+pad(t.getMinutes());
    byId('clock').hidden=!showClock||!['deck','classic'].includes(shown);
    byId('calendar').hidden=!calendar||shown!=='vinyl';
    if(!byId('calendar').hidden)month(t);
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
    const on=Boolean(shown!=='room'&&showMedia&&supports&&!stopped&&title);
    byId('media').hidden=!on;
    if(byId('track').textContent!==(on?title:''))byId('track').textContent=on?title:'';
    if(byId('artist').textContent!==(on?artist:''))byId('artist').textContent=on?artist:'';
    byId('artist').hidden=!artist;
    byId('line').hidden=!duration;
    const ratio=on&&duration?Math.min(1,current()/duration):0;
    byId('line').firstElementChild.style.transform='scaleX('+ratio+')';
    // The motor can turn without displaying anyone's track name.
    scene?.sync(on?title:'',supports&&!stopped&&playing,ratio,on?artist:'',on?duration:0);
  }
  function refresh(){
    shown=layout==='auto'?(orientation.matches?'vinyl':'classic'):layout;
    document.body.dataset.side=shown;
    byId('side').textContent=shown==='vinyl'?'SIDE B':shown==='classic'?'CLASSIC':'SIDE A';
    byId('touch').hidden=shown==='classic'||document.body.classList.contains('fallback');
    byId('touch').setAttribute('aria-label',shown==='vinyl'?'Spin the record':'Turn the cassette over');
    byId('mode').textContent=shown==='classic'?'Tape deck':shown==='deck'?'Turntable':'Classic';
    byId('room').querySelector('span').textContent=names[room];
    document.documentElement.style.setProperty('--ice',rooms[room]);
    scene?.instrument(shown);
    scene?.busy(paused);scene?.still(still);scene?.fps(limit);
    if(scene&&byId('deck').dataset.room!==room)scene.background(room);
    present();
  }
  orientation.addEventListener('change',refresh);
  byId('touch').onclick=()=>scene?.flip();
  byId('mode').onclick=()=>{layout=shown==='classic'?'deck':shown==='deck'?'vinyl':'classic';refresh();};
  byId('format').onclick=()=>{clock24=!clock24;time();};
  byId('room').onclick=()=>{
    const list=Object.keys(rooms);
    room=list[(list.indexOf(room)+1)%list.length];refresh();
  };
  byId('prev').onclick=()=>{offset=Math.max(-120,offset-1);time();};
  byId('next').onclick=()=>{offset=Math.min(120,offset+1);time();};
  byId('month').onclick=()=>{offset=0;time();};
  window.wallpaperPropertyListener={
    applyUserProperties(p){
      const key=p.room?.value;
      if(Object.hasOwn(rooms,key))room=key;
      if(['auto','deck','classic','vinyl','room'].includes(p.layout?.value))layout=p.layout.value;
      if(p.calendar)calendar=p.calendar.value===true;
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
    playing=e.state===media.PLAYBACK_PLAYING;stopped=e.state===media.PLAYBACK_STOPPED;
    if(stopped){title=artist='';duration=position=0;}
    present();
  });
  window.wallpaperRegisterMediaTimelineListener?.(e=>{
    if(!supports)return;
    position=Math.max(0,Number(e.position)||0);duration=Math.max(0,Number(e.duration)||0);
    readAt=performance.now();present();
  });
  const failed=()=>{document.body.classList.add('fallback');byId('touch').hidden=true;};
  function playerAction(action,key){
    if(action==='room'&&Object.hasOwn(rooms,key))room=key;
    if(action==='instrument')layout=key;
    refresh();
  }
  window.gosterScene.then(({mount})=>{
    scene=mount(byId('deck'),{room,wallpaper:true,playerAction,failed});refresh();
  }).catch(failed);
  setInterval(present,1000);refresh();
})();
