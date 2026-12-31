// The cabinet is another view of the current rows. It never maintains a
// second watchlist or invents a playback route. Titles are opened in place.
import {loadWrap,saveWrap} from './sleeves.js';

// Only a local desktop tab may hold one empty room between visits. Give
// the GPU back immediately on playback, backgrounding or navigation.
let spare;
function putAway(gl,canvas,reason){
  spare?.end();
  const player=document.getElementById('playerDialog');
  if(!gl||['game','play'].includes(reason)||document.hidden||player?.open||
      !document.querySelector('meta[name="goster-desktop"]')||!gl.park()){
    gl?.dispose();return;
  }
  canvas.remove();
  const ctrl=new AbortController(),options={signal:ctrl.signal};
  function end(take=false){
    clearTimeout(timer);observer.disconnect();ctrl.abort();spare=null;
    if(take!==true)gl.dispose();
  }
  const observer=new MutationObserver(()=>{if(player?.open)end();});
  if(player)observer.observe(player,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',end,options);
  window.addEventListener('pagehide',end,options);
  const timer=setTimeout(end,20000);
  spare={gl,canvas,end};
}

export function openShelf({groups,index,initial,trigger,poster,details,play,saved,bookmark,caption,minutes,desk,games=false,closed}) {
  if(!groups.length||document.querySelector(desk?'dialog[open]:not(#gosterHome)':'dialog[open]'))return;
  const dlg=document.createElement('dialog');
  dlg.id='cabinet';dlg.setAttribute('aria-labelledby','cabinetName');
  dlg.innerHTML=`
    <canvas aria-hidden="true"></canvas>
    <div class="cab-light" role="status">Opening the shelf</div>
    <header>
      <div class="cab-brand"><img src="brand-home.svg" alt=""><span>GosterMovies</span></div>
      <div class="cab-rooms">
        <button data-op="room-prev" aria-label="Previous room"><svg class="icon"><use href="#i-back"/></svg></button>
        <button data-op="room" title="Choose a room" aria-label="Choose a room"></button>
        <button data-op="room-next" aria-label="Next room"><svg class="icon"><use href="#i-next"/></svg></button>
      </div>
      <div class="cab-tools">
        <button data-op="manage" hidden>Library</button>
        <button data-op="shuffle" aria-label="Pick another case" title="Pick another case"><svg viewBox="0 0 24 24" class="icon" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3"/></svg></button>
        <button data-op="layout" aria-label="Switch between shelf and covers"><svg class="icon"><use href="#i-grid"/></svg><span>Covers</span></button>
        <button data-op="close" aria-label="Leave 3D shelf"><svg class="icon"><use href="#i-close"/></svg></button>
      </div>
    </header>
    <div class="cab-group">
      <button data-op="previous" aria-label="Previous shelf"><svg class="icon"><use href="#i-back"/></svg></button>
      <button id="cabinetName" data-op="group" aria-label="Choose a shelf"></button>
      <button data-op="next" aria-label="Next shelf"><svg class="icon"><use href="#i-next"/></svg></button>
    </div>
    <button data-op="stage" id="shelfInspect"><span class="sr-only">Explore selected title</span></button>
    <button data-op="left" class="cab-left" aria-label="Previous case"><svg class="icon"><use href="#i-back"/></svg></button>
    <button data-op="right" class="cab-right" aria-label="Next case"><svg class="icon"><use href="#i-next"/></svg></button>
    <i class="cab-marker" hidden aria-hidden="true"></i>
    <div class="cab-annotation" hidden><b></b><span></span></div>
    <div class="cab-inspect" hidden>
      <button data-op="wrap" aria-label="Jacket artwork options"></button>
      <button data-op="turn">Turn over</button>
      <button data-op="put">Put back</button>
    </div>
    <div class="cab-tray" hidden></div>
    <footer>
      <div class="cab-copy" aria-live="polite" aria-atomic="true">
        <small></small><h2></h2><p></p>
      </div>
      <div class="cab-actions">
        <button data-op="play"><svg class="icon"><use href="#i-play"/></svg><span>Play</span></button>
        <button data-op="case">Open case</button>
        <button data-op="details">Explore title</button>
        <button data-op="save" aria-label="Save for later"><svg class="icon"><use href="#i-bookmark"/></svg></button>
      </div>
    </footer>
    <div class="cab-help">← → Browse   ·   Enter Open   ·   Esc Back</div>
    <div class="cab-pop" hidden><h2></h2><div></div><input type="file" data-import hidden accept="image/png,image/jpeg,image/webp"><button data-op="dismiss">Done</button></div>`;
  document.body.append(dlg);
  const find=selector=>dlg.querySelector(selector),op=name=>find('[data-op="'+name+'"]');
  const reusable=spare?.gl.live?spare:null;
  spare?.end(!!reusable);
  if(reusable){
    reusable.canvas.hidden=false;
    find('canvas').replaceWith(reusable.canvas);
  }
  const canvas=find('canvas'),stage=op('stage'),tray=find('.cab-tray'),pop=find('.cab-pop');
  const annotation=find('.cab-annotation'),inspect=find('.cab-inspect');
  op('manage').hidden=!desk;
  op('manage').textContent=games?'Manage':'Library';
  op('manage').title='Open the cover library and remember this view. Choose 3D shelf there to switch back.';
  if(games){
    find('.cab-brand span').textContent='Goster Games';
    op('details').textContent='Game options';
    dlg.classList.add('is-games');
  }
  const rooms=window.GosterLooks.roomNames;
  let room=desk?'reading':window.GosterLooks.room();
  try{const latest=localStorage.getItem('gm-cabinet-v1');if(rooms.some(([id])=>id===latest))room=latest;}catch{}
  const label=()=>rooms.find(([id])=>id===room)?.[1];
  const group=()=>groups[index],titles=()=>group().films;
  let pos=Math.max(0,titles().findIndex(m=>m.id===initial));
  let gl=null,posters=false,unavailable=false,action='',drag,ignore=false,hover=-1,scrollAt=0,inspection='';
  const guard=new AbortController(),signal=guard.signal;
  const count=()=>matchMedia('(max-aspect-ratio: 24/25)').matches?7:14;
  const movie=()=>titles()[pos];
  const stageFocus=()=>posters?tray.children[pos]:stage;
  const wrap=(n,max)=>(n+max)%max;
  function focus(node){
    if(!node||node.hidden||node.disabled)return;
    node.focus({preventScroll:true});
    if(tray.contains(node)||pop.contains(node))node.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  const marker=find('.cab-marker');
  function placeMarker(x,y){
    const hide=posters||!!inspection||!!unavailable||!(x>0&&x<1&&y>0&&y<.92);
    if(marker.hidden!==hide)marker.hidden=hide;
    if(!hide)marker.style.translate=(100*x).toFixed(3)+'vw '+(100*y).toFixed(3)+'dvh';
  }
  function update(){
    const m=movie(),mark=saved(m.id);
    const playhead=caption(m.id);
    const parts=games?[m.store,mark?'Pinned':'Installed']:[m.year,m.type==='series'?'Series':minutes(m)||'Movie',...(m.genres||[]).slice(0,2)];
    op('room').textContent=label();
    marker.hidden=posters||!!inspection||!!unavailable;
    op('group').textContent=group().title;
    op('group').setAttribute('aria-label',group().title+' · Choose a shelf');
    for(const k of ['previous','next','group'])op(k).disabled=groups.length===1;
    stage.setAttribute('aria-label',(inspection==='open'?'Explore ':'Open case for ')+m.title+' · '+(pos+1)+' of '+titles().length);
    dlg.dataset.inspection=inspection||'none';
    inspect.hidden=!inspection||posters;
    op('case').hidden=posters;
    op('case').textContent=inspection==='open'?'View cover':'Open case';
    op('turn').textContent=inspection==='back'?'Front cover':'Turn over';
    op('shuffle').disabled=titles().length<2;
    find('.cab-copy small').textContent=String(pos+1).padStart(2,'0')+'  /  '+titles().length+'     ·     '+parts.filter(Boolean).join('  ·  ');
    find('.cab-copy h2').textContent=m.title;
    find('.cab-copy p').textContent=m.description||'';
    op('play').hidden=!play;
    op('play').querySelector('span').textContent=playhead?'Resume '+playhead:'Play';
    op('save').setAttribute('aria-pressed',String(!!mark));
    op('save').setAttribute('aria-label',games?(mark?'Unpin game':'Pin game'):mark?'Remove from watchlist':'Save for later');
    dlg.dataset.room=room;dlg.dataset.position=pos;dlg.dataset.page=Math.floor(pos/count());
    if(!posters&&gl){
      const start=Math.floor(pos/count())*count();
      gl.render(room,titles().slice(start,start+count()),pos-start,start,inspection,loadWrap);
    }
    if(posters){
      tray.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
      tray.children[pos]?.setAttribute('aria-pressed','true');
    }
    hints();
  }
  function hints(){
    find('.cab-help').textContent=unavailable?'Showing covers on this device':window.gmPadActive?.()?
      (posters||inspection==='open'?'A  Details':'A  Open case')+'     B  Back     X  '+(games?'Pin':'Save')+'     Y  Covers     LB / RB  Shelf     LT / RT  Page     L3  Flip':
      matchMedia('(pointer:coarse)').matches?(inspection?'Swipe to turn over  ·  Tap outside to return':'Swipe to browse   ·   Tap a case to inspect'):
      posters?'← →  Browse     Enter  Details     Esc  Back':'← →  Browse     Enter  '+(inspection==='open'?'Details':'Open case')+'     F  Turn over     Esc  Back';
  }
  function artLabel(key){
    op('wrap').textContent=({scan:'Full sleeve',personal:'Your scan',jacket:'Custom jacket',type:'Title edition'})[key]+'  ···';
  }
  function unhover(){hover=-1;gl?.point(null);annotation.hidden=true;}
  function present(value){
    if(posters||!pop.hidden)return;
    unhover();inspection=value;update();focus(stage);
  }
  function flip(){present(inspection==='back'?'front':'back');}
  let reader;
  function wrapOptions(message=''){
    action='wrap';
    const box=pop.querySelector('div');box.replaceChildren();box.classList.remove('is-rooms');
    pop.querySelector('.cab-sheet')?.remove();
    pop.classList.add('cab-reader');
    const type=canvas.dataset.jacket;
    const title=pop.querySelector('h2');
    title.textContent=message||movie().title;
    const print=gl?.jacket();
    let first;
    if(print){
      const view=document.createElement('canvas'),ctx=view.getContext('2d');
      const sheet=document.createElement('section');
      sheet.className='cab-sheet';sheet.append(view);pop.prepend(sheet);
      view.setAttribute('role','img');
      const buttons=[],labels=['Full jacket','Back','Front'];
      const zoom=document.createElement('button');zoom.type='button';
      let enlarged=false,x=.5,y=.5,dragging;
      function center(u,v){
        x=Math.max(0,Math.min(u,1));y=Math.max(0,Math.min(v,1));
        view.style.transformOrigin=(x*100)+'% '+(y*100)+'%';
      }
      function magnify(value,u=.5,v=.5){
        enlarged=value;center(u,v);
        zoom.setAttribute('aria-pressed',String(enlarged));
        zoom.textContent=enlarged?'Zoom out':'Zoom in';
        sheet.classList.toggle('closer',enlarged);
      }
      zoom.onclick=()=>magnify(!enlarged);
      view.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary)return;
        const a=view.getBoundingClientRect();
        dragging={u:x,v:y,x:e.clientX,y:e.clientY,box:a,move:false};
        view.setPointerCapture(e.pointerId);
      };
      view.onpointermove=e=>{
        if(!dragging||!e.isPrimary||!enlarged)return;
        const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
        if(Math.hypot(dx,dy)>4)dragging.move=true;
        if(dragging.move)center(dragging.u-2*dx/dragging.box.width,dragging.v-2*dy/dragging.box.height);
      };
      view.onpointerup=e=>{
        if(!dragging||!e.isPrimary)return;
        const {move,box}=dragging;dragging=null;
        if(!move){
          magnify(!enlarged,(e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height);
          focus(zoom);
        }
      };
      view.onlostpointercapture=()=>{dragging=null;};
      reader={
        back(){if(!enlarged)return false;magnify(false);focus(zoom);return true;},
        pan(key){
          if(!enlarged||document.activeElement!==zoom)return false;
          center(x+(key==='left'?-.14:key==='right'?.14:0),y+(key==='up'?-.14:key==='down'?.14:0));return true;
        }
      };
      function read(part){
        magnify(false);
        const faces=part?[print[part===1?0:2]]:print;
        view.height=Math.max(...faces.map(face=>face.height));
        const widths=faces.map(face=>Math.round(face.width*view.height/face.height));
        view.width=widths.reduce((a,b)=>a+b,0);
        let x=0;
        for(const [i,face] of faces.entries()){
          ctx.drawImage(face,x,0,widths[i],view.height);x+=widths[i];
        }
        view.setAttribute('aria-label',movie().title+' · '+labels[part]);
        buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===part)));
      }
      for(const [i,name] of labels.entries()){
        const b=document.createElement('button');b.textContent=name;b.type='button';
        b.onclick=()=>read(i);buttons.push(b);box.append(b);
      }
      first=buttons[0];
      box.append(zoom);read(0);
    }
    const text=document.createElement('p');
    text.textContent=({scan:'Scanned edition',personal:'Your sleeve',jacket:'Custom jacket',type:'Title edition'}[type]||'Case artwork')+
      '  ·  Import with the back on the left. Your scans stay in this browser.';
    const pick=document.createElement('button');pick.textContent='Choose a sleeve';
    pick.onclick=()=>find('[data-import]').click();box.append(pick);
    if(type==='personal'){
      const revert=document.createElement('button');revert.textContent='Use original artwork';
      revert.onclick=()=>replaceScan(null);box.append(revert);
    }
    box.append(text);
    pop.hidden=false;gl?.pause(true);for(const el of dlg.children)if(el!==pop)el.inert=true;
    focus(first||pick);
  }
  async function replaceScan(file){
    try{await saveWrap(movie(),file);if(signal.aborted)return;gl?.refresh();dismiss();update();}
    catch(e){wrapOptions(e.message||'Could not save sleeve');}
  }
  find('[data-import]').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)replaceScan(file);};
  function buildTray(){
    tray.replaceChildren();
    if(!posters)return;
    for (const [i,m] of titles().entries()){
      const b=document.createElement('button');b.type='button';b.dataset.index=i;
      const frame=document.createElement('span'),line=document.createElement('strong');
      frame.append(poster(m));line.textContent=m.title;b.append(frame,line);
      b.addEventListener('focus',()=>{if(pos!==i){pos=i;update();}});
      b.onclick=()=>{pos=i;update();openTitle();};
      tray.append(b);
    }
  }
  function setLayout(grid){
    unhover();inspection='';
    posters=grid||unavailable;
    dlg.classList.toggle('show-covers',posters);
    stage.hidden=canvas.hidden=op('left').hidden=op('right').hidden=posters;
    op('layout').disabled=unavailable;
    op('layout').querySelector('span').textContent=posters?'3D shelf':'Covers';
    op('layout').querySelector('use').setAttribute('href',posters?'#i-shelf':'#i-grid');
    tray.hidden=!posters;
    gl?.pause(posters);
    buildTray();update();focus(stageFocus());
  }
  function fallback(){
    if(signal.aborted||unavailable)return;
    unavailable=true;gl?.dispose();gl=null;
    setLayout(true);
  }
  function change(n){
    if(!pop.hidden)return;
    unhover();
    pos=wrap(pos+n%titles().length,titles().length);
    update();focus(stageFocus());
  }
  function shelf(destination){
    unhover();inspection='';
    if(destination!==index){index=destination;pos=0;buildTray();}
    update();focus(stageFocus());
  }
  function setRoom(id){
    room=id;
    try{localStorage.setItem('gm-cabinet-v1',room);}catch{}
    update();
  }
  function choose(which){
    action=which;
    const gallery=which==='room',list=gallery?rooms.map(x=>x[1]):groups.map(g=>g.title);
    pop.querySelector('h2').textContent=gallery?'Choose a room':'Your shelves';
    const box=pop.querySelector('div');box.replaceChildren();box.classList.toggle('is-rooms',gallery);
    const selected=gallery?rooms.findIndex(([id])=>id===room):index;
    for(const [i,title] of list.entries()){
      const b=document.createElement('button');b.type='button';b.textContent=title;
      b.setAttribute('aria-pressed',String(i===selected));
      if(gallery){
        const img=document.createElement('img');img.src='set-'+rooms[i][0]+'.webp';img.alt='';b.prepend(img);
      }else{
        const small=document.createElement('small');small.textContent=groups[i].films.length;b.append(small);
      }
      b.onclick=()=>{dismiss();if(gallery)setRoom(rooms[i][0]);else shelf(i);focus(stageFocus());};
      box.append(b);
    }
    gl?.pause(true);pop.hidden=false;
    for (const el of dlg.children)if(el!==pop)el.inert=true;
    focus(box.children[selected]);
  }
  function dismiss(){
    pop.hidden=true;for(const el of dlg.children)el.inert=false;
    if(action==='wrap'){
      reader=null;pop.querySelector('.cab-sheet')?.remove();
      pop.classList.remove('cab-reader');
      pop.querySelector('div').replaceChildren();
    }
    gl?.pause(posters);focus(op(action));action='';
  }
  function back(){
    if(reader?.back())return;
    if(!pop.hidden)dismiss();
    else if(inspection)present('');
    else if(posters&&!unavailable)setLayout(false);
    else dlg.close();
  }
  function openTitle(){
    if(games){dlg.close('game');return;}
    const film=document.getElementById('filmDialog');
    gl?.pause(true);details(movie().id);
    if(!film.open){gl?.pause(posters);return;}
    film.addEventListener('close',()=>{
      const adjacent=film.querySelector('#detailPoster [data-art-id]')?.dataset.artId;
      const at=titles().findIndex(m=>m.id===adjacent);if(at>=0)pos=at;
      gl?.pause(posters);update();focus(stageFocus());
    },{once:true,signal});
  }
  function activate(task){
    switch(task){
      case 'left': return change(-1);
      case 'right': return change(1);
      case 'room-prev':case 'room-next':{
        const i=rooms.findIndex(([id])=>id===room);
        return setRoom(rooms[wrap(i+(task==='room-prev'?-1:1),rooms.length)][0]);
      }
      case 'room':case 'group':return choose(task);
      case 'previous':case 'next':return shelf(wrap(index+(task==='previous'?-1:1),groups.length));
      case 'close':return dlg.close();
      case 'manage':return dlg.close('manage');
      case 'details':return openTitle();
      case 'case':return present(inspection==='open'?'front':'open');
      case 'put':return present('');
      case 'turn':return flip();
      case 'shuffle':return change(1+Math.floor(Math.random()*(titles().length-1)));
      case 'wrap':return wrapOptions();
      case 'save':bookmark(movie().id);return update();
      case 'play':{
        const chosen=movie();
        dlg.close('play');
        return play?.(chosen);
      }
      case 'layout':return setLayout(!posters);
      case 'dismiss':return dismiss();
    }
  }
  function direction(key){
    const el=document.activeElement,h=key==='left'||key==='right',delta=key==='right'||key==='down'?1:-1;
    const row=selector=>[...dlg.querySelectorAll(selector)].filter(b=>!b.disabled&&!b.hidden&&b.getClientRects().length);
    const clamp=(n,max)=>Math.min(max-1,Math.max(0,n));
    const adjacent=(list,i,step)=>focus(list[clamp(i+step,list.length)]);
    if(!pop.hidden) {
      if(reader?.pan(key))return;
      const list=row('.cab-pop>div button');
      const columns=action==='wrap'?1:getComputedStyle(pop.querySelector('div')).gridTemplateColumns.split(' ').length;
      const index=list.indexOf(el),step=delta*(h?1:columns);
      if(index<0)return focus(list.at(-1));
      if(index+step>=list.length)return focus(op('dismiss'));
      return adjacent(list,index,step);
    }
    const upper=row('header button'),groups=row('.cab-group button'),bottom=row('footer button');
    if(tray.contains(el)){
      const columns=getComputedStyle(tray).gridTemplateColumns.split(' ').length;
      if(!h&&delta<0&&pos<columns)return focus(groups[1]||upper[1]);
      if(!h&&delta>0&&pos+columns>=titles().length)return focus(bottom[0]);
      return change(delta*(h?1:columns));
    }
    const controls=[...groups,...row('.cab-inspect button')];
    const oneRow=controls.length&&Math.abs(upper[0].getBoundingClientRect().top-controls[0].getBoundingClientRect().top)<18;
    const lines=[...(oneRow?[[...upper,...controls].sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left)]:
      [upper,...(controls.length?[controls]:[])]),[stageFocus()],bottom];
    const k=lines.findIndex(a=>a.includes(el));
    if(k<0)return focus(stageFocus());
    if(h){
      if(el===stage)return change(delta);
      return adjacent(lines[k],lines[k].indexOf(el),delta);
    }
    const line=lines[clamp(k+delta,lines.length)];
    if(line!==lines[k]){
      const mid=(oneRow&&line===lines[0])?(inspection?op('turn'):groups.find(g=>g===op('group'))):null;
      focus(line===bottom?line[0]:mid||line[Math.floor((line.length-1)*.5)]);
    }
  }
  function gamepad(task){
    if(task==='back'){back();return true;}
    if(!pop.hidden)return task!=='select';
    if(task==='search'){activate('layout');return true;}
    if(task==='audio'&&!posters){flip();return true;}
    if(task==='bookmark'){activate('save');return true;}
    if(task==='previousShelf'||task==='nextShelf'){activate(task==='nextShelf'?'next':'previous');return true;}
    if(task==='previousPage'||task==='nextPage') {
      const start=Math.floor(pos/count())*count();
      const to=task==='nextPage'?start+count()<titles().length?start+count():0:
        start?start-count():Math.floor((titles().length-1)/count())*count();
      change(to-pos);return true;
    }
    if(task==='subtitles'){choose('room');return true;}
    return false;
  }
  for(const b of dlg.querySelectorAll('[data-op]'))b.onclick=()=>activate(b.dataset.op);
  function hoverAt(e){
    const at=gl?.point(e)??-1;
    if(at===hover)return;
    hover=at;
    stage.style.cursor=at>=0?'pointer':'grab';
    const title=titles()[Math.floor(pos/count())*count()+at];
    annotation.hidden=at<0||!!inspection||!title||e.pointerType==='touch';
    if(annotation.hidden)return;
    annotation.querySelector('b').textContent=title.title;
    annotation.querySelector('span').textContent=[title.store||title.year,...(title.genres||[]).slice(0,1)].filter(Boolean).join('  ·  ');
    annotation.style.left=Math.max(16,Math.min(84,100*e.clientX/innerWidth))+'%';
  }
  stage.onpointerdown=e=>{
    if(e.button!==0)return;
    drag={x:e.clientX,id:e.pointerId,turning:!!inspection&&gl?.hit(e)===pos%count(),distance:0};ignore=false;
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove=e=>{
    if(!drag)return hoverAt(e);
    if(e.pointerId!==drag.id)return;
    const dist=e.clientX-drag.x;
    if(drag.turning){
      drag.distance=dist;
      if(Math.abs(dist)>6){ignore=true;gl?.hold(dist/(stage.offsetWidth*.29));}
      return;
    }
    if(Math.abs(dist)>Math.max(38,stage.offsetWidth*.059)){
      change(dist<0?1:-1);
      drag.x=e.clientX;ignore=true;
    }
  };
  stage.onpointercancel=()=>{drag=null;gl?.hold(0);ignore=true;};
  stage.onpointerup=()=>{
    if(drag?.turning){
      gl?.hold(0);
      if(Math.abs(drag.distance)>Math.max(38,stage.offsetWidth*.087))flip();
    }
    drag=null;
  };
  stage.onpointerleave=unhover;
  stage.onclick=e=>{
    if(e.detail&&ignore){ignore=false;return;}
    const at=e.detail?gl?.hit(e)??-1:-1;
    if(inspection&&e.detail&&at!==pos%count())return present('');
    if(at>=0){
      const n=Math.floor(pos/count())*count()+at;
      if(n!==pos)pos=n;
    }else if(e.detail)return;
    if(inspection==='open')openTitle();else present('open');
  };
  stage.onwheel=e=>{
    e.preventDefault();
    const amount=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(performance.now()-scrollAt>160&&Math.abs(amount)>2){change(Math.sign(amount));scrollAt=performance.now();}
  };
  dlg.onkeydown=e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!e.repeat)back();return;}
    if(e.key.toLowerCase()==='f'&&pop.hidden&&!posters&&!e.repeat){e.preventDefault();flip();}
    const dir={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[e.key];
    if(dir){e.preventDefault();direction(dir);}
    if(['PageDown','PageUp'].includes(e.key)){e.preventDefault();gamepad(e.key==='PageDown'?'nextPage':'previousPage');}
  };
  dlg.oncancel=e=>{e.preventDefault();back();};
  dlg.onclose=()=>{
    guard.abort();putAway(gl,canvas,dlg.returnValue);gl=null;dlg.remove();
    closed?.(movie(),dlg.returnValue);
    dispatchEvent(new Event('gm-cabinet-closed'));
    if(!document.querySelector('dialog[open]')&&trigger?.isConnected)trigger.focus({preventScroll:true});
    dispatchEvent(new Event('resize'));
  };
  dlg.direction=direction;dlg.gamepad=gamepad;dlg.back=back;
  window.addEventListener('resize',()=>{if(dlg.open)update();},{signal});
  dlg.showModal();focus(stage);update();
  if(reusable){
    gl=reusable.gl;
    try{gl.reuse(fallback,artLabel,placeMarker);gl.pause(false);update();}catch{fallback();}
  }else{
    // Start the context while the room materials decode in parallel.
    const materials=import('./studio-light.js').then(({roomImages})=>roomImages(room)).catch(()=>null);
    const ready=Promise.race([materials,new Promise(done=>setTimeout(done,450))]);
    import('./shelf-stage.js').then(async({mount})=>{
      if(signal.aborted)return;
      gl=mount(canvas,fallback,artLabel,placeMarker);
      await ready;
      if(signal.aborted||!gl)return;
      gl.pause(posters||!pop.hidden);
      update();
    }).catch(fallback);
  }
  return dlg;
}
