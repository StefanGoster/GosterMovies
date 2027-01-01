// Optional desktop. Only the installed loopback listener advertises it.
// Keep the regular library, playback dialogs and archive as the single source of truth.
(() => {
  'use strict';
  if (!document.querySelector('meta[name="goster-desktop"]') || !window.gmApi || !window.gmHomeLibrary) return;
  const $=id=>document.getElementById(id),library=window.gmHomeLibrary;
  const call=(action,id)=>window.gmApi('desktop',id?{action,id}:{action});
  const rooms=[
    ['kowloon','Kowloon','#ffc995'],['north','Northern Lights','#dae4b7'],['cirrus','Cloud Nine','#f8d5a4'],
    ['reading','After Hours','#ffcc96'],['punchline','Laugh Track','#ffd886'],['dossier','Case Files','#f3df97'],
  ];
  const pages={desk:'Desk',movies:'Movies',music:'Music',games:'Games'};
  const paths={
    mini:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm6 8h7v5h-7z',
    desk:'M3 9.7 12 3l9 6.7v9a2 2 0 0 1-2 2h-4.3v-7.5H9.3v7.5H5a2 2 0 0 1-2-2Z',
    movies:'M5 3.5h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2v-13q0-2 2-2ZM3 8h18M8 3.5 6 8m8-4.5L12 8m8-4.5L18 8m-8 3.5 5 3-5 3Z',
    music:'M9 17V5l11-2v12M9 9l11-2M9 17.8C9 21 2 22 2 19.1S9 15 9 17.8Zm11-2c0 3.3-7 4.2-7 1.3s7-4.1 7-1.3Z',
    games:'M7 6h10c2.3 0 3 2 3.7 5.1l1.1 5q.4 5-3.3 2.4l-3.1-3.1H8.6l-3.1 3.1q-3.7 2.6-3.3-2.4l1.1-5Q4.4 6 7 6ZM6 11h4m-2-2v4m7-1.2h.1M18 10h.1',
    weather:'M5 17a4 4 0 1 1 1-7.9A6.1 6.1 0 0 1 18 10a3.5 3.5 0 1 1 .1 7ZM4 21h11m3 0h2',
    pin:'m6 3 12 0-2 3v4l3.5 3.6V15h-15v-1.4L8 10V6Zm6 12v6',
    turn:'M3 12q0-5 9-5 9 0 9 5t-9 5q-4 0-6-1.2m.3-4L3 8.5 1.5 13',
    out:'M5 19 19 5H8m11 0v11',
    previous:'M5 5v14m14-14L8 12l11 7Z',
    next:'M19 5v14M5 5l11 7-11 7Z',
    pause:'M8 5v14M16 5v14',
    play:'M6.5 4 19 12 6.5 20Z',
    refresh:'M4 8a9 9 0 1 1-.5 7M4 3v5h5',
  };
  const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+(paths[name]?'<path d="'+paths[name]+'"/>':'<use href="#i-'+name+'"/>')+'</svg>';
  const node=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
  const button=(text,fn,cls='')=>{const b=node('button',cls,text);b.type='button';b.onclick=fn;return b;};
  const desk=button('Goster Home Library',open,'menu-action');
  desk.id='openGosterHome';desk.setAttribute('aria-haspopup','dialog');
  desk.innerHTML='<svg class="icon" aria-hidden="true"><use href="#i-home"/></svg><span>Goster Home Library</span>';
  $('tvFullscreen').after(desk);
  const hub=node('dialog');
  hub.id='gosterHome';hub.setAttribute('aria-label','Goster Home Library');
  const musicUrl='https://music.youtube.com/';
  const link=(suffix,label,id)=>'<a id="'+id+'" href="'+musicUrl+suffix+'" target="_blank" rel="noopener noreferrer">'+label+icon('out')+'</a>';
  hub.innerHTML='<canvas aria-hidden="true" id="hDeck"></canvas><div class="h-haze"></div>'+
    '<div class="h-top" data-line><div class="h-wordmark"><img src="library-mark.svg" alt=""><b>Library</b></div>'+
    '<button id="hRoom" title="Change room">'+icon('weather')+'<span></span></button>'+
    '<button id="hMini" aria-pressed="false" aria-label="Mini dock" title="Keep a small dock above other windows">'+icon('mini')+'<span>Mini dock</span></button>'+
    '<button id="hExpand" aria-label="Enter full screen">'+icon('expand')+'</button>'+
    '<button id="hClose" aria-label="Back to GosterMovies" title="Back to GosterMovies">'+icon('close')+'</button></div>'+
    '<div id="hLanding">'+
      '<div id="hClock"><div id="hDay"></div><time></time><small></small></div>'+
      '<div class="h-radio"><div id="hLive"><img id="hSleeve" alt="" hidden><i></i><span>Windows audio</span>'+
      '<button id="hRetry" hidden aria-label="Retry Windows media sync">Retry</button></div>'+
      '<h2 id="hTrack"></h2><p id="hArtist"></p>'+
      '<div id="hProgress" hidden><span id="hPosition"></span><b><i></i><input id="hSeek" aria-label="Seek in local audio" type="range" min="0" step=".05" hidden></b><span id="hDuration"></span></div>'+
      '<div id="hTransport" data-line hidden>'+
        ['previous','toggle','next'].map((op,i)=>'<button id="h'+op+'" data-control="'+op+'" aria-label="'+['Previous track','Play','Next track'][i]+'">'+icon(i===1?'play':op)+'</button>').join('')+
        '<button id="hSource" hidden></button></div>'+
      '<div id="hActions" data-line>'+link('','YouTube Music','hListen')+link('library','Library','hListenLibrary')+
      '<button id="hLists">'+icon('pin')+'Playlists</button><button id="hLocal" title="Choose or drop audio from this PC">Open audio</button></div>'+
      '<input type="file" id="hFileInput" accept=".mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,.weba" multiple hidden></div>'+
    '</div>'+
    '<div id="hKnobs" data-line aria-label="Listening desk">'+
      '<div id="hMachines" role="group" aria-label="Music player">'+
      '<button data-instrument="classic">Classic</button><button data-instrument="deck">Tape</button><button data-instrument="vinyl">Vinyl</button></div>'+
      '<button id="hWheel" aria-pressed="false" title="Use arrows and Enter on the click wheel">'+icon('music')+' Wheel</button>'+
      '<button id="hFlip" title="Drag to rotate the player">'+icon('turn')+' Flip</button></div>'+
      '<div id="hWheelText" class="sr-only" aria-live="polite"></div>'+
    '<section id="hBrowse" hidden><div class="h-heading" data-line><h2 id="hHeading"></h2><span id="hTotal"></span>'+
      '<button id="hBefore" aria-label="Previous row">'+icon('back')+'</button><button id="hMore" aria-label="Next row">'+icon('next')+'</button>'+
      '<button id="hShelf">3D shelf</button><button id="hMovies">Open GosterMovies '+icon('out')+'</button><button id="hLink">'+icon('plus')+'Link a game</button>'+
      '<button id="hRescan" aria-label="Rescan installed games" title="Rescan installed games">'+icon('refresh')+'</button></div>'+
      '<div id="hFilters" data-line></div><div id="hCollection"></div></section>'+
    '<div id="hInspector" hidden><div id="hInspectCard"></div></div>'+
    '<div class="h-bottom"><button id="hRecall"></button>'+
    '<nav data-line aria-label="Goster Home dock" id="hDock">'+Object.entries(pages).map(([name,label])=>
      '<button data-view="'+name+'">'+icon(name)+'<span>'+label+'</span></button>').join('')+'</nav>'+
    '<button id="hArcade"></button></div><div id="hMessage" role="status" aria-live="polite" hidden></div>';
  document.body.append(hub);
  const q=selector=>hub.querySelector(selector);
  const nav=key=>q('[data-view="'+key+'"]');
  function read(key,empty){try{return JSON.parse(localStorage.getItem('gm-home-'+key+'-v1'))??empty;}catch{return empty;}}
  function save(key,value){try{localStorage.setItem('gm-home-'+key+'-v1',JSON.stringify(value));return true;}catch{say('This browser cannot save the change.');return false;}}
  const pins=new Set([read('pins',[])].flat().filter(v=>typeof v==='string'));
  let room=Math.max(0,rooms.findIndex(r=>r[0]===read('room','reading')));
  let page='desk',mode='',deck,clock,seenAt=0,message,returnTo,choice,player,tracks=[],input=false;
  let games=[],rows=[],gamesLoaded=false,pending,group=0,items=[],ready,selected='',serial=0,sessionTimer,version=0;
  const pad=n=>String(n).padStart(2,'0');
  const stamp=n=>Math.floor(n/60)+':'+pad(Math.floor(n%60));
  const focus=element=>{if(element){element.focus({preventScroll:true});element.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});}};
  function say(s){
    if(!hub.open)return;
    clearTimeout(message);$('hMessage').hidden=false;$('hMessage').textContent=s;
    message=setTimeout(()=>{$('hMessage').hidden=true;},3800);
  }
  function report(e){
    say(e.code==='HOME'||e.status===401?e.message:'The PC did not respond. Try again in a moment.');
  }
  function color(next=false){
    if(next){room=(room+1)%rooms.length;save('room',rooms[room][0]);}
    const [id,label,ink]=rooms[room];
    hub.style.setProperty('--h-ink',ink);hub.dataset.room=id;
    q('#hRoom span').textContent=label;
    hub.style.setProperty('--h-image','url("set-'+id+'.webp")');
    deck?.background(id);
    if(hub.open)time();
  }
  function time(){
    if(!hub.open||(document.hidden&&!docked()))return;
    const now=new Date(),hours=now.getHours();
    const value=(hours%12||12)+':'+pad(now.getMinutes());
    if(q('#hClock time').textContent!==value){
      q('#hClock time').textContent=value;
      q('#hClock small').textContent=hours>=12?'PM':'AM';
      $('hDay').textContent=now.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
    }
    const duration=player?.duration||0;
    const playing=player?.playing||false;
    const seconds=player?.local?files.position:Math.max(0,Math.min(duration,(player?.seconds||0)+(playing?(performance.now()-seenAt)/1000:0)));
    const amount=duration>0?seconds/duration:0;
    syncDock(amount);
    $('hSeek').hidden=!player?.local;
    if(player?.local){
      $('hSeek').max=String(duration);$('hSeek').value=String(seconds);
      $('hSeek').setAttribute('aria-valuetext',stamp(seconds)+' of '+stamp(duration));
    }
    $('hProgress').hidden=duration<=0;
    if(duration>0){
      q('#hProgress i').style.transform='scaleX('+amount+')';
      $('hPosition').textContent=stamp(seconds);$('hDuration').textContent=stamp(duration);
    }
    deck?.sync(player?.title||'',playing,amount,player?.artist||'',duration,player?.syncing?'syncing':'');
  }
  let artId='',sleeve=null,backSide=false,artEpoch=0,artRetry=0,artMisses=0,artPending=false;
  let instrument=read('instrument','classic'),tuning=false;
  if(!['classic','deck','vinyl'].includes(instrument))instrument='classic';
  function flipLabel(){
    $('hFlip').lastChild.textContent=instrument==='vinyl'?' Spin':backSide?' Flip back':instrument==='deck'&&sleeve?' Flip for art':' Flip';
    $('hFlip').title=instrument==='vinyl'?'Spin the platter':'Drag or flip the player';
    $('hWheel').hidden=instrument!=='classic'||backSide;
  }
  function tune(on){
    tuning=on;
    $('hWheel').setAttribute('aria-pressed',String(on));
    $('hWheel').lastChild.textContent=on?' Select':' Wheel';
    if(on)say('↑ ↓ Scroll    •    A or Enter Select    •    B or Esc Back');
  }
  function switchPlayer(key,remember=true){
    tune(false);
    instrument=key;hub.dataset.instrument=key;
    if(remember)save('instrument',key);
    for(const b of hub.querySelectorAll('[data-instrument]'))b.setAttribute('aria-pressed',String(b.dataset.instrument===key));
    backSide=false;deck?.instrument(key);flipLabel();
  }
  function playerAction(action,key){
    if(action==='local'){show('music');local();return;}
    if(action==='seek')return !!files?.active&&files.command('seek',files.position+key*5);
    if(action==='room'){
      const i=rooms.findIndex(([id])=>id===key);
      if(i>=0){room=i;save('room',key);color();}
    }else if(action==='movies'||action==='games')show(action);
    else if(action==='lists'){show('music');playlists();}
    else if(action==='open'||action==='library')$(action==='open'?'hListen':'hListenLibrary').click();
    else if(['toggle','next','previous'].includes(action)){
      if(player?.[action])control(action);
      else if(!player){show('music');say('Start YouTube Music or choose audio from this PC.');}
      else say('This player does not provide that control.');
    }
  }
  function announce(title,selection){$('hWheelText').textContent=title+' · '+selection;}
  $('hWheel').onclick=()=>{
    if(tuning)deck?.wheel('center');
    else{tune(true);focus($('hWheel'));}
  };
  $('hWheel').onblur=()=>tune(false);
  q('#hMachines').onclick=e=>{const k=e.target.closest('button')?.dataset.instrument;if(k)switchPlayer(k);};
  const renderSleeve=()=>deck?.sleeve(sleeve,player?.title||'');
  async function loadSleeve(){
    const id=player?.id||'';
    const same=id===artId;
    if(same&&(!id||sleeve||artPending||performance.now()<artRetry))return;
    if(!same){artMisses=0;artRetry=0;}
    const epoch=++artEpoch;
    artId=id;artPending=false;
    const image=$('hSleeve');
    sleeve=null;
    image.hidden=true;
    image.removeAttribute('src');
    flipLabel();
    renderSleeve();
    if(!id||player.local)return;
    const v=version;
    artPending=true;
    const current=()=>artEpoch===epoch&&artId===id&&version===v&&hub.open;
    try{
      const data=await call('sleeve',id);
      if(!current()||!data.image?.startsWith('data:image/jpeg;base64,'))return;
      image.src=data.image;
      await image.decode();
      if(!current()||image.src!==data.image)return;
      image.hidden=false;sleeve=image;
      flipLabel();
      renderSleeve();time();
    }catch{/* A player can withdraw its thumbnail without stopping playback. */}
    finally{
      if(current()){
        artPending=false;
        if(!sleeve)artRetry=performance.now()+[1700,5000,15000,45000][Math.min(3,artMisses++)];
      }
    }
  }
  function transport(supported=true){
    const prev=player;
    // Only the Player button pins a session. An automatic choice should
    // always yield to playback in another app when the old one pauses.
    const pinned=tracks.find(s=>s.id===choice);
    if(!pinned)choice=undefined;
    const playingNow=tracks.filter(s=>s.playing);
    const pool=playingNow.length?playingNow:tracks;
    player=pinned||pool.find(s=>s.id===prev?.id)||pool.find(s=>s.player===prev?.player)||
      pool.find(s=>s.player==='YouTube Music')||pool[0];
    const playing=player?.playing;
    $('hTrack').textContent=player?.title||'YouTube Music';
    $('hTrack').title=player?.title||'';
    $('hArtist').textContent=player?[player.artist,player.album].filter(Boolean).join('  ·  ')||player.player:
      supported?'Start YouTube Music or drop audio files here.':'Open a track from this PC while Windows reconnects.';
    $('hLive').dataset.playing=String(!!playing);
    q('#hLive span').textContent=player?.syncing?'Reconnecting…':player?(playing?'Now playing':'Paused')+'   /   '+player.player:
      supported?'Listen on this PC':'Waiting for Windows';
    const retrying=document.activeElement===$('hRetry');
    $('hRetry').hidden=!!supported;
    $('hRetry').textContent='Retry';
    $('hRetry').removeAttribute('aria-busy');
    $('hTransport').hidden=!player;
    $('hSource').hidden=!player?.local&&tracks.length<=1;
    $('hSource').textContent=player?.local?'Eject':'Player '+(tracks.indexOf(player)+1)+' of '+tracks.length;
    $('hLocal').hidden=page==='desk'&&!!player&&!player.local;
    $('hLocal').textContent=player?.local?'Up next':'Open audio';
    for(const control of hub.querySelectorAll('[data-control]'))control.disabled=!player?.[control.dataset.control];
    const label=playing?'Pause':'Play';
    if($('htoggle').getAttribute('aria-label')!==label){
      $('htoggle').innerHTML=icon(label.toLowerCase());$('htoggle').setAttribute('aria-label',label);
    }
    if(page==='desk'||page==='music')$('hListen').hidden=page==='desk'&&!!player;
    if(retrying&&supported)focus(player?.toggle?$('htoggle'):player?nav(page):$('hListen'));
    if(!player?.syncing)loadSleeve();
    seenAt=performance.now();time();
  }
  // A floating dock is only created by a user gesture. It has no independent
  // session and cannot outlive this dialog or directly launch a game.
  let mini=null;
  const docked=()=>!!mini&&!mini.closed;
  function closeDock(){
    if(docked())mini.close();
    mini=null;
    $('hMini').setAttribute('aria-pressed','false');
  }
  function syncDock(amount){
    if(!docked())return;
    const doc=mini.document;
    const get=id=>doc.getElementById(id);
    if(!get('mTitle'))return;
    const fill=(id,value)=>{if(get(id).textContent!==value)get(id).textContent=value;};
    const [,,ink]=rooms[room];
    doc.body.style.setProperty('--accent',ink);
    doc.body.classList.toggle('running',!!player?.playing);
    fill('mTitle',player?.title||'YouTube Music');
    fill('mDetail',player?.artist||player?.player||'Start listening');
    get('mMusic').title=[player?.title,player?.artist].filter(Boolean).join(' · ')||'Open Music';
    const thumb=get('mSleeve');
    if(sleeve&&thumb.src!==sleeve.src)thumb.src=sleeve.src;
    if(!sleeve)thumb.removeAttribute('src');
    thumb.hidden=!sleeve;
    get('mTransport').hidden=!player;
    get('mListen').hidden=!!player;
    for(const control of doc.querySelectorAll('[data-transport]'))control.disabled=!player?.[control.dataset.transport];
    const toggle=get('mToggle'),label=player?.playing?'Pause':'Play';
    if(toggle.title!==label){
      toggle.title=label;toggle.setAttribute('aria-label',label);toggle.innerHTML=icon(label.toLowerCase());
    }
    get('mLine').style.transform='scaleX('+amount+')';
  }
  $('hMini').hidden=!window.documentPictureInPicture?.requestWindow;
  $('hMini').onclick=async()=>{
    if(docked()){closeDock();return;}
    const v=version;
    try{
      const win=await window.documentPictureInPicture.requestWindow({width:506,height:86});
      if(!hub.open||v!==version){win.close();return;}
      mini=win;
      const doc=win.document;
      doc.title='Goster Home Mini Player';
      doc.documentElement.lang=document.documentElement.lang||'en';
      // This blank browser surface cannot always fetch authenticated static
      // files. Reuse the already loaded first-party rules with no extra URL.
      const css=document.querySelector('link[href="desktop.css"]').sheet;
      const sheet=doc.createElement('style');
      sheet.textContent=[...css.cssRules].filter(r=>r.selectorText==='body.home-mini'||r.name==='h-disc')
        .map(r=>r.cssText).join('\n');
      doc.head.append(sheet);
      doc.body.className='home-mini';
      doc.body.innerHTML='<main><button id="mMusic" data-jump="music">'+
        '<img id="mSleeve" alt="" hidden><i class="m-disc"></i><span><b id="mTitle"></b><small id="mDetail"></small></span></button>'+
        '<div id="mTransport"><button data-transport="previous" aria-label="Previous track" title="Previous track">'+icon('previous')+'</button>'+
        '<button id="mToggle" data-transport="toggle"></button>'+
        '<button data-transport="next" aria-label="Next track" title="Next track">'+icon('next')+'</button></div>'+
        link('','Listen','mListen')+'<nav aria-label="Return to Goster Home Library">'+
        ['desk','movies','games'].map(k=>'<button data-jump="'+k+'" title="'+pages[k]+'" aria-label="'+pages[k]+'">'+icon(k)+'</button>').join('')+
        '</nav></main><div id="mLine"></div>';
      for(const b of doc.querySelectorAll('[data-transport]'))b.onclick=()=>control(b.dataset.transport);
      for(const b of doc.querySelectorAll('[data-jump]'))b.onclick=()=>{
        window.focus();
        if(hub.open&&!$('filmDialog').open&&!$('playerDialog').open)show(b.dataset.jump);
      };
      win.addEventListener('pagehide',()=>{
        if(mini!==win)return;
        mini=null;
        $('hMini').setAttribute('aria-pressed','false');
        if(document.hidden){serial++;clearTimeout(sessionTimer);}
      },{once:true});
      $('hMini').setAttribute('aria-pressed','true');
      time();update();
    }catch{
      closeDock();say('Open Goster Home Library in a separate Chrome window to use the mini dock.');
    }
  };
  // File objects, the queue and their titles live only as long as this desk.
  let files,loadTicket=0,queueLabel='';
  function eject(){
    loadTicket++;serial++;clearTimeout(sessionTimer);
    files?.close();tracks=[];choice=undefined;transport();
    if(hub.open){focus($('hListen'));update();}
  }
  function audioChanged(track){
    if(!hub.open)return;
    if(!track){
      if(mode==='queue')dismiss();
      eject();return;
    }
    serial++;clearTimeout(sessionTimer);
    tracks=[track];choice=track.id;transport();
    if(mode==='queue')paintQueue();
  }
  async function loadFiles(list){
    if(!list.length)return;
    const ticket=++loadTicket;
    try{
      const {queue}=await import('./desk-audio.js');
      if(!hub.open||ticket!==loadTicket||$('playerDialog').open||$('trailerDialog')?.open)return;
      if(mode==='queue')dismiss();
      files??=queue(audioChanged,say);
      files.load(list);
      if(files.active){show('music');focus($('htoggle'));}
    }catch{say('Could not open this audio. Try a different file.');}
  }
  function paintQueue(){
    const list=$('hQueue');
    if(!list)return;
    const titles=files.labels;
    if(queueLabel!==titles.length){
      queueLabel=titles.length;
      list.replaceChildren(...titles.map((label,i)=>button(pad(i+1)+'   '+label,()=>{dismiss();files.select(i);})));
    }
    for(const b of list.children)b.setAttribute('aria-current',String(b===list.children[player.index]));
  }
  function local(){
    if(!files?.active){$('hFileInput').click();return;}
    if(mode)return;
    const box=inspector($('hLocal'),'queue');
    const list=node('div','h-queue');list.id='hQueue';
    box.append(node('h2','','Up next'),node('p','','These tracks stay on this PC. Closing the desk clears the queue.'),list,
      button('Choose new files',()=>$('hFileInput').click()),button('Back',dismiss));
    queueLabel='';paintQueue();focus(list.children[player.index]);
  }
  $('hLocal').onclick=local;
  $('hFileInput').onchange=e=>{
    const list=Array.from(e.target.files);e.target.value='';loadFiles(list);
  };
  for(const event of ['dragover','drop'])hub.addEventListener(event,e=>{
    if(!e.dataTransfer?.types.includes('Files'))return;
    e.preventDefault();
    if(!mode&&event==='drop')loadFiles(Array.from(e.dataTransfer.files));
  });
  $('hSeek').oninput=e=>files?.command('seek',Number(e.target.value));
  for(const dialog of [$('playerDialog'),$('trailerDialog')]){
    if(dialog)new MutationObserver(()=>{if(dialog.open)files?.pause();}).observe(dialog,{attributes:true,attributeFilter:['open']});
  }
  // Poll only while this surface is visible. Do not write listening history to disk.
  function active(){return hub.open&&(!document.hidden||docked())&&!$('playerDialog').open&&!$('filmDialog').open&&!$('cabinet')?.open;}
  let misses=0,confirmedAt=-Infinity;
  function sessionResult({available=false,sessions=[]}={}){
    const now=performance.now();
    misses=available?0:Math.min(5,misses+1);
    if(available&&sessions.length){
      tracks=sessions;confirmedAt=now;
    }else if(player&&!player.local&&now-confirmedAt<8000){
      // Keep the last readout through a transient Windows or browser gap.
      // Never send a button press to a disappeared or unconfirmed session.
      const seconds=player.seconds+(player.playing?(now-seenAt)/1000:0);
      tracks=[{...player,seconds,playing:false,syncing:true,toggle:false,previous:false,next:false}];
    }else tracks=[];
    transport(available&&!tracks[0]?.syncing);
  }
  async function update(){
    clearTimeout(sessionTimer);
    if(!active())return;
    if(files?.active){files.report();return;}
    const request=++serial;
    try{
      const data=await call('sessions');
      if(request!==serial||!active())return;
      sessionResult(data);
    }catch(e){
      if(request!==serial||!active())return;
      sessionResult();if(e.status===401)report(e);
    }finally{
      // A stalled Windows session broker should not keep starting helpers
      // or compete with the shelf. Focus and Retry still ask immediately.
      if(request===serial&&active()){
        const delay=player?.syncing?1800:misses?[0,1800,4000,9000,18000,45000][misses]:player?.playing?2600:3400;
        sessionTimer=setTimeout(update,delay);
      }
    }
  }
  async function control(op){
    if(!player?.[op]||input)return;
    if(player.local){files?.command(op);return;}
    input=true;serial++;clearTimeout(sessionTimer);
    try{await call(op,player.id);}catch(e){report(e);}
    finally{input=false;sessionTimer=setTimeout(update,360);}
  }
  function cover(item,isMovie,eager=false){
    const sleeve=node('div','h-sleeve');
    const mark=Array.from(item.title).find(ch=>/[\p{Letter}\p{Number}]/u.test(ch))||'G';
    sleeve.style.setProperty('--tile',String([18,28,38,58,80,96,6][mark.codePointAt(0)%7]));
    sleeve.append(node('span','h-monogram',mark));
    if(isMovie)sleeve.append(library.poster(item,eager));
    else if(item.cover){
      const img=node('img');
      img.src=item.cover;img.alt='';img.loading=eager?'eager':'lazy';
      img.classList.toggle('wide',!item.portrait);
      img.onerror=()=>img.remove();sleeve.append(img);
    }
    return sleeve;
  }
  function quick(el,item,caption,isMovie){
    el.replaceChildren();
    if(item)el.append(cover(item,isMovie,true));
    const text=node('div','h-quick');
    text.append(node('small','',caption),node('strong','',item?.title||(isMovie?'Your library':'Your games')));
    el.append(text);
    el.onclick=()=>item?inspect(item,isMovie,el):show(isMovie?'movies':'games');
  }
  function libraryRows(){
    rows=library.rows().filter(r=>r.films.length);
    const r=rows.find(r=>r.id==='continue')||rows[0];
    quick($('hRecall'),r?.films[0],r?.id==='continue'?'Continue watching':'Tonight’s pick',true);
  }
  function arcade(){
    const first=games.find(g=>pins.has(g.id));
    quick($('hArcade'),first||games[0],first?'Pinned game':games.length?games.length+' installed':'Games',false);
  }
  async function discover(action='games',id){
    if(pending){
      if(action==='games')return pending;
      await pending;
      if(!hub.open||pending)return;
    }
    if(action==='choose')say('Choose the game on this PC, then confirm it in Windows.');
    $('hRescan').disabled=true;
    const batch=version;
    const work=call(action,id).then(response=>{
      if(!hub.open||batch!==version)return;
      games=response.games;gamesLoaded=true;arcade();
      if(page==='games')browse(false);
    }).catch(e=>{if(hub.open&&batch===version){report(e);gamesLoaded=true;if(page==='games')browse(false);}}).finally(()=>{
      if(pending===work){$('hRescan').disabled=false;pending=null;}
    });
    pending=work;
    return pending;
  }
  function filters(){
    if(page==='movies')return rows.map(r=>[r.title,r.films]);
    return [['All games',games],['Pinned',games.filter(g=>pins.has(g.id))],
      ...['Steam','Epic','Linked'].map(s=>[s,games.filter(g=>g.store===s)])].filter(([,list],i)=>i<2||list.length);
  }
  // The content area changes when desktop zoom, TV scaling or the dock
  // height changes. Fit an integral number of full cover + caption rows.
  function fitTiles(){
    const grid=$('hCollection');
    if(!grid.clientHeight||!items.length)return;
    const css=getComputedStyle(grid),px=key=>parseFloat(css[key]);
    const w=grid.clientWidth-px('paddingLeft')-px('paddingRight');
    const h=grid.clientHeight-px('paddingTop')-px('paddingBottom');
    const gap=px('rowGap'),gx=px('columnGap'),font=px('fontSize');
    const rows=Math.max(1,Math.floor((h+gap)/(16.8*font+gap)));
    const cell=Math.floor((h+gap)/rows)-gap;
    const width=Math.max(72,Math.min((cell-3.3*font)/1.5,14.7*font));
    const cols=Math.max(1,Math.ceil((w+gx)/(width+gx)));
    grid.style.gridTemplateColumns='repeat('+cols+',minmax(0,1fr))';
    grid.style.gridAutoRows=Math.max(cell,(w+gx-cols*gx)/cols*1.5+3.3*font)+'px';
    grid.dataset.columns=cols;
    grid.dataset.rows=rows;
    grid.dataset.pitch=cell+gap;
    range();
  }
  function range(){
    const grid=$('hCollection'),{columns,rows,pitch}=grid.dataset;
    const start=(Number(columns)||1)*Math.round(grid.scrollTop/(Number(pitch)||1));
    const count=Number(columns)*Number(rows);
    const end=Math.min(start+count,items.length);
    $('hBefore').hidden=$('hMore').hidden=!(count<items.length);
    $('hBefore').disabled=start<=0;
    $('hMore').disabled=end>=items.length;
    $('hTotal').textContent=count<items.length?(start+1)+'–'+end+' of '+items.length:items.length;
  }
  $('hCollection').addEventListener('scroll',range,{passive:true});
  function shift(step){
    const list=$('hCollection');
    const row=Math.max(0,Math.round(list.scrollTop/list.dataset.pitch)+step);
    focus(list.children[row*list.dataset.columns]);
  }
  $('hBefore').onclick=()=>shift(-1);
  $('hMore').onclick=()=>shift(1);
  const sizing=new ResizeObserver(fitTiles);
  sizing.observe($('hCollection'));
  function browse(aim=true){
    const list=$('hCollection'),categories=filters(),movies=page==='movies';
    group=Math.max(0,Math.min(group,categories.length-1));
    $('hMovies').hidden=!movies;
    $('hLink').hidden=$('hRescan').hidden=movies;
    $('hHeading').textContent=movies?'GosterMovies':'Games';
    const position=hub.contains(document.activeElement)?document.activeElement.dataset.tile:null;
    const filtering=$('hFilters').contains(document.activeElement);
    $('hFilters').replaceChildren(...categories.map(([label],i)=>{
      const b=button(label,()=>{group=i;browse(true);});
      b.setAttribute('aria-pressed',String(i===group));return b;
    }));
    items=categories[group]?.[1]||[];
    $('hShelf').disabled=!categories.some(([,list])=>list.length);
    $('hTotal').textContent=items.length;
    $('hBefore').hidden=$('hMore').hidden=true;
    list.replaceChildren(...items.map((item,i)=>{
      const tile=button('',()=>inspect(item,movies,tile),'h-tile');
      tile.dataset.tile=item.id;
      const art=cover(item,movies,i<6);
      if(!movies&&pins.has(item.id))art.append(node('b','h-pin','Pinned'));
      tile.append(art,node('strong','',item.title),node('small','',movies?library.caption(item.id)||String(item.year||'Movie'):item.store));
      return tile;
    }));
    if(!items.length)list.append(node('p','h-empty',movies?'Open GosterMovies for the full library.':!gamesLoaded?'Finding your games…':
      group===1?'Open a game and choose Pin to keep it here.':'No installed games found. Link a game from this PC or rescan after an install.'));
    if(aim)list.scrollTop=0;
    fitTiles();
    const chosen=q('#hFilters [aria-pressed="true"]');
    chosen?.scrollIntoView({inline:'nearest',block:'nearest',behavior:'instant'});
    if(aim)focus(q('.h-tile')||chosen||$('hMovies'));
    else if(position||filtering)focus(filtering?chosen:[...list.children].find(el=>el.dataset.tile===position)||q('.h-tile')||chosen);
  }
  function pin(game){
    if(pins.has(game.id))pins.delete(game.id);else pins.add(game.id);
    save('pins',[...pins]);arcade();
    if(page==='games')browse(false);
    const label=pins.has(game.id)?'Unpin':'Pin game';
    if($('hPin'))$('hPin').textContent=label;
    say(pins.has(game.id)?'Pinned to Games.':'Unpinned.');
  }
  function inspector(sender,key){
    mode=key;returnTo=sender;selected=sender?.dataset.tile;
    const box=$('hInspectCard');
    box.replaceChildren();$('hInspector').hidden=false;
    for(const el of hub.children)if(!['hInspector','hMessage'].includes(el.id))el.inert=true;
    hub.dataset.panel=key;
    deck?.busy(true);return box;
  }
  function dismiss(){
    mode='';delete hub.dataset.panel;
    $('hInspector').hidden=true;$('hInspectCard').replaceChildren();
    for(const el of hub.children)el.inert=false;
    deck?.busy(false);
    const previous=[...$('hCollection').children].find(b=>b.dataset.tile===selected&&selected);
    focus(previous||(returnTo?.isConnected?returnTo:null)||q('.h-tile')||nav(page));
    returnTo=null;selected='';
  }
  function inspect(item,movie,sender){
    if(movie){
      closeDock();deck?.busy(true);serial++;clearTimeout(sessionTimer);
      library.details(item.id);
      const detail=$('filmDialog');
      if(!detail.open){deck?.busy(false);update();return;}
      detail.addEventListener('close',()=>{
        if(!hub.open)return;
        deck?.busy(false);libraryRows();
        if(page==='movies')browse(false);
        focus([...$('hCollection').children].find(b=>b.dataset.tile===item.id)||
          (sender.isConnected?sender:q('.h-tile'))||nav(page));
        update();
      },{once:true});
      return;
    }
    const box=inspector(sender,'game');
    const side=node('div','h-options');
    const play=button('Play game',async()=>{
      if(input)return;
      input=true;
      try{await call('launch',item.id);dismiss();say('Launch requested.');}
      catch(e){report(e);}
      finally{input=false;}
    },'h-primary');
    play.id='hLaunch';
    const star=button(pins.has(item.id)?'Unpin':'Pin game',()=>pin(item));
    star.id='hPin';
    side.append(node('small','',item.store==='Linked'?'Linked on this PC':item.store),node('h2','',item.title),play,star);
    if(item.store==='Linked')side.append(button('Unlink game',async()=>{
      await discover('unlink',item.id);
      if(!games.some(g=>g.id===item.id)){pins.delete(item.id);save('pins',[...pins]);dismiss();say('Shortcut removed. The game stays installed.');}
    }));
    side.append(button('Back',dismiss));
    box.append(cover(item,false,true),side);focus(play);
  }
  function playlistId(value){
    if(/^(?:PL|RD|OLAK|UU|VL)[\w-]{6,116}$/.test(value))return value;
    try{
      const url=new URL(value);
      if(url.protocol!=='https:'||url.username||url.password||
          !['music.youtube.com','www.youtube.com','youtube.com'].includes(url.host)||
          !['/playlist','/watch'].includes(url.pathname))return;
      const id=url.searchParams.get('list');
      if(/^[\w-]{5,120}$/.test(id||''))return id;
    }catch{}
  }
  // Store only the list ID and the viewer's own label. Never keep invite
  // parameters, videos, tokens or a URL copied from the clipboard.
  function playlists(){
    const box=inspector($('hLists'),'playlists');
    const lists=[read('playlists',[])].flat().filter(p=>typeof p?.label==='string'&&/^[\w-]{5,120}$/.test(p.id)).slice(0,24);
    const title=node('h2','','Playlists');
    const tip='Paste a playlist link below, or copy several playlists in YouTube Music and paste them here to review together.';
    const note=node('p','',tip);
    const choices=node('div','h-links');
    const paint=()=>{
      choices.replaceChildren(...lists.map((p,i)=>{
        const link=node('a','',p.label);
        link.href=musicUrl+'playlist?list='+p.id;link.target='_blank';link.rel='noopener noreferrer';
        const remove=button('Remove',()=>{
          lists.splice(i,1);save('playlists',lists);paint();focus(choices.querySelector('a')||name);
        });
        const line=node('div','h-pair');line.append(link,remove);return line;
      }));
    };
    const entry=(id,label,max)=>{
      const el=node('input');el.id=id;el.setAttribute('aria-label',label);el.placeholder=label;el.maxLength=max;
      el.autocomplete='off';el.spellcheck=false;return el;
    };
    const name=entry('hName','Playlist name',64),url=entry('hURL','Playlist link or ID',1024);
    // Only an explicit paste in this field is processed. Parse detached,
    // inert markup for ordinary playlist anchors. No DOM, account, token,
    // remote image or track data is retained from the source page.
    let pending=[];
    const clearBatch=()=>{
      pending=[];
      name.hidden=false;url.readOnly=false;url.value='';
      note.textContent=tip;
      add.textContent='Pin playlist';cancel.textContent='Done';
      paint();
    };
    url.addEventListener('paste',event=>{
      const html=event.clipboardData?.getData('text/html');
      if(!html||html.length>2000000||pending.length)return;
      const fragment=document.createElement('template');
      fragment.innerHTML=html;
      const found=new Map();
      for(const anchor of fragment.content.querySelectorAll('a[href]')){
        const href=anchor.getAttribute('href').trim();
        const id=playlistId(href.startsWith('/playlist?')?musicUrl+href.slice(1):href);
        if(!id||found.has(id))continue;
        const label=(anchor.textContent.trim()||anchor.getAttribute('title')||'')
          .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,64);
        if(!label||/https?:|[?&](?:list|si|token)=/i.test(label))continue;
        found.set(id,{id,label});
        if(found.size===120)break;
      }
      if(!found.size)return;
      event.preventDefault();
      if(found.size===1){
        const first=found.values().next().value;
        if(!name.value.trim())name.value=first.label;
        url.value=musicUrl+'playlist?list='+first.id;
        return;
      }
      const fresh=[...found.values()].filter(v=>!lists.some(p=>p.id===v.id));
      pending=fresh.slice(0,24-lists.length);
      if(!pending.length){say(fresh.length?'Remove a pin to make room.':'These playlists are already pinned.');return;}
      note.textContent='Review the new playlist names. Your existing pins stay in place.';
      name.hidden=true;url.readOnly=true;
      url.value=pending.length+' of '+fresh.length+' new playlists fit';
      const preview=()=>{
        choices.replaceChildren(...pending.map((p,i)=>{
          const row=node('div','h-pair');
          row.append(node('strong','',p.label),button('Skip',()=>{
            pending.splice(i,1);
            if(!pending.length){clearBatch();focus(url);return;}
            preview();focus(choices.children[Math.min(i,pending.length-1)].lastChild);
          }));
          return row;
        }));
        url.value=pending.length+' of '+fresh.length+' selected';
        add.textContent='Pin '+pending.length+(pending.length===1?' playlist':' playlists');
      };
      preview();cancel.textContent='Cancel';focus(add);
    });
    const add=button('Pin playlist',()=>{
      if(pending.length){
        const all=[...pending,...lists];
        if(save('playlists',all)){
          lists.splice(0,lists.length,...all);
          name.value='';clearBatch();focus(choices.querySelector('a'));
        }
        return;
      }
      const id=playlistId(url.value);
      if(!name.value.trim()||!id){say('Enter a name and a YouTube Music playlist link.');return;}
      if(lists.length>=24&&!lists.some(p=>p.id===id)){say('Remove a pin first.');return;}
      const updated=[{id,label:name.value.trim()},...lists.filter(p=>p.id!==id)];
      if(save('playlists',updated)){lists.splice(0,lists.length,...updated);name.value=url.value='';paint();focus(choices.querySelector('a'));}
    },'h-primary');
    const actions=node('div','h-pair');
    const cancel=button('Done',()=>{if(!pending.length)return dismiss();clearBatch();focus(url);});
    actions.append(add,cancel);
    paint();box.append(title,note,choices,name,url,actions);focus(choices.querySelector('a')||name);
  }
  let entering=0;
  async function enterBay(from){
    const ticket=++entering,here=page,isGame=page==='games',revision=version;
    const current=()=>ticket===entering&&revision===version&&hub.open&&page===here&&!mode;
    try{
      if(isGame&&!gamesLoaded)await discover();
      const {openShelf}=await import('./screening.js');
      if(!current())return;
      const groups=filters().map(([title,films],i)=>({title,films,i})).filter(row=>row.films.length);
      if(!groups.length)return;
      const start=Math.max(0,groups.findIndex(row=>row.i===group));
      const dlg=openShelf({
        desk:true,games:isGame,groups,index:start,trigger:from,initial:from?.dataset.tile,
        poster:m=>{
          if(!isGame)return library.poster(m);
          if(!m.cover)return node('strong','',m.title);
          const img=node('img');img.src=m.cover;img.alt='';img.loading='lazy';return img;
        },
        caption:id=>isGame?'':library.caption(id),minutes:library.minutes,
        saved:id=>isGame?pins.has(id):library.saved(id),
        bookmark:id=>isGame?pin(games.find(game=>game.id===id)):library.bookmark(id),
        details:library.details,play:isGame?null:m=>{hub.close();library.play(m);},
        closed:(m,reason)=>{
          if(!current()||reason==='play')return;
          deck?.busy(false);
          if(reason==='game'||reason==='manage'){
            if(reason==='manage')save('library','covers');
            group=Math.max(0,filters().findIndex(([,list])=>list.some(v=>v.id===m.id)));
            browse(false);
            const tile=[...$('hCollection').children].find(el=>el.dataset.tile===m.id);
            focus(tile||$('hShelf'));
            if(reason==='game')inspect(m,false,tile||$('hShelf'));
          }else show('desk');
          update();
        }
      });
      if(dlg){
        serial++;clearTimeout(sessionTimer);closeDock();deck?.busy(true);
      }
    }catch{if(current())say('This shelf could not open. The covers are still available.');}
  }
  $('hShelf').onclick=()=>{save('library','shelf');enterBay($('hShelf'));};
  function show(view,aim=true){
    entering++;
    if(mode)dismiss();
    tune(false);
    page=view;hub.dataset.page=page;
    for(const name in pages)nav(name).setAttribute('aria-pressed',String(name===page));
    const grid=page==='movies'||page==='games',listen=page==='music';
    $('hBrowse').hidden=!grid;
    $('hLanding').hidden=grid;
    $('hClock').hidden=listen;
    $('hListenLibrary').hidden=$('hLists').hidden=!listen;
    $('hListen').hidden=!listen&&!!player;
    $('hLocal').hidden=!listen&&!!player&&!player.local;
    $('hKnobs').hidden=grid||hub.classList.contains('no-deck');
    if(page==='movies')libraryRows();
    if(grid){
      group=0;
      browse(aim);
      if(!gamesLoaded&&page==='games')discover();
      if(aim&&!hub.classList.contains('no-deck')&&read('library','shelf')==='shelf')enterBay(nav(view));
    }else{
      $('hCollection').replaceChildren();$('hFilters').replaceChildren();
      if(aim)focus(listen?(player?.toggle?$('htoggle'):$('hListen')):nav(page));
    }
    deck?.page(view);time();
  }
  // Row-aware navigation keeps the full case in view and retains the
  // column when moving through a multi-line grid.
  const interactive='button:enabled,a[href],input:enabled';
  function direction(dir){
    if(tuning&&document.activeElement===$('hWheel')){
      if(dir==='left'){if(!deck?.wheel('back'))tune(false);}
      else deck?.wheel(dir==='right'?'center':dir==='up'?-1:1);
      return;
    }
    const lines=[];
    const roots=mode?[$('hInspectCard')]:[q('.h-top'),$('hLive'),$('hTransport'),$('hActions'),$('hKnobs'),q('.h-heading'),$('hFilters'),$('hCollection'),q('.h-bottom')];
    for(const root of roots){
      if(!root?.getClientRects().length)continue;
      let y=-Infinity;
      for(const el of root.querySelectorAll(interactive)){
        if(!el.getClientRects().length)continue;
        const rect=el.getBoundingClientRect(),top=rect.y+rect.height/2;
        if(Math.abs(top-y)>14){lines.push([]);y=top;}
        lines.at(-1).push({el,center:rect.left+rect.width/2});
      }
    }
    const row=lines.findIndex(line=>line.some(n=>n.el===document.activeElement));
    if(row<0)return focus(mode?lines[0]?.[0]?.el:nav(page));
    const line=lines[row],col=line.findIndex(n=>n.el===document.activeElement);
    const dx=dir==='left'?-1:dir==='right'?1:0;
    if(dx){
      if(line[col+dx])return focus(line[col+dx].el);
      if(line[col].el.dataset.tile){
        const neighbor=lines[row+dx];
        if(neighbor?.[0].el.dataset.tile)focus(neighbor[dx===1?0:neighbor.length-1].el);
      }
    }else{
      const next=lines[row+(dir==='down'?1:-1)];
      if(!next)return;
      const center=line[col].center;
      const distance=n=>Math.abs(n.center-center);
      const nearest=next.reduce((a,b)=>distance(a)<distance(b)?a:b);
      focus(nearest.el);
    }
  }
  function back(){
    if(tuning){if(!deck?.wheel('back'))tune(false);return;}
    if(mode)dismiss();
    else if(page!=='desk')show('desk');
    else hub.close();
  }
  hub.direction=direction;hub.back=back;
  hub.gamepad=action=>{
    if(action==='select'||action==='back')return false;
    const step=action.startsWith('previous')?-1:1;
    const tile=document.activeElement?.dataset.tile;
    if(action==='bookmark'){
      if(mode==='game')$('hPin').click();
      else if(!mode&&tile){
        if(page==='games')pin(games.find(g=>g.id===tile));
        else{library.bookmark(tile);say(library.saved(tile)?'Saved for later.':'Removed from Saved for later.');}
      }else if(!mode)control('toggle');
    }else if(!mode){
      if(action.endsWith('Shelf')){
        const list=Object.keys(pages);show(list[(list.indexOf(page)+step+list.length)%list.length]);
      }else if(action.endsWith('Page')){
        if(page==='movies'||page==='games'){
          const n=filters().length;if(n){group=(group+step+n)%n;browse();}
        }else control(step===1?'next':'previous');
      }else if(action==='search')$('hExpand').click();
      else if(action==='audio')color(true);
      else if(action==='subtitles'){if(tuning)tune(false);deck?.flip();}
    }
    return true;
  };
  function fallback(){
    hub.classList.add('no-deck');
    $('hKnobs').hidden=true;deck=undefined;
  }
  async function open(){
    if(hub.open||document.querySelector('dialog[open]'))return;
    misses=0;confirmedAt=-Infinity;
    const revision=++version;
    document.title='Goster Home Library';
    document.querySelector('link[rel="icon"]').href='library-mark.svg';
    $('toolsMenu').open=false;
    hub.classList.remove('no-deck');
    const next=node('canvas');next.id='hDeck';next.setAttribute('aria-hidden','true');$('hDeck').replaceWith(next);
    pending=null;games=[];gamesLoaded=false;rows=[];player=choice=undefined;tracks=[];
    $('hMessage').hidden=true;
    color();transport();
    hub.showModal();show('desk');libraryRows();arcade();discover();
    clock=setInterval(time,1000);update();
    if(!window.gmSynced){
      let retries=0;
      ready=setInterval(()=>{
        if(window.gmSynced||++retries>100){
          clearInterval(ready);libraryRows();if(page==='movies')browse(false);
        }
      },150);
    }
    try{
      const module=await import('./desktop-deck.js');
      if(revision!==version||!hub.open)return;
      backSide=false;flipLabel();
      deck=module.mount(next,{room:rooms[room][0],failed:fallback,playerAction,announce,
        onSide:back=>{backSide=back;tune(false);flipLabel();}});
      switchPlayer(instrument,false);
      deck.page(page);if(mode)deck.busy(true);if(sleeve)renderSleeve();time();
    }catch{fallback();}
  }
  const moviesTitle=document.title;
  hub.addEventListener('close',()=>{
    if(hub.open)return;
    if(mode)dismiss();
    closeDock();
    document.title=moviesTitle;
    document.querySelector('link[rel="icon"]').href='brand-mark.svg';
    ++serial;++version;++loadTicket;files?.close();files=null;
    clearTimeout(sessionTimer);clearInterval(clock);clearInterval(ready);
    deck?.dispose();deck=null;
    $('hCollection').replaceChildren();$('hFilters').replaceChildren();$('hArcade').replaceChildren();$('hRecall').replaceChildren();
    games=[];tracks=[];player=undefined;items=[];rows=[];transport();
    if(/^#desktop(?:\/|$)/.test(location.hash))history.replaceState(null,'',location.pathname+location.search);
    window.dispatchEvent(new Event('gm-home-closed'));
    if(!document.querySelector('dialog[open]'))focus($('toolsMenu').querySelector('summary'));
  });
  hub.addEventListener('cancel',e=>{e.preventDefault();back();});
  hub.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input'))return;
    if(e.key.startsWith('Arrow')){e.preventDefault();direction(e.key.slice(5).toLowerCase());}
    if(!mode&&(e.key==='PageUp'||e.key==='PageDown')){e.preventDefault();hub.gamepad(e.key==='PageUp'?'previousShelf':'nextShelf');}
  });
  $('hExpand').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{say('Use F11 to switch full screen in this window.');}
  };
  document.addEventListener('fullscreenchange',()=>$('hExpand').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Enter full screen'));
  document.addEventListener('visibilitychange',()=>{
    if(!hub.open)return;
    serial++;clearTimeout(sessionTimer);
    if(!document.hidden||docked()){time();update();}
  });
  window.addEventListener('focus',()=>{if(active())update();});
  $('hClose').onclick=()=>hub.close();
  $('hRoom').onclick=()=>color(true);
  $('hRetry').onclick=()=>{
    const retry=$('hRetry');
    if(!active()||retry.hasAttribute('aria-busy'))return;
    retry.setAttribute('aria-busy','true');retry.textContent='Checking…';update();
  };
  $('hFlip').onclick=()=>deck?.flip();
  $('hRescan').onclick=()=>discover();
  $('hLink').onclick=()=>discover('choose');
  $('hMovies').onclick=()=>{hub.close();window.GosterMoviesNavigation.goHome();};
  $('hLists').onclick=playlists;
  $('hSource').onclick=()=>{if(player?.local)return eject();choice=tracks[(tracks.indexOf(player)+1)%tracks.length]?.id;transport();};
  for(const name in pages)nav(name).onclick=()=>show(name);
  for(const b of hub.querySelectorAll('[data-control]'))b.onclick=()=>control(b.dataset.control);
  async function launch(){
    const target=location.hash;
    const match=/^#desktop(?:\/(music|movies|games(?:\/([a-f0-9]{64}))?))?$/.exec(target);
    if(!match)return;
    // Resolve the local game's ID against a fresh scan. The URL never
    // accepts a command or a path, and only Play in the dialog can run it.
    if(document.querySelector('dialog[open]:not(#gosterHome)'))return;
    const active=hub.open;
    if(!active)open();
    if(!hub.open)return;
    if(!match[1]){if(active)show('desk');return;}
    if(!match[2])return show(match[1]);
    show('games',false);
    const batch=version;
    await discover();
    if(!hub.open||page!=='games'||version!==batch||location.hash!==target||mode)return;
    const item=games.find(g=>g.id===match[2]);
    if(item)inspect(item,false,nav('games'));
    else say('This game is no longer in your installed library.');
  }
  window.addEventListener('hashchange',launch);
  window.addEventListener('DOMContentLoaded',launch,{once:true});
})();
