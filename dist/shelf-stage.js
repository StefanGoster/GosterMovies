// The physical room is a view of the same movie or game collection. Only
// the visible bay is resident. One rigid case moves from its own slot to the
// reader and back. Its hinge cannot open until it has cleared both neighbours.
import * as T from './vendor/three.module.js';
import {texture} from './studio-sets.js';
import {releases} from './release-scene.js';
import {cabinet} from './cabinet-room.js';
import {lens} from './lens.js';
import {slot,advanceCases,casePose,cameraPose} from './case-motion.js';
import {caseParts,jewel,proof} from './disc-case.js';

export function mount(canvas,failed,onArt=()=>{},placeMarker=()=>{}){
  const motion=matchMedia('(prefers-reduced-motion:reduce)');
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  renderer.capabilities.getMaxAnisotropy();
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const camera=new T.PerspectiveCamera(36.87,16/9,.05,70);
  const optic=lens(renderer,camera);
  const ray=new T.Raycaster(),ndc=new T.Vector2(),guard=new AbortController();
  const markerPoint=new T.Vector3();
  const {signal}=guard;
  let frame=0,timer=0,nowAt=0,touch=0,elapsed=0,paused=false,width=0,height=0;
  let scene,room,set,rack,signature,range=0,targets=[],cases=[],prints=[];
  let active=0,hovered=-1,mode='',tx=0,ty=0,x=0,y=0,pan=0,grip=0,held=0,intro=-1,artKey;
  let lighting=false,linking=false;
  const staging=new Set();
  // A page can return every jacket from memory in the same task. Updating
  // 14 fronts, backs and bindings together can stall the next GPU frames.
  // Keep one pending update per visible slot, prioritising the reader.
  const pending=new Map();
  function queue(item,paint){
    if(lighting||linking){paint();return;}
    pending.set(item,paint);wake();
  }
  function printBatch(){
    for(let i=0;i<2&&pending.size;i++){
      const focus=prints[active],near=prints[hovered];
      const item=pending.has(focus)?focus:pending.has(near)?near:pending.keys().next().value;
      const paint=pending.get(item);pending.delete(item);paint();
    }
  }
  function stageMaps(root){
    root.traverse(mesh=>{
      const m=mesh.material;
      if(!m)return;
      for(const map of [m.map,m.normalMap,m.roughnessMap]){
        if(map?.image&&map.version>0&&!map.isRenderTargetTexture)staging.add(map);
      }
    });
  }
  const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep,mix=T.MathUtils.lerp;
  function schedule(){if(!paused&&!frame&&!signal.aborted&&!document.hidden)frame=requestAnimationFrame(draw);}
  function wake(){touch=performance.now();clearTimeout(timer);schedule();}
  function clear(){
    staging.clear();pending.clear();
    if(rack){set.framed(null);releases(rack,prints);set.root.remove(rack);}
    prints=[];cases=[];targets=[];signature=null;rack=null;artKey=null;
    delete canvas.dataset.posters;delete canvas.dataset.ready;
  }
  function reset(){
    clear();set?.dispose();releases(scene);set=scene=room=null;
  }
  function preview(){
    const i=mode||hovered<0?active:hovered;
    if(prints[i])set.framed(prints[i].map);
    return i;
  }
  function load(item,model,loadWrap){
    let live=true,pixels=0,refine,local,wrapped=false;
    const apply=image=>{
      if(!live||wrapped||image.naturalWidth<=pixels)return;
      pixels=image.naturalWidth;
      queue(item,()=>{model.apply(image);wake();});
    };
    let abort,reverse,logo,asked=false;
    function poster(){
      if(asked||item.store||model.scanned||!live)return;
      asked=true;abort=window.GosterArtwork.jacket(item,null,apply);
    }
    if(item.store){
      if(item.cover){
        local=new Image();local.onload=()=>apply(local);local.src=item.cover;
      }
      if(item.logo){
        logo=new Image();logo.onload=()=>{if(live){model.logoArt(logo);wake();}};logo.src=item.logo;
      }
    }
    if(loadWrap)item.cancelWrap=loadWrap(item,(image,span,kind)=>{
      if(!live)return;
      wrapped=true;abort?.();refine?.();
      const paint=()=>{
        model.apply(image,span);item.source=kind;wake();
        if(linking)stageMaps(model.g);
      };
      // A personal ImageBitmap is closed as soon as this callback returns.
      // Copy it now and cancel any queued poster for the same case.
      if(kind==='personal'){pending.delete(item);paint();}
      else queue(item,paint);
    },poster);
    else poster();
    item.sharpen=()=>{
      if(item.store&&item.reverse&&!model.scanned&&!reverse){
        reverse=new Image();reverse.onload=()=>{if(live){model.rearArt(reverse);wake();}};reverse.src=item.reverse;
      }
      if(item.store||wrapped||refine||pixels>=600||!asked)return;
      refine=window.GosterArtwork.jacket(item,null,apply,undefined,{highOnly:true});
    };
    item.cancel=()=>{
      live=false;abort?.();refine?.();clearTimeout(item.hold);
      if(local)local.onload=null;
      if(logo)logo.onload=null;
      if(reverse)reverse.onload=null;
      item.cancelWrap?.();
    };
  }
  function viewport(){
    if(!canvas.clientWidth||!canvas.clientHeight)return;
    if(width===canvas.clientWidth&&height===canvas.clientHeight)return;
    width=canvas.clientWidth;height=canvas.clientHeight;
    renderer.setDrawingBufferSize(width,height,Math.min(devicePixelRatio,2,Math.sqrt(3650000/(width*height))));
    camera.aspect=width/height;camera.updateProjectionMatrix();
  }
  function render(name,list,selected,start,inspection='',loadWrap){
    if(room!==name){
      viewport();
      reset();room=name;scene=new T.Scene();scene.background=new T.Color('#181317');
      set=cabinet(scene,name,wake);canvas.dataset.room=room;
      const current=set;
      lighting=true;intro=-1;
      // The full set of maps determines the shaders. Submitting them
      // together avoids building the same wood and wall programs twice.
      Promise.race([current.ready,new Promise(done=>setTimeout(done,450))]).then(()=>{
        if(signal.aborted||set!==current)return;
        lighting=false;
        optic.prepare(scene,scene);
        stageMaps(scene);
        linking=true;wake();
      }).catch(()=>{if(set===current&&!signal.aborted)failed();});
    }
    const next=JSON.stringify([start,list.map(movie=>movie.id)]);
    active=selected;mode=inspection;
    if(signature!==next){
      clear();signature=next;range=start;hovered=-1;
      rack=new T.Group();set.root.add(rack);
      const parts=caseParts();
      for(const [index,movie] of list.entries()){
        const item={...movie,index,detailed:index===active,map:texture(proof(movie,start+index+1))};
        item.map.anisotropy=4;
        const model=jewel(rack,item,start+index+1,['reading','dossier'].includes(name),parts);
        Object.assign(model,{pull:0,open:0,turn:0,lift:0});
        prints.push(item);cases.push(model);targets.push(model.g);
        load(item,model,loadWrap);
      }
      renderer.shadowMap.needsUpdate=true;
    }
    const item=prints[active];
    if(item){
      clearTimeout(item.hold);
      // Stage only the selected disc. Start its GPU uploads and pipeline
      // compilation while the case is closed, before the hinge exposes it.
      item.hold=setTimeout(()=>{
        if(prints[active]!==item||paused||document.hidden)return;
        const c=cases[active];
        c.sharpen();item.sharpen();
        if(!c.open&&c.prime(renderer))optic.prepare(c.g,scene);
        wake();
      },mode?0:256);
    }
    preview();wake();
  }

  function draw(now){
    frame=0;clearTimeout(timer);
    if(!scene||lighting||paused||signal.aborted||document.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
    try{
      if(linking){
        // Use the shader-linking window to stage the maps in short bursts.
        // Yield between uploads instead of doing every jacket in one paint.
        const until=performance.now()+5;
        for(const map of staging){
          staging.delete(map);renderer.initTexture(map);
          if(performance.now()>=until)break;
        }
        if(staging.size||!optic.ready()){schedule();return;}
        linking=false;touch=now;
      }
      if(pending.size)printBatch();
      const dt=Math.min(.064,Math.max(.001,(now-nowAt)/1000)),still=motion.matches;
      nowAt=now;
      const arrive=still?0:intro<0?1:1-smooth(now-intro,0,950);
      if(!still)elapsed+=dt;
      const damp=still?1:1-Math.exp(-dt*9);
      held+=(grip-held)*damp;
      x+=((still?0:tx)-x)*damp;y+=((still?0:ty)-y)*damp;
      viewport();
      const a=camera.aspect,slim=a<.96;
      const count=cases.length;
      const visible=Math.max(0,(count-1)*slot*.5-a*3.26+.34);
      const beside=slim?-.34+clamp((active-(count-1)*.5)*slot,-visible,visible):a<1.36?-.27:.02;
      pan+= (beside-pan)*damp;
      const chosen=preview();
      const {moving,dirty}=advanceCases(cases,active,mode,chosen,hovered,dt,still);
      if(dirty)renderer.shadowMap.needsUpdate=true;
      let light=0,opening=0,flip=0;
      for(const [i,model] of cases.entries()){
        const pose=casePose(model,i,count,range,pan,x,y,held);
        const g=model.g;
        model.pose(model.pull,pose.open,pose.flip,x,pose.lift);
        g.scale.setScalar(pose.scale);
        g.position.set(pose.x,pose.y,pose.z);
        g.rotation.set(pose.rx,pose.ry,pose.rz,'YXZ');
        model.spineMat.color.setScalar(.285+.44*pose.lift);
        model.spineMat.emissiveIntensity=.339+.278*pose.lift;
        light=Math.max(light,pose.sweep);
        opening=Math.max(opening,pose.open);
        flip=Math.max(flip,pose.flip);
      }
      const eye=cameraPose({a,pan,x,y,light,opening,flip,held,arrive,idle:0});
      camera.position.set(eye.x,eye.y,eye.z);
      camera.lookAt(pan,eye.focus,0);
      set.tick(elapsed,x,y,light);
      optic.draw(scene,light,mix(.095,3.135,light));
      if(intro<0)intro=nowAt=touch=performance.now();
      const obj=cases[active],item=prints[active];
      if(!mode&&cases[chosen]){
        const p=markerPoint.set(-1.092,-1.546,0).applyMatrix4(cases[chosen].g.matrixWorld).project(camera);
        placeMarker(.5+p.x*.5,.5-p.y*.5);
      }
      const published=canvas.dataset;
      const total=String(prints.reduce((n,p)=>n+Number(!!p.map.userData.poster),0));
      const focused=String(range+active),real=String(Boolean(item?.map.userData.poster));
      if(published.posters!==total)published.posters=total;
      if(published.focused!==focused)published.focused=focused;
      if(published.real!==real)published.real=real;
      if(!published.ready)canvas.dataset.ready='true';
      const source=item?.source||(item?.map.userData.poster?'jacket':'type');
      if(artKey!==source){artKey=source;canvas.dataset.jacket=source;onArt(source);}
      canvas.dataset.pose=mode&&obj?.pull===1&&(!moving||still)?mode:cases.some(c=>c.pull>0)?'moving':'shelf';
      if(pending.size)schedule();
      else if(!still){
        if(moving||now-touch<1050||mode&&obj?.pull===1&&mode==='open'&&!obj.open)schedule();
        else timer=setTimeout(schedule,now-touch<16000?64:140);
      }
    }catch(error){console.warn('DVD shelf render',error.name);failed();}
  }
  function hit(event){
    if(!scene||paused||lighting||linking)return -1;
    const rect=canvas.getBoundingClientRect();
    ndc.set((event.clientX-rect.left)/rect.width*2-1,1-2*(event.clientY-rect.top)/rect.height);
    ray.setFromCamera(ndc,camera);
    const first=ray.intersectObjects(targets,true).find(h=>{
      for(let o=h.object;o;o=o.parent)if(!o.visible)return false;
      return true;
    });
    let p=first?.object;
    while(p&&!Number.isInteger(p.userData.pick))p=p.parent;
    if(!p&&!mode&&ray.intersectObject(set.frame,true).length)return active;
    return p?.userData.pick??-1;
  }
  function point(e){
    const i=e?hit(e):-1;
    hovered=mode?-1:i;
    tx=e?clamp(ndc.x,-1,1):0;ty=e?clamp(ndc.y,-1,1):0;
    wake();return i;
  }
  function pause(value){
    paused=value;
    if(paused){cancelAnimationFrame(frame);frame=0;clearTimeout(timer);}else wake();
  }
  // A short return from the desk may reuse the empty room. Clear every
  // jacket, timer and dialog callback first. Drop full-resolution colour
  // and depth storage too, so a parked shelf doesn't compete with playback.
  function park(){
    if(signal.aborted||lighting||linking||!scene||!canvas.dataset.ready)return false;
    pause(true);clear();
    onArt=placeMarker=failed=null;
    hovered=-1;active=0;mode='';tx=ty=x=y=pan=grip=held=0;intro=0;
    renderer.renderLists.dispose();
    optic.releaseTarget();renderer.setDrawingBufferSize(1,1,1);
    width=height=0;
    for(const key of ['room','real','pose','focused','jacket'])delete canvas.dataset[key];
    return true;
  }
  function reuse(fail,art,marker){
    failed=fail;onArt=art;placeMarker=marker;
    canvas.dataset.room=room;
    viewport();
  }
  function dispose(){
    if(signal.aborted)return;
    guard.abort();pause(true);observer.disconnect();reset();optic.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  const observer=new ResizeObserver(wake);observer.observe(canvas);
  motion.addEventListener('change',wake,{signal});
  document.addEventListener('visibilitychange',wake,{signal});
  canvas.addEventListener('webglcontextlost',()=>failed?failed():dispose(),{signal});
  return {render,pause,park,reuse,dispose,point,hit,get live(){return !signal.aborted;},jacket:()=>cases[active]?.jacket(),
    hold(value){grip=clamp(value,-1,1);wake();},refresh(){signature=null;}};
}
