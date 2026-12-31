// Two parts of one train. The fixed view allows indirect lighting and
// reflections to be integrated offline, without a video decode every frame.
import * as T from './vendor/three.module.js';
import {period,coastline,field,layer} from './coast.js';

import {timepiece} from './timepiece.js';

const cabin=`
uniform sampler2D directLight,indirectLight,grain,occlusion;
uniform float clock,turn;
varying vec2 vUv;
float curl(vec2 p){return texture2D(grain,p/256.).r-.5;}
float shaft(vec2 p){
  // The same objects that pass the glass cast the moving shadow. A broad
  // receiving plane (the table) and a finite source soften the occlusion.
  vec2 q=vec2(.685,.79)+(p-vec2(.63,.18))*vec2(.074,.036);
  vec2 r=vec2(.0048,.0058);
  float cover=texture2D(occlusion,q).a*2.;
  cover+=texture2D(occlusion,q+r).a+texture2D(occlusion,q-r).a;
  cover+=texture2D(occlusion,q+vec2(-r.x,r.y)).a+texture2D(occlusion,q+vec2(r.x,-r.y)).a;
  return 1.-.133*cover;
}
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
  return min(.36,body*.39*lift);
}
void main(){
  vec4 sun=texture2D(directLight,vUv);
  bool overCup=abs(vUv.x-.58145)<.087&&vUv.y>.20288&&vUv.y<.439;
  if(sun.a<.001&&!overCup)discard;
  float d=shaft(vUv);
  float light=d*(.885+.087*sin(turn*8.+vUv.x*2.)+.032*sin(turn*17.));
  vec4 cabin=mix(texture2D(indirectLight,vUv),sun,light);
  cabin.rgb=pow(cabin.rgb,vec3(1.076,1.047,1.03));
  if(overCup){
    float w=steam((vUv-vec2(.58145,.20288))*vec2(2.89,4.235))*(.54+.46*d);
    float a=cabin.a*(1.-w)+w;
    cabin.rgb=(cabin.rgb*cabin.a*(1.-w)+vec3(1.,.933,.826)*w)/max(.0001,a);
    cabin.a=a;
  }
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

export function passage(wake,portrait){
  const scene=new T.Scene();
  const textures={},grain=field(),time={value:0},turn={value:0};
  const loader=new T.ImageBitmapLoader().setOptions({imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
  const base=portrait?'seat':'window';
  let view,readyToDraw=false,closed=false;
  const ready=Promise.all([base+'-sun',base+'-shade',...portrait?[]:['horizon','grove-sun','teton']].map(async n=>{
    if(n==='teton'){
      const res=await fetch('coach/teton.bin');
      if(!res.ok)throw Error('Terrain unavailable');
      textures.teton=await res.arrayBuffer();return;
    }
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
    textures[n]=t;
  })).then(()=>{
    if(closed)return;
    if(portrait)view=seat(scene,grain,time,turn,textures);
    else{
    view=coastline({scene,sky:textures.horizon,trees:textures['grove-sun'],grain,time,turn,terrain:textures.teton});
    delete textures.teton;
    layer(scene,{directLight:{value:textures[base+'-sun']},indirectLight:{value:textures[base+'-shade']},
      grain:{value:grain},occlusion:{value:view.tracks},clock:time,turn},cabin,true);
    }
    readyToDraw=true;wake();
  });
  return {ready,portrait,get loaded(){return readyToDraw;},get light(){return view?.light??1;},draw(renderer,inputs){
    if(!readyToDraw)return false;
    time.value=inputs.time%period;
    turn.value=time.value*(Math.PI*2/period);
    view.tick(renderer,inputs);
    renderer.render(scene,view.camera);
    return true;
  },dispose(){
    closed=true;
    grain.dispose();view?.dispose();
    for(const t of Object.values(textures)){t.dispose?.();t.image?.close?.();}
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  }};
}
