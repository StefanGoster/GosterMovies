// Display preferences stay on this computer. Cover images, track names
// and library data live in memory only.
(()=>{
  'use strict';
  const byId=id=>document.getElementById(id);
  const link=window.wallDesk;
  const prefs=window.gosterOptions;
  const {rooms,fonts,names}=prefs;
  const colors={reading:'#ffd59b',kowloon:'#ffc290',dossier:'#ffdfa0',north:'#dde5b6',cirrus:'#ffdfba',punchline:'#ffd099'};
  const finishes={reading:'#925c36',kowloon:'#823722',dossier:'#8d7c46',north:'#65704b',cirrus:'#d9ac7a',punchline:'#d5652e'};
  const orientation=matchMedia('(max-aspect-ratio:1/1)');
  const media=window.wallpaperMediaIntegration||{PLAYBACK_PLAYING:1,PLAYBACK_STOPPED:0};
  const defaults={...prefs.defaults,speed:link?'smooth':'engine'};
  let config={...defaults},scene,station,shown='',offset=0,dayKey='',hostRate=60,display=120;
  let hostSleep='',hidden=false,video=false,sleeping=false,ticker,heartbeat,poller,forceStatic=false;
  let supports=true,title='',artist='',playing=false,stopped=false,position=0,duration=0,readAt=0;
  let lastTrack='',art='',activeImage=null,revision=0,mediaBusy=false,pulsing=false;
  let musicState='off',confirmedAt=-Infinity,mediaEpoch=0,retryMedia=false;
  const key=()=>prefs.key(orientation.matches);
  const choices=link?prefs.choices:['engine',...prefs.choices];
  const cycle=(list,current)=>list[(list.indexOf(current)+1)%list.length];
  const clockModes=['12-hour','24-hour','12-hour + seconds','24-hour + seconds','Off'];
  const free=()=>!sleeping&&!document.hidden;
  function load(){if(link)config=prefs.read(orientation.matches);}
  function change(patch){
    Object.assign(config,patch);
    if(link)try{config=prefs.save(orientation.matches,patch);}catch{}
    refresh();
  }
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
  function updateText(id,value){
    const el=byId(id);if(el.textContent!==value)el.textContent=value;
  }
  function time(){
    const t=new Date(),hour=t.getHours(),pad=n=>String(n).padStart(2,'0');
    const value=(config.clock24?pad(hour):(hour%12||12))+':'+pad(t.getMinutes());
    const calendar=config.calendar&&shown==='vinyl';
    byId('clock').hidden=!config.clock||calendar;
    byId('calendar').hidden=!calendar;
    if(calendar)month(t);
    byId('seconds').hidden=!config.seconds;
    updateText('ampm',config.clock24?'':hour>=12?'PM':'AM');
    if(config.seconds)updateText('seconds',pad(t.getSeconds()));
    updateText('time',value);
    updateText('date',t.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}));
  }
  const current=()=>Math.max(0,position+(playing?(performance.now()-readAt)/1000:0));
  function present(){
    if(!free())return;
    time();
    if(link&&lastTrack&&performance.now()-confirmedAt>=8000){
      forgetTrack();musicState='offline';
    }
    const on=!!(config.showmedia&&supports&&!video&&!stopped&&title);
    byId('media').hidden=!on;
    updateText('track',on?title:'');updateText('artist',on?(musicState==='syncing'?'Reconnecting…':artist):'');
    byId('artist').hidden=!artist;byId('line').hidden=!duration;
    const ratio=on&&duration?Math.min(1,current()/duration):0;
    byId('line').firstElementChild.style.transform='scaleX('+ratio+')';
    scene?.sync(on?title:'',!!(on&&playing),ratio,on?artist:'',on?duration:0,link?musicState:'',on?lastTrack:'');
    station?.media(on?title:'',on?artist:'',on?activeImage:null);
  }
  function artwork(data){
    const source=config.showmedia&&typeof data==='string'&&data.length<=5600000&&
      /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/]+=*$/i.test(data)?data:'';
    if(art===source)return;
    art=source;activeImage=null;scene?.sleeve(null,'');
    const ticket=++revision;
    if(!art)return;
    const img=new Image();
    img.onload=()=>{
      if(ticket!==revision||!img.naturalWidth||img.naturalWidth*img.naturalHeight>14400000)return;
      activeImage=img;scene?.sleeve(img,title);present();
    };
    img.onerror=()=>{if(ticket===revision)art='';};
    img.src=source;
  }
  function forgetTrack(){
    lastTrack=title=artist='';playing=false;stopped=true;duration=position=0;
    artwork('');
  }
  function interrupted(unavailable){
    // Windows briefly drops sessions when a tab changes tracks or wakes.
    // Freeze the last confirmed position and forbid controls during the gap.
    if(lastTrack&&performance.now()-confirmedAt<8000){
      position=duration?Math.min(current(),duration):0;
      playing=false;musicState='syncing';
    }else{
      forgetTrack();musicState=unavailable?'offline':'empty';
    }
    present();
  }
  async function listen(refresh=false){
    if(!link||!free()||!config.showmedia)return;
    if(mediaBusy){retryMedia||=refresh;return;}
    mediaBusy=true;
    const epoch=mediaEpoch;
    try{
      const info=await link.request({op:'media',id:lastTrack,needsArt:!art,refresh});
      if(epoch!==mediaEpoch||!free()||!config.showmedia)return;
      const track=info?.track;
      if(!info?.available||!track?.title?.trim()||!track.id){interrupted(!info?.available);return;}
      confirmedAt=performance.now();
      supports=true;stopped=false;playing=!!track.playing;
      musicState=track.caption?'caption':playing?'playing':'paused';
      title=track.title;artist=track.artist||'';
      position=track.seconds||0;duration=track.duration||0;readAt=confirmedAt;
      if(track.id!==lastTrack){lastTrack=track.id;artwork('');}
      if(info.image&&!art)artwork(info.image);
      present();
    }catch{if(epoch===mediaEpoch&&free()&&config.showmedia)interrupted(true);}
    finally{
      mediaBusy=false;
      if(retryMedia){retryMedia=false;listen(true);}
    }
  }
  const backdrop=byId('backdrop');
  let currentClip='',backdropMode='',backgroundAttempt,guest,guestSource,standby;
  const movieView=()=>!!currentClip&&backdropMode!=='scene'&&!orientation.matches;
  function motionState(){
    const paused=sleeping||still();
    if(backdropMode!=='video'||paused)backdrop.pause();
    else if(backdrop.readyState>=2)backdrop.play().catch(()=>{});
    if(guestSource){
      // A suspended page can keep its own timers alive. Detach it while
      // another activity owns this screen and restore from the same source.
      if(paused&&guest){
        if(standby)standby.hidden=false;
        guest.remove();guest=null;
      }
      if(!paused&&!guest)guestSource();
    }
    scene?.busy(sleeping||movieView());
  }
  async function showBackground({mode,id,url,token,plan}){
    backgroundAttempt?.abort();
    const controller=backgroundAttempt=new AbortController(),signal=controller.signal;
    backdrop.onloadeddata=backdrop.onerror=null;
    const hold=mode==='native'&&backdropMode==='video'&&movieView()&&backdrop.readyState>=2&&!sleeping;
    backdrop.pause();
    const clear=()=>{backdrop.hidden=true;backdrop.removeAttribute('src');backdrop.load();};
    if(hold){
      // Retain the existing video element for one handover. No frame is
      // copied, read back or stored while the train prepares its first draw.
      const canvas=byId('deck');
      const release=()=>{
        clearTimeout(timeout);
        canvas.removeEventListener('desk-drawn',release);
        signal.removeEventListener('abort',release);
        delete canvas.dataset.hold;
        backdrop.style.zIndex='';clear();
      };
      const timeout=setTimeout(release,3000);
      backdrop.style.zIndex='5';canvas.dataset.hold='video';
      canvas.addEventListener('desk-drawn',release);
      signal.addEventListener('abort',release,{once:true});
    }else clear();
    guest?.remove();standby?.remove();standby=guest=guestSource=null;
    currentClip=backdropMode='';delete document.body.dataset.video;
    scene?.clearProjection();
    if(mode==='native'){refresh();return;}
    let reported=false;
    const reply=ok=>{if(!signal.aborted&&!reported){reported=true;link.decoded(token,ok);}};
    const commit=()=>{
      if(signal.aborted)return;
      currentClip=id;backdropMode=mode;
      document.body.dataset.video=orientation.matches?'seat':mode==='scene'?'layer':'wide';
      if(window.gosterRide&&!config.passage)change({passage:true});
      else refresh();
      if(movieView())scene?.releaseWide();
      motionState();reply(true);
    };
    const reject=()=>{
      if(signal.aborted)return;
      currentClip=backdropMode='';delete document.body.dataset.video;
      backdrop.hidden=true;guest?.remove();standby?.remove();standby=guest=guestSource=null;
      refresh();
      if(reported)link.decoded(token,false);
      else reply(false);
    };
    if(!/^[0-9a-f]{64}$/.test(id)||!/^[a-f0-9]{32}$/.test(token)||
       url!=='https://loop.goster.invalid/'+token+'/')return reject();
    try{
      if(mode==='scene'){
        await scene.loadProjection(url,plan,signal);
        commit();
      }else if(mode==='web'&&plan?.page){
        if(plan.preview){
          standby=new Image();standby.className='backdrop';standby.alt='';
          standby.src=new URL(plan.preview,url).href;
          backdrop.after(standby);
        }
        guestSource=()=>{
          if(signal.aborted)return;
          const frame=guest=document.createElement('iframe');
          frame.tabIndex=-1;frame.className='backdrop';
          frame.setAttribute('sandbox','allow-scripts');
          frame.setAttribute('aria-hidden','true');
          frame.referrerPolicy='no-referrer';
          let started=false,loaded=false;
          const finish=()=>{
            if(signal.aborted||guest!==frame||!started||!loaded)return;
            window.removeEventListener('message',ready);
            if(standby)standby.hidden=true;
            frame.contentWindow.postMessage({properties:plan.properties},'*');
            commit();
          };
          function ready(e){
            if(e.source!==frame.contentWindow||e.data!=='goster-document-ready'||e.origin!=='null')return;
            started=true;finish();
          }
          // A sandboxed iframe can fire load even when its document failed.
          // Acknowledge only the selected frame with the injected local shim.
          window.addEventListener('message',ready,{signal});
          frame.addEventListener('load',()=>{loaded=true;finish();},{once:true});
          frame.onerror=()=>{if(guest===frame)reject();};
          frame.src=url+plan.page;(standby||backdrop).after(frame);
        };
        guestSource();
      }else if(mode==='poster'){
        const r=await fetch(url+'0',{cache:'no-store',credentials:'omit',signal});
        if(!r.ok)throw Error('Preview unavailable');
        const image=new Image(),blob=URL.createObjectURL(await r.blob());
        try{
          image.src=blob;await image.decode();
          if(signal.aborted)return;
          guest=image;image.className='backdrop';image.alt='';
          backdrop.after(image);commit();
        }finally{URL.revokeObjectURL(blob);}
      }else if(mode==='video'){
        backdrop.muted=backdrop.defaultMuted=true;
        backdrop.preload='auto';
        backdrop.onloadeddata=()=>{
          if(signal.aborted)return;
          backdrop.onloadeddata=null;
          backdrop.hidden=false;
          commit();
        };
        backdrop.onerror=reject;
        backdrop.src=url+'0';backdrop.load();
      }else reject();
    }catch{reject();}
  }
  link?.on('background',showBackground);
  function rate(){
    if(config.speed==='engine')return Math.min(120,hostRate);
    return Math.min(display,Number(config.speed)||120);
  }
  const still=()=>forceStatic||config.speed==='still';
  function state(){return hostSleep||(hidden?'hidden':video&&playing?'movie':still()?'static':currentClip?backdropMode:'awake');}
  let nextPulse=false;
  const feedback=link&&typeof BroadcastChannel==='function'?new BroadcastChannel('goster-display-status'):null;
  async function pulse(){
    if(!link||!scene)return;
    if(pulsing){nextPulse=true;return;}
    const mode=state();
    pulsing=true;
    try{
      const selection=station?.selected();
      const stats={...scene.metrics(),mode,view:station?.view||'desk',art:station?.textures||0,objects:station?.objects||0};
      if(sleeping||still()||stats.resting||movieView()){
        stats.rate=stats.frames=stats.cpu=stats.late=stats.p95=stats.max=0;
        if(!sleeping&&!still()&&!currentClip){stats.mode='resting';stats.rate=1;}
      }
      if(link.panel)feedback?.postMessage({side:orientation.matches?'seat':'wide',mode:stats.mode,
        fps:Math.round(stats.rate||0),stop:document.body.dataset.stop,error:!!document.body.dataset.routeError});
      if(document.body.dataset.guest)stats.figure=1;
      if(backdropMode==='video')stats.clip=backdrop.currentTime;
      const r=await link.request({op:'status',stats,...(!sleeping&&selection||{})});
      if(free())station?.peer(r.peer);
    }catch{}finally{
      pulsing=false;
      if(nextPulse){nextPulse=false;queueMicrotask(pulse);}
    }
  }
  function schedule(){
    clearInterval(ticker);clearInterval(heartbeat);clearInterval(poller);
    const waking=sleeping;
    sleeping=!!(hostSleep||hidden||video&&playing);
    motionState();
    pulse();
    if(sleeping){mediaEpoch++;return;}
    ticker=setInterval(present,1000);
    if(link){
      heartbeat=setInterval(pulse,920);
      if(config.showmedia){
        const first=musicState==='off';
        if(first)musicState='checking';
        if(waking&&lastTrack)interrupted(false);
        listen(waking||first);poller=setInterval(listen,2000);
      }
    }
    present();
  }
  const passage=()=>!!(link&&(window.gosterRide&&config.passage||currentClip));
  const windowShelf=()=>!!(orientation.matches&&config.passage&&config.windowShelf&&link&&window.gosterRide&&window.gosterLedge&&window.gosterObjects&&!currentClip);
  const mainOnly=()=>link?.panel&&!orientation.matches;
  function style(){
    const [face,weight,kern]=fonts[config.font];
    const root=document.documentElement.style;
    const spec=document.body.dataset;
    const adjoining=windowShelf(),travel=adjoining?prefs.read(false):config;
    spec.ledge=adjoining?'yes':'no';
    for(const k of ['route','dwell','sky','daylight','timber'])if(spec[k]!==travel[k])spec[k]=travel[k];
    for(const k of ['curtain','wires','weather','idle','couch','lava'])spec[k]=(k==='idle'?config:travel)[k]?'on':'off';
    spec.main=mainOnly()?'yes':'no';
    root.setProperty('--font',face);root.setProperty('--weight',weight);
    root.setProperty('--kern',kern);root.setProperty('--ice',colors[config.room]);
    for(const el of byId('swatches').children)el.setAttribute('aria-pressed',el.dataset.room===config.room);
    byId('room').querySelector('span').textContent=rooms[config.room];
    updateText('mode',names[config.layout]+(config.layout==='auto'?' · '+names[shown]:''));
    byId('spaceRow').hidden=!link||!!currentClip||!window.gosterObjects&&!window.gosterRide;
    updateText('space',adjoining?'Window shelf':passage()?(orientation.matches?'Listening seat':'Coast train'):config.alcove?'Alcove':'Table');
    document.body.dataset.space=adjoining?'alcove':passage()?'passage':link&&window.gosterObjects&&config.alcove&&shown!=='room'?'alcove':'table';
    document.body.dataset.clock=!config.clock?'off':config.clock24?'24':'12';
    document.body.dataset.finish=config.black?'black':'silver';
    byId('finishRow').hidden=!(link&&shown==='classic');
    updateText('finish',config.black?'Black':'Silver');
    document.body.dataset.lit=config.lamp?'on':'off';
    byId('lamp').setAttribute('aria-pressed',String(config.lamp));
    updateText('font',config.font);
    updateText('speed',config.speed==='smooth'?'Auto · '+rate()+' fps':config.speed==='still'?'Still':
      config.speed==='engine'?'Wallpaper Engine':config.speed+' fps'+(rate()<Number(config.speed)?' · '+display+' Hz':''));
    updateText('clockStyle',clockModes[config.clock?+config.clock24+2*+(config.seconds&&!passage()):4]);
    updateText('calendarToggle',config.calendar?'On with vinyl':'Off');
    updateText('song',config.showmedia?'Show when playing':'Hidden');
    updateText('shortcuts',config.shortcuts?'On':'Off');
    updateText('models',config.models?'Equipment':'Cases');
    updateText('captions',config.captions?'Always':'On hover');
    document.body.dataset.objects=config.models?'models':'cases';
    document.body.dataset.captions=config.captions?'always':'hover';
    byId('extras').hidden=!link;
    byId('models').disabled=byId('captions').disabled=!config.shortcuts;
    updateText('screenName',orientation.matches?'Portrait':'Wide');
    byId('browseSetting').hidden=!link;
  }
  function refresh(){
    shown=mainOnly()?'room':passage()?(orientation.matches?'classic':'room'):
      config.layout==='auto'?(orientation.matches&&!link?'vinyl':'classic'):config.layout;
    document.body.dataset.side=shown;
    document.body.classList.toggle('linked',!!link&&config.shortcuts&&shown!=='room');
    byId('portals').hidden=shown==='room'||passage()&&!windowShelf()||!link||!config.shortcuts;
    byId('touch').hidden=['classic','room'].includes(shown)||document.body.classList.contains('fallback');
    byId('touch').setAttribute('aria-label',shown==='vinyl'?'Spin the record':'Turn the cassette over');
    style();
    scene?.instrument(shown);
    if(scene&&byId('deck').dataset.room!==config.room)scene.background(config.room);
    scene?.still(still());scene?.fps(rate());
    if(!config.showmedia){
      if(link){mediaEpoch++;retryMedia=false;forgetTrack();musicState='off';}
      else artwork('');
    }
    station?.layout();
    if(movieView())scene?.busy(true);
    schedule();
  }
  let editing=0;
  const options=[...document.querySelectorAll('#addons [data-option]')];
  async function updateOptions(request){
    if(!link)return;
    const current=++editing;
    updateText('note','');
    for(const b of options){b.disabled=true;if(!b.textContent)b.textContent='…';}
    try{
      const values=await link.request(request);
      if(current!==editing)return;
      for(const b of options){
        const value=values?.[b.dataset.option];
        b.disabled=typeof value!=='boolean';
        b.setAttribute('aria-pressed',value===true);
        b.textContent=b.disabled?'Unavailable':value?'On':'Off';
      }
    }catch{
      if(current!==editing)return;
      for(const b of options)b.disabled=b.textContent!=='On'&&b.textContent!=='Off';
      updateText('note','Couldn’t update. Reopen Add-ons to try again.');
    }
  }
  for(const b of options)b.onclick=()=>updateOptions({op:'change',name:b.dataset.option,value:b.getAttribute('aria-pressed')!=='true'});
  function page(extra){
    byId('appearance').hidden=extra;byId('addons').hidden=!extra;
    byId('looks').setAttribute('aria-pressed',!extra);byId('extras').setAttribute('aria-pressed',extra);
    byId('reset').hidden=extra;
    if(extra)updateOptions({op:'options'});
  }
  byId('extras').onclick=()=>page(true);
  byId('looks').onclick=()=>page(false);
  const settings=(visible,extra=false)=>{
    if(visible&&link?.panel){
      station?.back();
      link.preferences(extra?'apps':orientation.matches?'seat':'wide');
      return;
    }
    if(visible)page(extra);
    byId('settings').hidden=!visible;
    byId('gear').setAttribute('aria-expanded',String(visible));
    if(visible){station?.back();byId('gear').hidden=true;}
    else byId('gear').hidden=false;
  };
  for(const [name,color] of Object.entries(finishes)){
    const b=document.createElement('button');b.dataset.room=name;
    b.style.background=color;b.title=rooms[name];b.setAttribute('aria-label',rooms[name]);
    b.onclick=()=>change({room:name});byId('swatches').append(b);
  }
  const sofa=byId('couch');
  function seatingState(){
    if(!sofa)return;
    const enabled=prefs.read(false).couch;
    sofa.setAttribute('aria-pressed',String(enabled));
    sofa.dataset.tip=enabled?'Return to wide view':'Couch view · Bring Hero closer';
    sofa.setAttribute('aria-label',sofa.dataset.tip);
  }
  if(sofa)sofa.onclick=()=>{
    if(sofa.hidden)return;
    try{
      const saved=prefs.read(false);
      prefs.save(false,{couch:!saved.couch,passage:true});
      seatingState();if(windowShelf())refresh();
    }catch{sofa.dataset.tip='View couldn’t be saved';}
  };
  const work=byId('work');
  let note,awake=false;
  function workState({enabled=false,waiting=false,problem=false},received=true){
    const changed=awake!==enabled;
    awake=enabled;
    const label=problem?'Check your screen saver in Windows Settings.':waiting?'Switching…':
      awake?'Work mode on · Click to resume timers':'Work mode · Keep screens awake';
    work.disabled=waiting;
    work.dataset.tip=label;
    work.setAttribute('aria-label',label);
    work.setAttribute('aria-pressed',String(awake));
    if(received&&!waiting&&(problem||changed)){
      clearTimeout(note);work.dataset.note='';
      if(!problem&&!awake)work.dataset.tip='Work mode off · Normal timers';
      note=setTimeout(()=>{delete work.dataset.note;work.dataset.tip=label;},problem?5000:2100);
    }
  }
  workState({},false);
  work.onclick=()=>{if(!work.hidden&&!work.disabled)link?.work(!awake);};
  link?.on('work',workState);
  link?.on('screen',info=>{
    work.hidden=info.work!==true;
    if(sofa){sofa.hidden=info.work!==true||!window.gosterRide;seatingState();}
  });
  byId('gear').onclick=()=>settings(true);
  byId('done').onclick=byId('save').onclick=()=>settings(false);
  byId('reset').onclick=()=>change(defaults);
  let pressed='',button='',sending=false,releaseNotice;
  function notifyPlayer(message){
    if(shown==='classic'){scene?.note(message);return;}
    const status=byId('transportNote');status.textContent=message;status.hidden=false;
    clearTimeout(releaseNotice);releaseNotice=setTimeout(()=>status.hidden=true,2700);
  }
  async function transport(key,shownTrack){
    if(sending||!link)return;
    if(shownTrack&&shownTrack!==lastTrack||musicState==='syncing'||lastTrack&&performance.now()-confirmedAt>=8000){
      listen(true);notifyPlayer('Checking your player…');return;
    }
    if(musicState==='caption'){
      listen(true);notifyPlayer('Use Chrome controls until Windows reconnects.');return;
    }
    if(!config.showmedia||!lastTrack||!title){
      if(config.showmedia)listen(true);
      notifyPlayer(config.showmedia?'Start a track in your music app.':'Turn on Current music in Settings.');return;
    }
    sending=true;
    try{
      await link.request({op:'transport',key,id:lastTrack});
      setTimeout(()=>listen(true),420);
    }catch{notifyPlayer('The current player could not do that.');}
    finally{sending=false;}
  }
  byId('touch').onpointerdown=e=>{button='';pressed=scene?.buttonAt(e);};
  byId('touch').onpointercancel=()=>{button=pressed='';};
  byId('touch').onpointerup=e=>{
    button=pressed&&pressed===scene?.buttonAt(e)?pressed:'';
    pressed='';
  };
  byId('touch').onclick=()=>{
    if(button&&link){const key=button;button='';transport(key);}
    else scene?.flip();
  };
  byId('mode').onclick=()=>change({passage:false,layout:cycle(['classic','deck','vinyl','room','auto'],config.layout==='auto'?shown:config.layout)});
  byId('format').onclick=()=>change({clock24:!config.clock24});
  byId('font').onclick=()=>change({font:cycle(Object.keys(fonts),config.font)});
  byId('speed').onclick=()=>{forceStatic=false;change({speed:cycle(choices,config.speed)});};
  byId('clockStyle').onclick=()=>{
    let i=(clockModes.indexOf(byId('clockStyle').textContent)+1)%5;
    if(passage()&&i===2)i=4;
    change({clock:i!==4,clock24:!!(i%2),seconds:i>1&&i<4});
  };
  byId('finish').onclick=()=>change({black:!config.black});
  byId('song').onclick=()=>change({showmedia:!config.showmedia});
  byId('shortcuts').onclick=()=>change({shortcuts:!config.shortcuts});
  byId('models').onclick=()=>change({models:!config.models});
  byId('lamp').onclick=()=>change({lamp:!config.lamp});
  byId('space').onclick=()=>{
    if(passage())change({passage:false,alcove:false,layout:'auto'});
    else if(config.alcove&&window.gosterRide)change({passage:true});
    else change({alcove:!config.alcove,...(shown==='room'?{layout:'auto'}:{})});
  };
  window.addEventListener('ride-failed',()=>{config.passage=false;refresh();});
  byId('captions').onclick=()=>change({captions:!config.captions});
  byId('calendarToggle').onclick=()=>change({calendar:!config.calendar});
  byId('room').onclick=()=>change({room:cycle(Object.keys(rooms),config.room)});
  byId('prev').onclick=()=>{offset=Math.max(-120,offset-1);time();};
  byId('next').onclick=()=>{offset=Math.min(120,offset+1);time();};
  byId('month').onclick=()=>{offset=0;time();};
  window.addEventListener('storage',event=>{
    if(link&&event.key===prefs.key(false))seatingState();
    if(windowShelf()&&event.key===prefs.key(false)){refresh();return;}
    if(link&&(event.key===key()||event.key===null)){
      const previous=config;
      load();
      if(['passage','layout','alcove','windowShelf'].some(k=>previous[k]!==config[k]))station?.back();
      forceStatic=false;refresh();
    }
  });
  orientation.addEventListener('change',()=>{load();refresh();});
  document.addEventListener('visibilitychange',()=>{hidden=document.hidden;schedule();});
  document.addEventListener('pointerdown',e=>{
    if(!byId('settings').hidden&&!e.target.closest('#settings,#gear'))settings(false);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){settings(false);station?.back();}
  });
  window.wallpaperPropertyListener={
    applyUserProperties(p){
      if(Object.hasOwn(rooms,p.room?.value))config.room=p.room.value;
      if(Object.hasOwn(names,p.layout?.value))config.layout=p.layout.value;
      if(Object.hasOwn(fonts,p.font?.value))config.font=p.font.value;
      for(const key of ['calendar','clock','clock24','seconds','showmedia'])if(p[key])config[key]=p[key].value===true;
      if(p.motion)forceStatic=p.motion.value===false;
      if(choices.includes(p.speed?.value))config.speed=p.speed.value;
      refresh();
    },
    applyGeneralProperties(p){hostRate=Math.max(1,Number(p.fps)||60);scene?.fps(rate());},
    setPaused(v){hostSleep=v?'paused':'';schedule();},
  };
  window.wallpaperRegisterMediaStatusListener?.(e=>{
    supports=!!e.enabled;
    if(!supports){video=false;title=artist='';playing=false;duration=position=0;artwork('');}
    schedule();
  });
  window.wallpaperRegisterMediaPropertiesListener?.(e=>{
    if(!supports)return;
    if(e.title!==title){duration=position=0;readAt=performance.now();artwork('');}
    video=e.contentType==='video';title=String(e.title||'').slice(0,240);artist=String(e.artist||'').slice(0,180);
    schedule();
  });
  window.wallpaperRegisterMediaThumbnailListener?.(e=>{if(supports&&!video)artwork(e.thumbnail);});
  window.wallpaperRegisterMediaPlaybackListener?.(e=>{
    if(!supports)return;
    position=current();readAt=performance.now();
    playing=e.state===media.PLAYBACK_PLAYING;stopped=e.state===media.PLAYBACK_STOPPED;
    if(stopped){title=artist='';duration=position=0;artwork('');}
    schedule();
  });
  window.wallpaperRegisterMediaTimelineListener?.(e=>{
    if(!supports)return;
    position=Math.max(0,Number(e.position)||0);duration=Math.max(0,Number(e.duration)||0);
    readAt=performance.now();present();
  });
  function playerAction(action,key){
    if(['previous','next','toggle'].includes(action))transport(action,key);
    else if(action==='refreshMedia')listen(true);
    else if(action==='enableMedia')change({showmedia:true});
    else if(action==='settings')settings(true);
    else if(action==='room'&&Object.hasOwn(rooms,key))change({room:key});
    else if(action==='instrument')change({passage:false,layout:key});
    else if(action==='library')station?.enter('music');
    else if(['movies','games'].includes(action))station?.enter(action);
  }
  const failed=()=>{document.body.classList.add('fallback');byId('touch').hidden=true;link?.failed();};
  load();refresh();
  link?.on('screen',info=>{display=info.hz||60;refresh();});
  link?.on('settings',()=>settings(true,true));
  link?.on('quiet',value=>{hostSleep=value;schedule();});
  window.gosterScene.then(({mount,libraryStation})=>{
    if(sofa&&link&&window.gosterRide){sofa.hidden=work.hidden;seatingState();}
    if(link)station=libraryStation(link,pulse);
    scene=mount(byId('deck'),{room:config.room,wallpaper:true,playerAction,failed,station});
    if(activeImage)scene.sleeve(activeImage,title);
    refresh();
    if(link){
      const signal=()=>{if(byId('deck').dataset.rendered)link.ready();else requestAnimationFrame(signal);};
      requestAnimationFrame(signal);
    }
  }).catch(failed);
})();
