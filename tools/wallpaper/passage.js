// Two parts of one train. The fixed view allows indirect lighting and
// reflections to be integrated offline, without a video decode every frame.
import * as T from './vendor/three.module.js';
import {period,coastline,field,layer} from './coast.js';

import {trainTime,tableControls} from './window-controls.js';
import {coachData,bitmap} from './coach-data.js';
import {travel,openRelief} from './journey.js';
import {tableScene,loadKit} from './table-objects.js';
import {linen} from './linen.js';
import {timepiece} from './timepiece.js';
import {climate} from './weather.js';

const cabin=`
uniform sampler2D directLight,indirectLight,grain,occlusion;
uniform float clock,turn;
varying vec2 vUv;
uniform float heat;
uniform vec4 room;
uniform sampler2D cleanFloor,cleanShade;
uniform vec2 brew;
uniform bool liveTable;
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
  bool overCup=abs(vUv.x-brew.x)<.087&&vUv.y>brew.y&&vUv.y<brew.y+.236;
  if(sun.a<.001&&!overCup)discard;
  vec3 lightState=texture2D(occlusion,vUv).rgb;
  float d=lightState.r;
  float light=d*(.885+.087*sin(turn*8.+vUv.x*2.)+.032*sin(turn*17.));
  vec4 cabin=mix(texture2D(indirectLight,vUv),sun,light);
  if(liveTable&&vUv.x>.3125&&vUv.x<.96875&&vUv.y<.25){
    vec2 q=(vUv-vec2(.3125,0.))*vec2(1./.65625,4.);
    vec4 clearTable=mix(texture2D(cleanShade,q),texture2D(cleanFloor,q),light);
    float edge=min(min(q.x,1.-q.x),1.-q.y);
    cabin=mix(cabin,clearTable,smoothstep(0.,.017,edge));
  }
  float lum=dot(cabin.rgb,vec3(.2126,.7152,.0722));
  vec3 brown=pow(max(vec3(0.),cabin.rgb),vec3(1.39,1.34,1.21))*vec3(.725,.681,.66);
  float dark=clamp(room.w*(1.-smoothstep(.562,.94,lum)),0.,1.);
  cabin.rgb=mix(cabin.rgb,brown,dark);
  vec3 ambient=vec3(.706,.551,.442);
  vec3 warm=vec3(1.,.55,.206)*(.132*exp(-abs(vUv.y-.205)*21.)+.032);
  cabin.rgb*=mix(ambient,vec3(1.),room.x);
  cabin.rgb+=warm*(1.-room.x)*cabin.a;
  float gleam=smoothstep(.80,.979,lum)*.175;
  cabin.rgb+=vec3(.98,.644,.27)*gleam;
  if(overCup){
    float w=steam((vUv-brew)*vec2(2.89,4.235))*(.54+.46*d);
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

// The lower edge of the writing desk is at -.341, its front at +.273.
// Shade the cut into the grain in projection, with a light lower bevel
// and a dark upper bevel. Only the day's letter mask changes at midnight.
const writingDesk=`
uniform vec4 room;
uniform sampler2D directLight,indirectLight,occlusion,inscription;
uniform float turn;
varying vec2 vUv;
void main(){
  vec4 light=texture2D(directLight,vUv);
  if(light.a<.001)discard;
  vec3 shade=texture2D(occlusion,vUv).rgb;
  float d=shade.r*(.894+.067*sin(turn*9.+vUv.x*1.)+.035*sin(turn*16.));
  vec4 color=mix(texture2D(indirectLight,vUv),light,d);
  vec2 p=(vUv-vec2(.5,.2921))/vec2(.793,.042)+.5;
  if(abs(p.y-.5)<.5&&abs(p.x-.5)<.5){
    float ink=texture2D(inscription,p).a;
    float cut=texture2D(inscription,p-vec2(.00057,.027)).a;
    float edge=texture2D(inscription,p+vec2(.00064,.029)).a;
    color.rgb*=mix(vec3(1.),vec3(.258,.138,.085),ink);
    color.rgb+=max(0.,edge-ink)*vec3(.681,.551,.394)*(1.-cut);
    color.rgb*=1.-.43*max(0.,cut-ink);
  }
  color.rgb*=mix(vec3(1.),vec3(.54,.45,.412),shade.g);
  color.rgb+=shade.b*vec3(.116,.062,.027);
  color.rgb*=mix(vec3(.689,.548,.452),vec3(1.),room.x);
  gl_FragColor=color;
}`;
function cutDate(){
  const mask=document.createElement('canvas');
  mask.width=2048;mask.height=192;
  const c=mask.getContext('2d');
  const stamp=new T.CanvasTexture(mask);stamp.anisotropy=4;
  const day=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric'});
  let cursor=0,active;
  return {stamp,update(show){
    const time=Date.now();
    if(time<cursor&&show===active)return;
    active=show;
    const now=new Date(time);
    cursor=Math.min(time+30000,new Date(now.getFullYear(),now.getMonth(),now.getDate()+1).valueOf());
    const date=show?day.format(now):'';
    if(date===mask.dataset.date)return;
    mask.dataset.date=date;
    document.body.dataset.inscription=date;
    c.clearRect(0,0,2048,192);
    if(show){
      c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';
      c.font='700 107px "Palatino Linotype",Georgia,serif';
      c.letterSpacing='10px';
      c.fillText(date.toUpperCase(),1024,104,1856);
    }
    stamp.needsUpdate=true;
  }};
}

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
  const target=new T.WebGLRenderTarget(width,height,{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const buffer=target.texture;
  buffer.userData.field=source.userData.field;
  buffer.userData.side=source.userData.side;
  buffer.addEventListener('dispose',()=>target.dispose());
  const region=new T.Box2();
  const rows=Math.max(1,Math.floor(460800/width));
  let y=-1;
  return {buffer,advance(){
    if(y<0){
      // An empty render target can be cleared in one pass. Without that
      // clear, the driver zeroed a whole 5K texture on its first row upload.
      const last=renderer.getRenderTarget();
      try{
        renderer.setRenderTarget(target);
        renderer.clear(true,false,false);
      }finally{renderer.setRenderTarget(last);}
      y=0;return false;
    }
    const end=Math.min(height,y+rows);
    region.min.set(0,y);region.max.set(width,end);
    buffer.generateMipmaps=end===height;
    renderer.copyTextureToTexture(source,buffer,region,region.min);
    y=end;
    return end===height;
  }};
}

export function passage(wake,portrait,ledge=false){
  const scene=new T.Scene();
  const room={value:new T.Vector4(1,0,0,1)},wet={value:new T.Vector4(0,0,.08,.12)};
  const sky=climate(room,wet,window.wallDesk,wake);
  const textures={},grain=field(),time={value:0},turn={value:0};
  const loads=new AbortController();
  const base=ledge?'ledge':portrait?'seat':'window',inside=portrait&&!ledge;
  const date=ledge?cutDate():null;
  let view,cloth,table,gear,kit,readyToDraw=false,closed=false;
  const clock=inside?null:trainTime(window.wallDesk,wake,!portrait),heat={value:0};
  const directLight={value:null};
  const release=t=>{t?.dispose?.();t?.image?.close?.();};
  async function picture(n){
    const pixels=await coachData(n+'.png',bitmap,loads.signal);
    if(closed){pixels.close();return;}
    const t=new T.Texture(pixels);
    t.flipY=false;t.needsUpdate=true;
    if(n==='grove-sun')t.anisotropy=4;
    if(n==='basalt')t.wrapS=t.wrapT=T.RepeatWrapping;
    return t;
  }
  const settings=document.body.dataset;
  const full=!inside&&!!window.gosterTrip;
  let lightReady=false;
  async function landscape(key){
    if(!window.gosterWorld)return picture(key);
    const side=ledge&&!!window.gosterFiles?.['vista-side-'+key+'.bin'];
    return openRelief(key,side,{image:picture,release,signal:loads.signal,
      field:name=>coachData(name,undefined,loads.signal)});
  }
  const trip=inside?null:travel({get:landscape,release,wake,stage:stagePanorama,available:full,initial:settings,world:!!window.gosterWorld});
  const names=[base+'-sun',base+'-shade'];
  if(!inside){
    names.push('horizon','grove-sun','teton');
    if(window.gosterForest)names.push('woodland');
    if(window.gosterRock)names.push('basalt');
    if(!portrait&&window.gosterLinen)names.push('linen-sun','linen-shade');
    if(full)names.push('skies');
    if(full&&window.gosterFiles?.['faces.png'])names.push('faces');
    if(ledge)names.push('ledge-reverse');
    else if(full)names.push('window-reverse','linen-reverse');
  }
  const parts=['table-sun','table-shade','table-reverse'];
  // On an earlier installation keep the complete still life and its
  // original controls. Never mix a partial crop with the new geometry.
  const figures=!portrait&&window.gosterFiles?.['camera.bin']&&parts.every(n=>window.gosterFiles[n+'.png']);
  if(figures)names.push(...parts);
  const lens=figures&&loadKit(loads.signal).then(data=>{
    if(closed){data.maps.forEach(release);return;}
    kit=data;
  }).catch(()=>{});
  const ready=Promise.all([trip?.ready,lens,...names.map(async n=>{
    if(n==='woodland'){
      try{
        textures.woodland=await coachData('woodland.bin',undefined,loads.signal);
      }catch{/* An older scenery pack can still draw the original grove. */}
      return;
    }
    if(n==='teton'){
      textures.teton=await coachData('teton.bin',undefined,loads.signal);return;
    }
    try{textures[n]=await picture(n);}
    catch(e){if(!parts.includes(n)&&n!=='faces'&&n!=='basalt'&&n!=='skies'&&!n.startsWith('linen-')&&n!=='window-reverse')throw e;}
  })]).then(()=>{
    if(closed)return;
    if(inside)view=seat(scene,grain,time,turn,textures);
    else{
      view=coastline({scene,sky:textures.horizon,skies:textures.skies,room,wet,basalt:textures.basalt,faces:textures.faces,trees:textures['grove-sun'],
        grain,time,turn,terrain:textures.teton,woodland:textures.woodland,left:ledge});
      if(!portrait&&window.wallDesk?.primary)table=tableControls(wake,clock);
      if(kit&&parts.every(n=>textures[n])){
        gear=tableScene(kit,view.lightMap,table,wake,room);view.reflect(gear.pane.map);kit=null;settings.table='live';
      }
      delete textures.woodland;
      if(textures['linen-sun']&&textures['linen-shade'])cloth=linen(scene,textures,turn,view.lightMap,room);
      delete textures.teton;
      directLight.value=textures[base+'-sun'];
      layer(scene,{room,directLight,indirectLight:{value:textures[base+'-shade']},
        grain:{value:grain},occlusion:{value:view.lightMap},clock:time,turn,heat,
        ...(gear?.uniforms||{liveTable:{value:false},cleanFloor:{value:null},cleanShade:{value:null},brew:{value:new T.Vector2(.58145,.20288)}}),
        inscription:{value:date?.stamp||null}},ledge?writingDesk:cabin,true);
    }
    readyToDraw=true;wake();
  });
  return {ready,portrait,ledge,get loaded(){return readyToDraw;},get light(){return view?.light??1;},draw(renderer,inputs){
    if(!readyToDraw)return false;
    const stamp=clock?.sample(inputs,settings);
    time.value=(stamp?.time??inputs.time)%period;
    turn.value=time.value*(Math.PI*2/period);
    if(cloth)cloth.visible=settings.curtain!=='off';
    let moved=false;
    if(trip){
      const stop=trip.sample(stamp.time,settings,renderer,stamp.position,stamp.approach);
      clock.remember(stop.key);
      sky.update(stop,inputs.still);
      date?.update(settings.clock!=='off');
      heat.value=table?.update(view,renderer,stop)||0;
      if(settings.stop!==stop.key)settings.stop=stop.key;
      if(stop.unavailable)settings.routeError='offline';
      else if(settings.routeError)delete settings.routeError;
      const reverse=stop.place===1||stop.place===3||stop.place===4;
      directLight.value=reverse&&textures[base+'-reverse']||textures[base+'-sun'];
      if(cloth)cloth.material.uniforms.sunlight.value=reverse&&textures['linen-reverse']||textures['linen-sun'];
      view.tick(renderer,inputs,stop);
      if(gear)moved=gear.update(table?.motion,textures[reverse?'table-reverse':'table-sun'],
        textures['table-shade'],reverse,time.value,inputs.still);
      gear?.pane.update(renderer,time.value,moved,Math.abs(stop.gate)<3.1||room.value.x<.98);
      // The first sun reversal used to upload two large light bakes at
      // the tunnel midpoint. Either lighting direction can come first.
      if(full&&!lightReady){
        for(const name of [base+'-sun',base+'-reverse','linen-sun','linen-reverse',...parts]){
          if(textures[name])renderer.initTexture(textures[name]);
        }
        lightReady=true;
      }
    }else view.tick(renderer,inputs);
    const inFront=gear&&cloth?.visible;
    if(inFront)cloth.visible=false;
    renderer.render(scene,view.camera);
    gear?.draw(renderer,moved);
    if(inFront){
      cloth.visible=true;
      const clear=renderer.autoClear;renderer.autoClear=false;
      try{renderer.clearDepth();renderer.render(cloth,view.camera);}finally{renderer.autoClear=clear;}
    }
    return true;
  },dispose(){
    closed=true;loads.abort();sky.close();
    kit?.maps.forEach(release);gear?.dispose();
    if(gear)delete settings.table;
    date?.stamp.dispose();table?.dispose();clock?.dispose();trip?.dispose();grain.dispose();view?.dispose();
    for(const t of Object.values(textures))release(t);
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  }};
}
