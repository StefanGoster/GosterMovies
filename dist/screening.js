// The cabinet is another view of the current rows. It never maintains a
// second watchlist or invents a playback route. Titles are opened in place.
export function openShelf({groups,index,initial,trigger,poster,details,play,saved,bookmark,caption,minutes}) {
  if(!groups.length||document.querySelector('dialog[open]'))return;
  const dlg=document.createElement('dialog');
  dlg.id='cabinet';dlg.setAttribute('aria-labelledby','cabinetName');
  dlg.innerHTML=`
    <canvas aria-hidden="true"></canvas>
    <header>
      <div class="cab-brand"><img src="brand-mark.svg" alt=""><span>GosterMovies</span></div>
      <div class="cab-rooms">
        <button data-op="room-prev" aria-label="Previous room"><svg class="icon"><use href="#i-back"/></svg></button>
        <button data-op="room" title="Choose a room" aria-label="Choose a room"></button>
        <button data-op="room-next" aria-label="Next room"><svg class="icon"><use href="#i-next"/></svg></button>
      </div>
      <div class="cab-tools">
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
    <div class="cab-tray" hidden></div>
    <footer>
      <div class="cab-copy" aria-live="polite" aria-atomic="true">
        <small></small><h2></h2><p></p>
      </div>
      <div class="cab-actions">
        <button data-op="play"><svg class="icon"><use href="#i-play"/></svg><span>Play</span></button>
        <button data-op="details">Explore title</button>
        <button data-op="save" aria-label="Save for later"><svg class="icon"><use href="#i-bookmark"/></svg></button>
      </div>
    </footer>
    <div class="cab-help">← → Browse   ·   Enter Open   ·   Esc Back</div>
    <div class="cab-pop" hidden><h2></h2><div></div><button data-op="dismiss">Done</button></div>`;
  document.body.append(dlg);
  const find=selector=>dlg.querySelector(selector),op=name=>find('[data-op="'+name+'"]');
  const canvas=find('canvas'),stage=op('stage'),tray=find('.cab-tray'),pop=find('.cab-pop');
  const rooms=window.GosterLooks.roomNames;
  let room=window.GosterLooks.room();
  try{const latest=localStorage.getItem('gm-cabinet-v1');if(rooms.some(([id])=>id===latest))room=latest;}catch{}
  const label=()=>rooms.find(([id])=>id===room)?.[1];
  const group=()=>groups[index],titles=()=>group().films;
  let pos=Math.max(0,titles().findIndex(m=>m.id===initial));
  let gl=null,posters=false,unavailable=false,action='',drag,ignore=false,hover,scrollAt=0;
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
  function update(){
    const m=movie(),mark=saved(m.id);
    const playhead=caption(m.id);
    const parts=[m.year,m.type==='series'?'Series':minutes(m)||'Movie',...(m.genres||[]).slice(0,2)];
    op('room').textContent=label();
    op('group').textContent=group().title;
    op('group').setAttribute('aria-label',group().title+' · Choose a shelf');
    for(const k of ['previous','next','group'])op(k).disabled=groups.length===1;
    stage.setAttribute('aria-label','Explore '+m.title+' · '+(pos+1)+' of '+titles().length);
    find('.cab-copy small').textContent=String(pos+1).padStart(2,'0')+'  /  '+titles().length+'     ·     '+parts.filter(Boolean).join('  ·  ');
    find('.cab-copy h2').textContent=m.title;
    find('.cab-copy p').textContent=m.description||'';
    op('play').hidden=!play;
    op('play').querySelector('span').textContent=playhead?'Resume '+playhead:'Play';
    op('save').setAttribute('aria-pressed',String(!!mark));
    op('save').setAttribute('aria-label',mark?'Remove from watchlist':'Save for later');
    dlg.dataset.room=room;dlg.dataset.position=pos;dlg.dataset.page=Math.floor(pos/count());
    if(!posters&&gl){
      const start=Math.floor(pos/count())*count();
      gl.render(room,titles().slice(start,start+count()),pos-start,start);
    }
    if(posters){
      tray.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
      tray.children[pos]?.setAttribute('aria-pressed','true');
    }
    hints();
  }
  function hints(){
    find('.cab-help').textContent=unavailable?'Showing covers on this device':window.gmPadActive?.()?
      'A  Open     B  Back     X  Save     Y  Switch view     LB / RB  Shelf     LT / RT  Page':
      matchMedia('(pointer:coarse)').matches?'Swipe to browse   ·   Tap a case to inspect':'← →  Browse     ↑ ↓  Controls     Enter  Open     Esc  Back';
  }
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
    pos=wrap(pos+n%titles().length,titles().length);
    update();focus(stageFocus());
  }
  function shelf(destination){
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
    gl?.pause(posters);focus(op(action));action='';
  }
  function back(){
    if(!pop.hidden)dismiss();
    else if(posters&&!unavailable)setLayout(false);
    else dlg.close();
  }
  function openTitle(){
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
      case 'details':return openTitle();
      case 'save':bookmark(movie().id);return update();
      case 'play':{
        const chosen=movie();
        dlg.close();
        return play?.(chosen);
      }
      case 'layout':return setLayout(!posters);
      case 'dismiss':return dismiss();
    }
  }
  function direction(key){
    const el=document.activeElement,h=key==='left'||key==='right',delta=key==='right'||key==='down'?1:-1;
    const row=selector=>[...dlg.querySelectorAll(selector)].filter(b=>!b.disabled&&!b.hidden);
    const clamp=(n,max)=>Math.min(max-1,Math.max(0,n));
    const adjacent=(list,i,step)=>focus(list[clamp(i+step,list.length)]);
    if(!pop.hidden) {
      const list=row('.cab-pop>div button');
      const columns=getComputedStyle(pop.querySelector('div')).gridTemplateColumns.split(' ').length;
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
    const lines=[upper,...(groups.length?[groups]:[]),[stageFocus()],bottom];
    const k=lines.findIndex(a=>a.includes(el));
    if(k<0)return focus(stageFocus());
    if(h){
      if(el===stage)return change(delta);
      return adjacent(lines[k],lines[k].indexOf(el),delta);
    }
    const line=lines[clamp(k+delta,lines.length)];
    if(line!==lines[k])focus(line===bottom?line[0]:line[Math.floor((line.length-1)*.5)]);
  }
  function gamepad(task){
    if(task==='back'){back();return true;}
    if(!pop.hidden)return task!=='select';
    if(task==='search'){activate('layout');return true;}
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
    stage.title=at>=0?titles()[Math.floor(pos/count())*count()+at]?.title||'':'';
  }
  stage.onpointerdown=e=>{
    if(e.button!==0)return;
    drag={x:e.clientX,id:e.pointerId};ignore=false;
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove=e=>{
    if(!drag)return hoverAt(e);
    if(e.pointerId!==drag.id)return;
    const dist=e.clientX-drag.x;
    if(Math.abs(dist)>Math.max(38,stage.offsetWidth*.059)){
      change(dist<0?1:-1);
      drag.x=e.clientX;ignore=true;
    }
  };
  stage.onpointercancel=()=>{drag=null;ignore=true;};
  stage.onpointerup=()=>{drag=null;};
  stage.onpointerleave=()=>{gl?.point(null);hover=-1;};
  stage.onclick=e=>{
    if(e.detail&&ignore){ignore=false;return;}
    const at=e.detail?gl?.hit(e)??-1:-1;
    if(at>=0){
      const n=Math.floor(pos/count())*count()+at;
      if(n!==pos)return change(n-pos);
    }else if(e.detail)return;
    openTitle();
  };
  stage.onwheel=e=>{
    e.preventDefault();
    const amount=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(performance.now()-scrollAt>160&&Math.abs(amount)>2){change(Math.sign(amount));scrollAt=performance.now();}
  };
  dlg.onkeydown=e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;
    const dir={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[e.key];
    if(dir){e.preventDefault();direction(dir);}
    if(['PageDown','PageUp'].includes(e.key)){e.preventDefault();gamepad(e.key==='PageDown'?'nextPage':'previousPage');}
  };
  dlg.oncancel=e=>{e.preventDefault();back();};
  dlg.onclose=()=>{
    guard.abort();gl?.dispose();gl=null;dlg.remove();
    if(!document.querySelector('dialog[open]')&&trigger?.isConnected)trigger.focus({preventScroll:true});
    dispatchEvent(new Event('resize'));
  };
  dlg.direction=direction;dlg.gamepad=gamepad;dlg.back=back;
  window.addEventListener('resize',()=>{if(dlg.open)update();},{signal});
  dlg.showModal();focus(stage);update();
  import('./shelf-stage.js').then(({mount})=>{
    if(signal.aborted)return;
    gl=mount(canvas,fallback);gl.pause(posters||!pop.hidden);
    update();
  }).catch(fallback);
}
