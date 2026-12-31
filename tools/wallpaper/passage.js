// Two parts of one train. The fixed view allows indirect lighting and
// reflections to be integrated offline, without a video decode every frame.
import * as T from './vendor/three.module.js';
import {period,coastline,field,layer} from './coast.js';

import {trainTime,tableControls} from './window-controls.js';
import {travel} from './journey.js';
import {linen} from './linen.js';
import {timepiece} from './timepiece.js';

const cabin=`
uniform sampler2D directLight,indirectLight,grain,occlusion;
uniform float clock,turn;
varying vec2 vUv;
uniform float heat;
float curl(vec2 p){return texture2D(grain,p/256.).r-.5;}
float steam(vec2 p){
  float y=p.y;
  float lift=smoothstep(.0,.045,y)*(1.-smoothstep(.32,1.,y));
  float t=turn*41.;
  float s=y*6.-turn*256./6.2831853;
  float breeze=curl(vec2(13.+sin(turn*17.),s))*.33;
  float drift=-.024*y+(.045+.028*y)*sin(y*6.-t)*y+breeze*y*.21;
  float u=p.x-drift;
  float body=0.;
  for(int i=0;i<3;i++){
    float phase=float(i)*41.1;
    float w=.085+y*.127;
    float twist=curl(vec2(phase+y,s));
    float plume=(u+twist*w*(y+.35)+.036*sin(y*5.+phase-t)) / w;
    float wisps=curl(vec2(plume*1.58+phase,s*2.))*.54+
      curl(vec2(plume*3.+phase,s*4.+.5))*.26;
    body+=exp(-abs(plume+wisps)*3.6)*max(.0,.3+wisps);
  }
  return min(.43,body*(.39+.49*heat)*lift);
}
void main(){
  vec4 sun=texture2D(directLight,vUv);
  bool overCup=abs(vUv.x-.58145)<.087&&vUv.y>.20288&&vUv.y<.439;
  if(sun.a<.001&&!overCup)discard;
  vec3 lightState=texture2D(occlusion,vUv).rgb;
  float d=lightState.r;
  float light=d*(.885+.087*sin(turn*8.+vUv.x*2.)+.032*sin(turn*17.));
  vec4 cabin=mix(texture2D(indirectLight,vUv),sun,light);
  cabin.rgb=pow(cabin.rgb,vec3(1.076,1.047,1.03));
  if(overCup){
    float w=steam((vUv-vec2(.58145,.20288))*vec2(2.89,4.235))*(.54+.46*d);
    float a=cabin.a*(1.-w)+w;
    cabin.rgb=(cabin.rgb*cabin.a*(1.-w)+vec3(1.,.933,.826)*w)/max(.0001,a);
    cabin.a=a;
  }
  cabin.rgb*=mix(vec3(1.),vec3(.456,.421,.426),lightState.g);
  cabin.rgb+=lightState.b*vec3(.17,.093,.052)*cabin.a;
  gl_FragColor=cabin;
}`;
const folio=`
uniform sampler2D directLight,indirectLight,grain;
uniform float clock,turn;
varying vec2 vUv;
void main(){
  // Passing posts and softer trees travel in the same direction as the
  // coast. The difference of the two light bakes changes the illumination
  // but leaves the grain, stitching and camera in precisely the same place.
  float x=vUv.x-.37*vUv.y;
  float a=fract((clock-1.02)/4.8+.126*x);
  float pole=1.-smoothstep(.003,.041,min(a,1.-a));
  float b=texture2D(grain,vec2((clock/144.+.012*x)*2.,.17+.003*vUv.y)).r;
  float c=texture2D(grain,vec2(clock/144.+.008*x,.043+.0015*vUv.y)).r;
  float light=clamp(.18+.84*smoothstep(.12,.71,c*.69+b*.31)-.49*pole,0.,1.);
  vec3 satin=mix(texture2D(indirectLight,vUv).rgb,texture2D(directLight,vUv).rgb,light);
  gl_FragColor=vec4(satin,1.);
}`;

function seat(scene,grain,time,turn,images){
  const camera=new T.PerspectiveCamera(36.86989765,9/16,.05,90);
  camera.position.z=9;
  const update=timepiece(scene);
  const panel=layer(scene,{directLight:{value:images['seat-sun']},indirectLight:{value:images['seat-shade']},
    clock:time,turn,grain:{value:grain}},folio);
  let bright=1;
  return {camera,tick(renderer,inputs){
    panel.visible=document.body.dataset.video!=='seat';
    const post=Math.abs(Math.sin(Math.PI*(time.value-1.02)/4.8));
    bright=.65+.29*Math.sin(turn.value*16.)-.289*Math.exp(-post*14);
    update({...inputs,light:bright});
  },get light(){return bright;},dispose(){}};
}

// Feed the next panorama to WebGL in small strips. The display continues
// to sample the current landscape until all strips and mip levels exist.
// ImageBitmap has already been decoded and flipped by the loader.
function stagePanorama(renderer,source){
  const {width,height}=source.image;
  const buffer=new T.FramebufferTexture(width,height);
  buffer.magFilter=T.LinearFilter;
  buffer.minFilter=T.LinearMipmapLinearFilter;
  buffer.flipY=false;
  const region=new T.Box2();
  const rows=Math.max(1,Math.floor(460800/width));
  let y=0;
  return {buffer,advance(){
    const end=Math.min(height,y+rows);
    region.min.set(0,y);region.max.set(width,end);
    buffer.generateMipmaps=end===height;
    renderer.copyTextureToTexture(source,buffer,region,region.min);
    y=end;
    return end===height;
  }};
}

export function passage(wake,portrait){
  const scene=new T.Scene();
  const textures={},grain=field(),time={value:0},turn={value:0};
  const loader=new T.ImageBitmapLoader().setOptions({imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
  const base=portrait?'seat':'window';
  let view,cloth,table,readyToDraw=false,closed=false;
  const clock=portrait?null:trainTime(window.wallDesk,wake,true),heat={value:0};
  const directLight={value:null};
  const release=t=>{t?.dispose?.();t?.image?.close?.();};
  async function picture(n){
    // A transient decoder rejection must not silently retire the entire
    // scene. Keep GPU uploads independent of DOM image backing stores.
    let bitmap;
    for(let pass=0;pass<3;pass++){
      try{
        bitmap=await loader.loadAsync('coach/'+n+'.png'+(pass?'?decode='+pass:''));
        if(bitmap.width&&bitmap.height)break;
      }catch(e){if(pass===2)throw e;}
      if(closed)return;
      await new Promise(resolve=>setTimeout(resolve,90*(pass+1)));
    }
    if(closed){bitmap.close();return;}
    const t=new T.Texture(bitmap);
    t.flipY=false;t.needsUpdate=true;
    if(n==='grove-sun')t.anisotropy=4;
    if(n==='basalt')t.wrapS=t.wrapT=T.RepeatWrapping;
    return t;
  }
  const settings=document.body.dataset;
  const full=!portrait&&!!window.gosterTrip;
  const trip=portrait?null:travel({get:picture,release,wake,stage:stagePanorama,available:full,initial:settings});
  const names=[base+'-sun',base+'-shade'];
  if(!portrait){
    names.push('horizon','grove-sun','teton');
    if(window.gosterForest)names.push('woodland');
    if(window.gosterRock)names.push('basalt');
    if(window.gosterSalon)names.push('salon-sun');
    if(window.gosterLinen)names.push('linen-sun','linen-shade');
    if(full)names.push('skies','window-reverse','linen-reverse');
  }
  const ready=Promise.all([trip?.ready,...names.map(async n=>{
    if(n==='woodland'){
      try{
        const res=await fetch('coach/woodland.bin');
        if(res.ok)textures.woodland=await res.arrayBuffer();
      }catch{/* An older scenery pack can still draw the original grove. */}
      return;
    }
    if(n==='teton'){
      const res=await fetch('coach/teton.bin');
      if(!res.ok)throw Error('Terrain unavailable');
      textures.teton=await res.arrayBuffer();return;
    }
    try{textures[n]=await picture(n);}
    catch(e){if(n!=='basalt'&&n!=='salon-sun'&&n!=='skies'&&!n.startsWith('linen-')&&n!=='window-reverse')throw e;}
  })]).then(()=>{
    if(closed)return;
    if(portrait)view=seat(scene,grain,time,turn,textures);
    else{
      view=coastline({scene,sky:textures.horizon,skies:textures.skies,salon:textures['salon-sun'],basalt:textures.basalt,trees:textures['grove-sun'],
        grain,time,turn,terrain:textures.teton,woodland:textures.woodland});
      if(window.wallDesk?.primary)table=tableControls(wake,clock);
      delete textures.woodland;
      if(textures['linen-sun']&&textures['linen-shade'])cloth=linen(scene,textures,turn,view.lightMap);
      delete textures.teton;
      directLight.value=textures['window-sun'];
      layer(scene,{directLight,indirectLight:{value:textures[base+'-shade']},
        grain:{value:grain},occlusion:{value:view.lightMap},clock:time,turn,heat},cabin,true);
    }
    readyToDraw=true;wake();
  });
  return {ready,portrait,get loaded(){return readyToDraw;},get light(){return view?.light??1;},draw(renderer,inputs){
    if(!readyToDraw)return false;
    const stamp=clock?.sample(inputs,settings);
    time.value=(stamp?.time??inputs.time)%period;
    turn.value=time.value*(Math.PI*2/period);
    if(cloth)cloth.visible=settings.curtain!=='off';
    if(trip){
      const stop=trip.sample(stamp.time,settings,renderer,stamp.position);
      clock.remember(stop.key);
      heat.value=table?.update(view,renderer,stop)||0;
      if(settings.stop!==stop.key)settings.stop=stop.key;
      if(stop.unavailable)settings.routeError='offline';
      else if(settings.routeError)delete settings.routeError;
      const reverse=stop.place===1||stop.place===3||stop.place===4;
      directLight.value=reverse&&textures['window-reverse']||textures['window-sun'];
      if(cloth)cloth.material.uniforms.sunlight.value=reverse&&textures['linen-reverse']||textures['linen-sun'];
      view.tick(renderer,inputs,stop);
    }else view.tick(renderer,inputs);
    renderer.render(scene,view.camera);
    return true;
  },dispose(){
    closed=true;
    table?.dispose();clock?.dispose();trip?.dispose();grain.dispose();view?.dispose();
    for(const t of Object.values(textures))release(t);
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  }};
}
