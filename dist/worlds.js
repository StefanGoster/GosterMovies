// One viewport for the entire library. Scissored passes keep physical covers
// attached to the actual buttons, including in independently scrolling rails.
import * as T from './vendor/three.module.js';
import {startStage as stage, releases} from './collection.js';
import {shelves} from './world-cases.js';

const modules = {
  drift:()=>import('./world-drift.js'),
  bloom:()=>import('./world-bloom.js'),
  metro:()=>import('./world-metro.js'),
  prism:()=>import('./world-prism.js'),
  motor:()=>import('./world-motor.js'),
  ripple:()=>import('./world-ripple.js'),
  vault:()=>import('./world-vault.js'),
  polaroid:()=>import('./world-polaroid.js'),
  fold:()=>import('./world-fold.js'),
  drive:()=>import('./world-drive.js'),
};
for (const name of ['reading', 'kowloon', 'punchline', 'dossier', 'north', 'cirrus']) {
  modules[name]=()=>import('./studio-sets.js').then(api=>api.stage(name));
}
const tiles='.poster-wrap,.tonight-art,.catalog-card>img,.catalog-card>.catalog-print';
const clamp=T.MathUtils.clamp;
export function startStage() {
  let screen,renderer,refresh,motion,cases,observer,nearby,resize,timer;
  let world,room,camera,ambient,closed=false,age=0,stamp=0;
  let tx=0,ty=0,x=0,y=0,pointer=null,touched=0;
  let size='',activeTiles=new Set(),scan=true;
  const watched=new Set(),visible=new Set(),accent=new T.Color();
  const main=document.getElementById('main');
  const dialog=document.getElementById('filmDialog');
  const selector='#filmDialog[open]:not(.store-detail) #detailPoster,#catalogPreview[open] .catalog-details>div:first-child';
  function wake() {
    touched=performance.now();
    refresh();
  }
  function setup({surface,renderer:engine,redraw,signal,reduced}) {
    screen=surface;renderer=engine;refresh=redraw;motion=reduced;
    renderer.autoClear=false;
    screen.className='world-screen';
    screen.setAttribute('aria-hidden','true');
    document.body.prepend(screen);
    cases=shelves(wake);
    const on=(node,event,fn,capture=false)=>node.addEventListener(event,fn,{signal,capture,passive:true});
    on(document,'pointermove',e=>{
      if (motion.matches) return;
      tx=clamp(e.clientX/innerWidth*2-1,-1,1);
      ty=clamp(1-e.clientY/innerHeight*2,-1,1);
      pointer=e.target.closest?.('.movie-card,.tonight-card,.catalog-card');
      wake();
    });
    const reset=()=>{pointer=null;tx=ty=0;wake();};
    on(document.documentElement,'pointerleave',reset);
    on(document,'pointerup',e=>{if(e.pointerType!=='mouse') reset();});
    on(document,'scroll',wake,true);
    on(document,'focusin',wake);
    on(document,'focusout',wake);
    on(document,'load',e=>{if(e.target.matches?.('img'))refresh();},true);
    on(window,'resize',wake);
    on(window,'gostermovies:navigate',reset);
    on(document,'visibilitychange',reset);
    on(motion,'change',reset);
    nearby=new IntersectionObserver(entries=>{
      for(const entry of entries) {
        if(entry.isIntersecting && watched.has(entry.target)) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      refresh();
    },{rootMargin:'90px'});
    resize=new ResizeObserver(refresh);
    resize.observe(main);
    observer=new MutationObserver(changes=>{
      if(changes.some(change=>change.type==='childList')) scan=true;
      wake();
    });
    observer.observe(main,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    for(const pane of document.querySelectorAll('dialog')) {
      observer.observe(pane,{attributes:true,attributeFilter:['open']});
    }
    if(dialog)observer.observe(dialog,{attributes:true,attributeFilter:['open'],childList:true,subtree:true});
    const catalog=document.querySelector('#catalogPreview');
    if(catalog)observer.observe(catalog,{attributes:true,attributeFilter:['open'],childList:true,subtree:true});
    wake();
  }
  function track() {
    if(!scan) return;
    scan=false;
    for(const el of watched)if(!el.isConnected){
      nearby.unobserve(el);watched.delete(el);visible.delete(el);
    }
    for(const el of main.querySelectorAll(tiles))if(!watched.has(el)) {
      watched.add(el); nearby.observe(el);
    }
  }
  function select(name){
    if (name===world||!Object.hasOwn(modules,name))return;
    world=name;
    accent.set(getComputedStyle(document.documentElement).getPropertyValue('--accent-line').trim());
    if(room) releases(room);
    ambient=room=null;
    modules[name]().then(m=>{
      if(closed||name!==world||ambient)return;
      room=new T.Scene();
      camera=new T.PerspectiveCamera(36.87,1,.05,100);
      camera.position.z=9;
      ambient=m.environment({scene:room,camera,refresh:wake});
      wake();
    }).catch(()=>{ if(name===world)ambient=null; });
    wake();
  }
  function mark(next) {
    for (const el of activeTiles) if(!next.has(el)) {
      el.removeAttribute('data-jacket'); el.removeAttribute('data-poster-texture');
    }
    for (const el of next) if(!activeTiles.has(el)) el.setAttribute('data-jacket','');
    activeTiles=next;
  }
  function render({time,dt,scene,camera:eye,pose,state,canvas}) {
    clearTimeout(timer);
    const detail=document.querySelector(selector);
    const target=detail||document.body;
    if(screen.parentNode!==target) {
      target.prepend(screen);
      size='';
    }
    const home=!document.getElementById('homeScreen').hidden;
    screen.hidden=!detail&&!home&&document.getElementById('libraryScreen').hidden;
    if(screen.hidden) {mark(new Set());return;}
    const width=screen.clientWidth,height=screen.clientHeight;
    if(!width||!height)return;
    const dimensions=width+'-'+height+'-'+devicePixelRatio;
    if (size!==dimensions) {
      size=dimensions;
      renderer.setDrawingBufferSize(width,height,Math.min(devicePixelRatio,2,Math.sqrt(2500000/(width*height))));
    }
    const quiet=state.reduced;
    const interval=clamp(time-stamp,1,85);
    stamp=time;
    if(!quiet)age+=interval/1000;
    x=quiet?0:T.MathUtils.lerp(x,tx,1-Math.exp(-interval/120));
    y=quiet?0:T.MathUtils.lerp(y,ty,1-Math.exp(-interval/120));
    const seconds=quiet?0:age;
    const scroll=quiet?0:window.scrollY/innerHeight;
    const all={aspect:width/height,x,y,scroll,time:seconds,reduced:quiet,shelf:!home||!!detail};
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,width,height);
    renderer.clear();
    if(ambient) {
      camera.aspect=all.aspect;
      camera.updateProjectionMatrix();
      ambient(all);
      renderer.render(room,camera);
    }
    renderer.clearDepth();
    renderer.setScissorTest(true);
    function set(rect,clip) {
      const left=Math.max(0,rect.left,clip?.left??0);
      const right=Math.min(width,rect.right,clip?.right??width);
      const top=Math.max(0,rect.top);
      const bottom=Math.min(height,rect.bottom);
      if(right-left<1||bottom-top<1)return false;
      renderer.setScissor(left,height-bottom,right-left,bottom-top);
      renderer.setViewport(rect.left,height-rect.bottom,rect.width,rect.height);
      return true;
    }
    const next=new Set();
    if(detail) {
      const img=detail.id==='detailPoster'?detail:detail.querySelector('img,.catalog-print');
      renderer.setScissor(0,0,width,height);
      if(img && cases.paint(renderer,img,all.aspect,{...all,name:world,accent,focus:true,dt:interval},true))next.add(img);
    } else {
      if (home&&pose&&set(canvas.getBoundingClientRect())) {
        pose({...state,time:seconds,dt:interval});
        renderer.render(scene,eye);
      }
      track();
      const bounds=new Map();
      for(const node of visible) {
        if(next.size>=40||!node.isConnected)continue;
        const rect=node.getBoundingClientRect();
        const rail=node.closest('.home-rail,.catalog-rail');
        if(rail&&!bounds.has(rail))bounds.set(rail,rail.getBoundingClientRect());
        if(!set(rect,bounds.get(rail)))continue;
        const focus=!!pointer?.contains(node) || node.matches(':focus-within') || node.parentNode.matches(':focus-visible,.tv-focus');
        if(cases.paint(renderer,node,rect.width/rect.height,{...all,name:world,accent,focus,dt:interval},false))next.add(node);
      }
    }
    renderer.setScissorTest(false);
    mark(next);
    screen.dataset.frame=String(Number(screen.dataset.frame||0)+1);
    screen.dataset.world=world;
    // Brief direct response, then slow breathing, then no idle frames.
    const idle=time-touched;
    if(!quiet && idle<12000 && !document.querySelector('#lookDialog[open],#trailerDialog[open]')) {
      if(idle<420) refresh();
      else timer=setTimeout(refresh,54);
    }
  }
  function dispose() {
    closed=true;clearTimeout(timer);
    observer.disconnect();resize.disconnect();nearby.disconnect();
    mark(new Set());
    screen.remove();cases.dispose();
    if(room)releases(room);
  }
  return stage({setup,select,load:name=>modules[name](),render,dispose});
}
