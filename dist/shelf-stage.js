// A single short shelf is rebuilt as the reader pages through a long row.
// The selected film is a real case. Pull it clear of the other spines before
// turning it, then lower it into the gap between its neighbours.
import * as T from './vendor/three.module.js';
import {caseModel,environment,furniture,studio,texture} from './studio-sets.js';
import {releases} from './collection.js';
import {collectionPrint} from './parallax-art.js';

export function mount(canvas,failed) {
  const motion=matchMedia('(prefers-reduced-motion:reduce)');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.autoClear=false;
  const camera=new T.PerspectiveCamera(36.87,16/9,.05,100);
  camera.position.z=9;
  const signal=new AbortController(),ray=new T.Raycaster(),ndc=new T.Vector2();
  let frame=0,last=0,timer=0,touch=0,elapsed=0,paused=false,width=0,height=0;
  let view,back,root,rack,env,prop,light,room,signature,range=0;
  let targets=[],cases=[],prints=[],active=0,hovered=-1,tx=0,ty=0,x=0,y=0;
  function schedule(){if(!paused&&!frame&&!signal.signal.aborted&&!document.hidden)frame=requestAnimationFrame(draw);}
  function wake(){touch=performance.now();schedule();}
  function clear(){
    if(rack){releases(rack,prints);root.remove(rack);}
    prints=[];cases=[];targets=[];signature=null;rack=null;
    delete canvas.dataset.posters;
  }
  function reset(){
    clear();releases(view);releases(back);
    view=back=root=room=null;
  }
  function render(name,list,selected,start) {
    if(room!==name){
      reset();room=name;
      view=new T.Scene();back=new T.Scene();
      env=environment({scene:back,camera},name,true);
      light=studio(view,name);
      root=new T.Group();view.add(root);
      prop=furniture(root,name,true);
      canvas.dataset.room=room;
    }
    const next=JSON.stringify([start,list.map(movie=>movie.id)]);
    active=selected;
    if(signature!==next){
      clear();signature=next;
      range=start;
      hovered=-1;
      rack=new T.Group();root.add(rack);
      for (const [index,movie] of list.entries()){
        const item={...movie,index,pixels:0};
        item.map=texture(collectionPrint(movie.title,movie.year,index));
        item.apply=image=>{
          if(signature!==next||signal.signal.aborted||image.naturalWidth<=item.pixels)return;
          item.pixels=image.naturalWidth;
          item.map.image=collectionPrint(item.title,item.year,index,image);
          item.map.userData.poster=true;item.map.needsUpdate=true;wake();
        };
        const cancel=window.GosterArtwork.jacket(movie,null,item.apply);
        item.cancel=()=>{cancel();item.refine?.();clearTimeout(item.hold);};
        prints.push(item);
        const model=caseModel(rack,item,name,start+index+1);
        cases.push({...model,amount:0,lift:0,glide:0});
        targets.push(model.g);
      }
    }
    const selectedPrint=prints[active];
    // Let quick controller presses pass before requesting a larger print.
    if(selectedPrint&&!selectedPrint.refine){
      clearTimeout(selectedPrint.hold);
      selectedPrint.hold=setTimeout(()=>{
        if(prints[active]!==selectedPrint||selectedPrint.pixels>=475||paused||document.hidden)return;
        selectedPrint.refine=window.GosterArtwork.jacket(selectedPrint,null,selectedPrint.apply,undefined,{highOnly:true});
      },420);
    }
    wake();
  }
  function draw(now){
    frame=0;clearTimeout(timer);
    if(!view||paused||signal.signal.aborted||document.hidden)return;
    if(!canvas.clientWidth||!canvas.clientHeight)return;
    try{
      const dt=Math.min(.05,Math.max(.001,(now-last)/1000));
      last=now;
      const still=motion.matches;
      if(!still)elapsed+=dt;
      const damp=still?1:1-Math.exp(-dt*10);
      x+=((still?0:tx)-x)*damp;y+=((still?0:ty)-y)*damp;
      if(width!==canvas.clientWidth||height!==canvas.clientHeight){
        width=canvas.clientWidth;height=canvas.clientHeight;
        renderer.setDrawingBufferSize(width,height,Math.min(devicePixelRatio,2,Math.sqrt(2900000/(width*height))));
        camera.aspect=width/height;camera.updateProjectionMatrix();
      }
      const aspect=camera.aspect, phone=aspect<.96;
      env({aspect,x,y,time:elapsed});
      // The wide view shows the whole cabinet. On a phone, bring just the
      // central group forward and keep the title and actions outside it.
      const scale=phone?Math.min(.8,aspect*.97):Math.min(.733,aspect*.507);
      root.scale.setScalar(scale);root.position.set(0,phone?.24:-.31,0);
      root.rotation.set(.006-y*.022,-x*.045,0);
      light(x,y);prop(elapsed,x,y);
      const count=cases.length,slot=Math.min(.51,6.66/Math.max(1,count-1));
      const origin=-(count-1)*slot*.5;
      const center=phone?origin+active*slot:0;
      for(let i=0;i<count;i++){
        const obj=cases[i],picked=i===active,at=origin+i*slot-center;
        const small=.93+.028*Math.sin(8.33*(i+range));
        obj.amount+=((picked?1:0)-obj.amount)*(still?1:1-Math.exp(-dt*8.6));
        obj.lift+=((hovered===i?1:0)-obj.lift)*damp;
        const blend=T.MathUtils.smoothstep(obj.amount,.18,.995);
        const gap=i===active?0:Math.sign(i-active)*(phone?.95:1.13);
        obj.glide+=(gap-obj.glide)*damp;
        const group=obj.g;
        const size=small+(1.11-small)*blend;
        group.scale.set( size,size, size+(1.38-size)*(1-blend));
        const px=at+obj.glide;
        const arc=Math.sin(Math.PI*obj.amount);
        const z=-.33+1.45*obj.amount+1.0*arc+.45*obj.lift*(1-blend);
        group.position.set(px,-1.521+1.545*size+.18*blend+.19*arc+.12*obj.lift*(1-blend),z);
        const tilt=blend*(.07+x*.1-.035*px);
        obj.binding.material.color.setScalar(.87+.13*Math.cos(px*.96)+.28*obj.lift);
        group.rotation.set(.025*blend*y,Math.PI/2*(1-blend)-Math.atan(px*.084)*(1-blend)+tilt,
          (.012*Math.sin(i+9))*(1-blend)-.015*blend*x);
        obj.mat.color.setScalar(.68+.32*blend);obj.sheen.value=x-arc;
        obj.shadow.visible=blend>.8;
      }
      renderer.clear();renderer.render(back,camera);renderer.clearDepth();renderer.render(view,camera);
      canvas.dataset.posters=prints.filter(p=>p.map.userData.poster).length;
      canvas.dataset.focused=String(range+active);
      canvas.dataset.real=String(Boolean(prints[active]?.map.userData.poster));
      canvas.dataset.ready='true';
      if(!still){
        if(now-touch<780)schedule();
        else if(now-touch<10000)timer=setTimeout(schedule,64);
      }
    }catch{failed();}
  }
  function hit(event) {
    if(!view||paused)return -1;
    const r=canvas.getBoundingClientRect();
    ndc.set((event.clientX-r.x)/r.width*2-1,1-2*(event.clientY-r.y)/r.height);
    ray.setFromCamera(ndc,camera);
    const first=ray.intersectObjects(targets,true)[0];
    let parent=first?.object;
    while(parent&&!Number.isInteger(parent.userData.pick))parent=parent.parent;
    return parent?.userData.pick??-1;
  }
  function point(event){
    hovered=event?hit(event):-1;
    tx=event?T.MathUtils.clamp(ndc.x,-1,1):0;ty=event?T.MathUtils.clamp(ndc.y,-1,1):0;
    wake();
    return hovered;
  }
  function pause(value){
    paused=value;
    if(paused){cancelAnimationFrame(frame);frame=0;clearTimeout(timer);}
    else wake();
  }
  function dispose(){
    if(signal.signal.aborted)return;
    signal.abort();pause(true);observer.disconnect();reset();renderer.dispose();renderer.forceContextLoss();
  }
  const observer=new ResizeObserver(wake);observer.observe(canvas);
  motion.addEventListener('change',wake,{signal:signal.signal});
  document.addEventListener('visibilitychange',wake,{signal:signal.signal});
  canvas.addEventListener('webglcontextlost',failed,{signal:signal.signal});
  return {render,pause,dispose,point,hit};
}
