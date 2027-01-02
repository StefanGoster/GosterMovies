import * as T from './vendor/three.module.js';
import {lamp} from './hearth.js';
import {seating} from './seating.js';
import {seatMate} from './hero-seat.js';
import {reflection,writingTable,movable,veneers} from './carriage.js';
import {coachData} from './coach-data.js';
import {deskMotion,cameraPose,cupPose,curlTicket} from './table-motion.js';

const tau=Math.PI*2;
const format=[
  [6128,23772,144104,217640,291176,340200,1], // focusing barrel
  [2987,14478,387744,423588,459432,483328,-1], // optics
  [7548,24651,512284,602860,693436,753820,0], // body
  [1056,4056,803124,815796,828468,836916,2] // trim
];

async function decode(data){
  if(data.byteLength!==2430044||String.fromCharCode(...new Uint8Array(data,0,8))!=='GHCAM001')
    throw Error('Unexpected optical data');
  const bytes=new DataView(data);
  let offset=8;
  function read(){
    const n=bytes.getUint32(offset,true);offset+=4;
    if(!n||n>1000000||n+offset>data.byteLength)throw Error('Incomplete lens data');
    const raw=data.slice(offset,offset+n);offset+=n;return raw;
  }
  const mesh=read(),maps=[];
  if(mesh.byteLength!==845028)throw Error('Unknown camera');
  try{
    for(let i=0;i<9;i++){
      // glTF UVs start at the top of a JPEG. Both normal vectors and
      // albedo are interpreted explicitly by the shared material below.
      const bmp=await createImageBitmap(new Blob([read()],{type:'image/jpeg'}),
        {imageOrientation:'none',colorSpaceConversion:'none',premultiplyAlpha:'none'});
      if(bmp.width>2048||bmp.height>2048){bmp.close();throw Error('Oversized map');}
      const map=new T.Texture(bmp);
      map.flipY=false;map.anisotropy=4;map.needsUpdate=true;
      maps.push(map);
    }
    return {mesh,maps};
  }catch(e){
    for(const t of maps){t.image.close();t.dispose();}
    throw e;
  }
}

const vertex=`
varying vec2 st;
varying vec3 surfacePoint;
varying vec3 normalM;
varying vec4 clipPoint;
void main(){
  st=uv;
  vec4 world=modelMatrix*vec4(position,1.);
  surfacePoint=world.xyz;
  normalM=normalize(mat3(modelMatrix)*normal);
  clipPoint=projectionMatrix*viewMatrix*world;
  gl_Position=clipPoint;
}`;

// Small analytic light sources stand in for the brass, window, tabletop
// and warm cards of the Cycles set. Everything here is in world space.
const fragment=`
uniform sampler2D albedo,arm,relief,illumination;
uniform float glint,ripple,phase,sunSide;
uniform vec4 coffeeRing;
uniform vec4 room,hearth;
uniform vec3 color;
varying vec3 surfacePoint;
varying vec3 normalM;
varying vec2 st;
varying vec4 clipPoint;
float sq(float x){return x*x;}
float spot(vec3 V,vec3 a,float power){
  return pow(max(0.,dot(V,normalize(a))),power);
}
float card(vec3 V,vec3 n,vec2 size,float edge){
  vec3 across=normalize(cross(vec3(0,1,0),n));
  vec3 up=cross(n,across);
  float z=dot(n,V);
  vec2 s=abs(vec2(dot(across,V),dot(up,V))/max(.01,z));
  return (1.-smoothstep(size.x-edge,size.x+edge,s.x))*(1.-smoothstep(size.y-edge,size.y+edge,s.y))*step(0.,z);
}
vec3 bump(vec3 N,vec3 V,vec3 tex){
  vec3 dp1=dFdx(-V),dp2=dFdy(-V);
  vec2 du1=dFdx(st),du2=dFdy(st);
  vec3 r1=cross(dp2,N),r2=cross(N,dp1);
  vec3 T=r1*du1.x+r2*du2.x;
  vec3 B=r1*du1.y+r2*du2.y;
  float s=inversesqrt(max(max(dot(T,T),dot(B,B)),.0000001));
  return normalize(mat3(T*s,B*s,N)*tex);
}
void main(){
  vec3 V=normalize(cameraPosition-surfacePoint);
  vec3 N=normalize(normalM)*(gl_FrontFacing?1.:-1.);
  vec3 L=normalize(vec3(.326*sunSide,.24,-1.));
  vec3 light=texture2D(illumination,clipPoint.xy/clipPoint.w*.5+.5).rgb;
  float sun=light.x*room.x*(1.-.43*room.z);
  vec3 base=color;
  float ao=1.,rough=.38,metal=0.,coat=.035;
  #ifdef SCAN
    vec3 pbr=texture2D(arm,st).rgb;
    ao=.16+.84*pbr.x;rough=clamp(pbr.g,.09,.93);metal=pbr.b;
    vec3 norm=texture2D(relief,st).xyz*2.-1.;
    N=bump(N,cameraPosition-surfacePoint,norm);
    base=pow(texture2D(albedo,st).rgb,vec3(2.2));
  #endif
  #ifdef GLASS
    coat=.083;rough=.048;base=vec3(.005,.011,.012);
    ao=.75;
  #endif
  #ifdef CHINA
    rough=.17;coat=.065;
    ao=.54+.46*smoothstep(.858,.888,surfacePoint.y);
    ao*=.82+.18*smoothstep(.01,.064,length(surfacePoint.xz-vec2(.187,.246)));
  #endif
  #ifdef BRASS
    rough=.22;metal=.92;
  #endif
  #ifdef COFFEE
    vec2 p=(st-.5)*2.;
    float d=length(p),w=length(p+vec2(.12,-.25));
    vec2 a=normalize(p+.0001);
    float ring=sin(w*19.-phase*58.);
    N=normalize(N+vec3(ring*a.x+.45*sin(13.*p.y+phase*35.),0.,ring*a.y)*.19*ripple);
    vec2 fromLine=surfacePoint.xz-coffeeRing.xy;
    float travelled=length(fromLine);
    float radial=sin(travelled*934.-coffeeRing.z*9.4);
    float wavelet=coffeeRing.w*(1.-smoothstep(.002,.036,travelled))*(1.-smoothstep(.65,.98,d));
    vec2 gradient=fromLine/(travelled+.0004);
    N=normalize(N+vec3(gradient.x,0.,gradient.y)*wavelet*radial*.34);
    float froth=smoothstep(.82,.95,d+.024*sin(17.*p.x+5.*p.y));
    float bubbles=smoothstep(.62,.98,sin(131.*p.x)*cos(87.*p.y));
    base=mix(vec3(.026,.005,.001),vec3(.42,.16,.028)*(1.+.42*bubbles),froth);
    rough=.168+.31*froth;coat=.025*(1.-.7*froth);
  #endif
  #ifdef PAPER
    vec4 face=texture2D(albedo,st);
    if(face.a<.46)discard;
    base=pow(face.rgb,vec3(2.2));
    rough=.9;coat=.002;
  #endif
  float ndv=max(0.,dot(N,V));
  vec3 R=reflect(-V,N);
  float ambient=.195+.185*max(0.,N.y)+.19*max(0.,N.z)+.078*max(0.,-N.x);
  vec3 soft=vec3(1.,.855,.724)*ambient;
  vec3 radiance=soft+sun*vec3(1.,.735,.45)*(.145+1.83*max(0.,dot(N,L)));
  radiance+=vec3(.205,.098,.042)*max(0.,-N.y);
  float rim=pow(1.-ndv,4.);
  vec3 F=mix(vec3(coat),base,metal);
  F=mix(F,vec3(.84),rim*(1.-.77*rough));
  float width=.021+.42*rough;
  float top=card(R,normalize(vec3(.15,.14,-1.)),vec2(1.42,.57),width);
  float edge=card(R,normalize(vec3(-.62,.52,.8)),vec2(.134,.54),width);
  float key=card(R,normalize(vec3(.65,.78,.56)),vec2(.64,.198),width);
  vec3 spec=vec3(1.,.81,.54)*(.13+.15*max(0.,R.y));
  spec+=vec3(1.,.9,.73)*(top*(.72+sun*1.58)+edge*.9+key*.54);
  spec+=vec3(1.,.76,.38)*spot(R,L,2./max(.002,sq(rough)))*sun*3.;
  spec*=1.-.67*rough;
  vec3 rgb=(base*radiance*(1.-.71*metal)+spec*F)*ao;
  #ifdef COFFEE
    // The inside of the cup masks the lower window. Break up its
    // reflection along a dark meniscus rather than lighting the liquid
    // like a horizontal mirror. The crest tracks the changing normal.
    float highlight=smoothstep(.18,.74,p.y+.21*p.x+.66*N.z);
    float meniscus=1.-smoothstep(.925,.998,d);
    vec3 reflection=spec*vec3(.145,.093,.052)*(.02+.98*highlight*highlight);
    rgb=(base*(.7+.43*sun)+reflection*(1.-.57*froth))*meniscus;
    rgb+=vec3(.32,.217,.115)*wavelet*pow(max(0.,radial),5.);
    rgb+=smoothstep(.87,.96,d)*meniscus*vec3(.087,.033,.006)*sun;
  #endif
  #ifdef SCAN
    rgb+=F*vec3(.35,.239,.122)*glint*spot(R,vec3(-.325+.18*sin(phase*43.),.76,.52),64.);
  #endif
  #ifdef GLASS
    // Coated front element and a travelling highlight as the train turns.
    vec3 path=normalize(vec3(-.88+.34*sin(phase*30.),-.21+.25*cos(phase*30.),-.14));
    float ghost=spot(R,path,39.);
    rgb+=vec3(.025,.046,.05)*(rim+.21*top)+vec3(.24,.16,.09)*glint*ghost;
    rgb+=vec3(.009,.014,.017)*(.5+.5*R.x)*sun;
  #endif
  #ifdef PAPER
    rgb=base*vec3(.96,.92,.86)*(.69+.37*sun+.21*N.z);
  #endif
  // Soft shoulder, then display-referred attenuation inside the tunnel.
  rgb=pow(max(vec3(0.),rgb/(1.+.38*rgb)),vec3(.45455));
  float lamplight=max(light.g,1.-room.x);
  rgb*=mix(vec3(1.),vec3(.682,.56,.452),lamplight);
  rgb+=vec3(.181,.092,.034)*lamplight*max(0.,dot(N,normalize(vec3(.15,.72,.65))))*ao;
  rgb+=light.b*vec3(.152,.088,.048);
  vec3 toBulb=hearth.xyz-surfacePoint;
  vec3 ray=normalize(toBulb);
  float power=hearth.w/(.66+dot(toBulb,toBulb)*4.4);
  vec3 cream=vec3(1.,.514,.194);
  float warmth=max(0.,dot(N,ray));
  float glintLamp=pow(max(0.,dot(R,ray)),mix(106.,14.,rough));
  rgb+=(pow(max(vec3(.001),base),vec3(.4545))*(warmth+.12)*.43+
    .71*glintLamp*(1.-.83*rough)+rim*.113)*ao*cream*power;
  rgb+=lamplight*vec3(1.,.83,.57)*(.036*rim+.068*pow(max(0.,R.y),6.));
  gl_FragColor=vec4(rgb,1.);
}`;

const projection=`
#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
uniform float sunSide;
varying float height;
void main(){
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec3 w=(modelMatrix*vec4(transformed,1.)).xyz;
  height=max(0.,w.y-.858);
  vec2 floorPoint=w.xz+vec2(-.326*sunSide,1.)*(height/.24);
  vec2 loc=(floorPoint-vec2(.178,.301))/vec2(.65,.27);
  gl_Position=vec4(loc,0.,1.);
}`;
const shadow=`
uniform sampler2D projectionMap,illumination;
uniform vec3 cup,body,plate,note,contacts[4];
uniform float sunSide,tilt;
varying vec4 clipPoint;
varying vec3 surfacePoint;
vec2 project(vec2 p){
  vec2 q=(p-vec2(.178,.301))/vec2(1.3,.54)+.5;
  return texture2D(projectionMap,q).rg;
}
float source(vec2 p){
  float s=project(p).x*2.;
  float r=.0026+.0147*project(p).y;
  for(int i=0;i<10;i++){
    float a=float(i)*2.399963;
    s+=project(p+vec2(cos(a),sin(a))*r*sqrt(.5+float(i))*.35).x;
  }
  return s/12.;
}
float contact(vec2 d,vec2 size){
  vec2 f=(d/size);
  return exp(-dot(f,f)*1.9);
}
void main(){
  vec3 light=texture2D(illumination,clipPoint.xy/clipPoint.w*.5+.5).rgb;
  vec2 p=surfacePoint.xz;
  float mask=source(p);
  vec2 d=p-body.xz;
  float a=-1.03-1.883*tilt;
  vec2 offset=mat2(cos(a),sin(a),-sin(a),cos(a))*d;
  float camera=(.63*contact(offset+vec2(0,.02),vec2(.096,.032))+
    .28*contact(offset-vec2(.004,.028),vec2(.048,.036)))*exp(-55.*abs(body.y-.858));
  float saucer=.84*contact(p-plate.xz,vec2(.089,.08));
  float spill=contact(p-cup.xz,vec2(.109,.1))*exp(-24.*abs(cup.y-.858));
  vec2 paper=p-note.xz;
  float stock=.3*contact(paper,vec2(.107,.052));
  // Near-field occlusion for shoes and planted knuckles. The broad
  // direction and penumbra still come from the height projection.
  float nearShade=0.;
  for(int i=0;i<4;i++){
    vec3 mark=contacts[i];
    float h=max(0.,mark.y-.858);
    vec2 delta=p-mark.xz;
    float width=(i<2?.014:.009)+h*.24;
    nearShade+=.66*(1.-smoothstep(.002,.029,h))*contact(delta,vec2(width));
  }
  float shade=clamp(nearShade+mask*(.083+.307*light.x)+camera+saucer+.19*spill+stock,0.,.87);
  vec2 k=abs(p-vec2(.178,.301));
  shade*=1.-smoothstep(.239,.261,k.y);
  gl_FragColor=vec4(.108,.049,.021,shade);
}`;

// A real two-colour ticket. Keep type large enough for the projected
// surface. The punched edge is carried by the mesh as the paper curls.
function stock(){
  const image=document.createElement('canvas');
  image.width=1472;image.height=592;
  const g=image.getContext('2d'),ox='#943b28',ink='#44352a';
  let seed=392;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  g.fillStyle='#efe0bf';g.fillRect(0,0,1472,592);
  for(let i=0;i<30000;i++){
    g.fillStyle=i%2?'#4422090d':'#ffffff33';
    g.fillRect(random()*1472,random()*592,random()*6+1,random()*1.6+.6);
  }
  const box=(x,y,w,h,b=4,c=ink)=>{
    g.lineWidth=b;g.strokeStyle=c;g.strokeRect(x,y,w,h);
  };
  box(42,37,1005,518,7);box(61,54,964,484,3);
  box(1140,37,289,518,7);box(1156,54,257,484,3);
  function text(label,x,y,size,w,tone=ink,weight=660){
    g.save();g.font=weight+' '+size+'px Georgia, serif';
    g.textAlign='center';g.textBaseline='middle';g.fillStyle=tone;
    g.fillText(label,x,y,w);g.restore();
  }
  text('S C E N I C    R A I L W A Y',544,114,62,845,ox);
  text('OBSERVATION',546,293,144,924);
  g.fillStyle=ink;
  for(const y of [167,399])g.fillRect(61,y,963,4);
  for(const x of [376,700])g.fillRect(x,399,4,137);
  text('ONE WAY',218,471,60,261,ox);text('CAR  02',536,471,62,245);text('SEAT  8',863,471,62,244);
  text('02',1245,155,114,146,ox);text('8',1288,345,218,205);
  text('SOUVENIR',1285,486,44,241);
  g.translate(969,164);g.rotate(-.245);g.globalAlpha=.7;
  for(const [radius,w] of [[117,7],[98,3]]){
    g.strokeStyle=ox;g.beginPath();g.arc(0,0,radius,0,tau);g.lineWidth=w;g.stroke();
  }
  text('RAIL',0,1,62,158,ox);
  g.lineWidth=4;g.strokeRect(-86,-40,172,79);
  g.resetTransform();g.globalAlpha=1;g.globalCompositeOperation='destination-out';
  for(const [x,y,r] of [[0,296,35],[1472,296,35],[1338,163,27],[1096,0,16],[1096,592,16]]){
    g.beginPath();g.arc(x,y,r,0,tau);g.fill();
  }
  for(let v=38;v<564;v+=23)g.fillRect(1091,v,10,13);
  const t=new T.CanvasTexture(image);t.anisotropy=8;return t;
}

function optics(group,kit,material,add){
  const {mesh,maps}=kit;
  const matrix=[];
  const min=new T.Vector3(Infinity,Infinity,Infinity),max=new T.Vector3(-Infinity,-Infinity,-Infinity);
  for(const [count,n,p,q,t,i,part] of format){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(mesh,p,3*count),3));
    geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(mesh,q,3*count),3));
    geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(mesh,t,2*count),2));
    geo.setIndex(new T.BufferAttribute(new Uint16Array(mesh,i,n),1));
    geo.computeBoundingBox();min.min(geo.boundingBox.min);max.max(geo.boundingBox.max);
    const m=part<0?material('GLASS'):material('SCAN',0xffffff,maps.slice(part*3,part*3+3));
    matrix.push(add(group,geo,m));
  }
  const pivot=max.add(min).multiplyScalar(.5);pivot.y=min.y;
  for(const m of matrix)m.position.copy(pivot).multiplyScalar(-1);
  // An untextured glass primitive also contains the viewfinder. Only
  // move vertices that follow the focusing barrel out of the body.
  const lens=matrix[1].geometry.getAttribute('position');
  const origin=lens.array.slice();
  let last=NaN;
  return distance=>{
    if(Math.abs(distance-last)<.00001)return;
    last=distance;matrix[0].position.z=-pivot.z+distance;
    for(let k=2;k<origin.length;k+=3){
      const z=origin[k],blend=Math.max(0,Math.min(1,(z-.021)/.009));
      lens.array[k]=z+distance*blend;
    }
    lens.needsUpdate=true;
  };
}
const cols=48,rows=10;
function crockery(group,saucer,material,add){
  function form(parent,points,mat){
    const shape=new T.LatheGeometry(points.map(([r,z])=>new T.Vector2(r,z)),96);
    return add(parent,shape,mat);
  }
  const cream=material('CHINA',0xf3dfbf),brass=material('BRASS',0xe7b65c);
  form(saucer,[[.00001,.002],[.034,0],[.039,.0004],[.055,.004],[.071,.012],[.073,.0155],
    [.072,.017],[.067,.017],[.049,.009],[.036,.005],[.033,.0043],[.0001,.0043]],cream);
  form(group,[[.001,.005],[.024,.0043],[.027,.005],[.027,.008],[.034,.011],[.037,.015],
    [.04,.022],[.042,.036],[.043,.061],[.0445,.07],[.044,.072],[.043,.0727],[.0415,.0727],
    [.0405,.072],[.039,.068],[.0375,.037],[.035,.025],[.03,.017],[.001,.016]],cream);
  form(group,[[.04437,.068],[.04456,.0693]],brass);
  const points=[];
  for(let i=0;i<=48;i++){
    const a=-2.13+4.26*i/48,d=.042+.024*Math.cos(a);
    points.push(new T.Vector3(Math.cos(.17)*d,.038+.018*Math.sin(a),-Math.sin(.17)*d));
  }
  const handle=new T.CatmullRomCurve3(points);
  add(group,new T.TubeGeometry(handle,64,.0051,12,false),cream);
  const surface=add(group,new T.CircleGeometry(.0391,96).rotateX(-Math.PI/2),material('COFFEE'));
  surface.position.y=.0601;
  return surface;
}

export async function loadKit(signal){
  const [kit,wood]=await Promise.all([coachData('camera.bin',decode,signal),veneers().catch(()=>[])]);
  kit.wood=wood;kit.maps.push(...wood);return kit;
}

export function tableScene(kit,lightMap,controls,wake,room={value:new T.Vector4(1,0,0,1)}){
  const camera=new T.PerspectiveCamera(360/Math.PI*Math.atan(36*9/32/21.35),16/9,.02,4);
  camera.position.set(.031,1.284,1.111);camera.lookAt(.071,1.146,0);
  const scene=new T.Scene(),ground=new T.Scene();
  const maps=kit.maps;
  const glass=new T.Group(),tea=new T.Group(),saucer=new T.Group(),ticket=new T.Group();
  scene.add(glass,tea,saucer,ticket);
  saucer.position.set(.187,.858,.246);
  ticket.position.set(-.012,.858,.346);ticket.rotation.y=.226893;
  const hearth=room.hearth={value:new T.Vector4(-.379,1.077,.143,0)};
  const light={value:lightMap},sunSide={value:1},phase={value:0},glint={value:0},ripple={value:0},tilt={value:0};
  const shadowMap=new T.WebGLRenderTarget(1152,480,{depthBuffer:false});
  const coffeeRing={value:new T.Vector4(0,0,0,0)};
  function material(kind,color=0xffffff,textures=[]){
    const [albedo,arm,relief]=textures;
    return new T.ShaderMaterial({side:T.DoubleSide,defines:{[kind]:1},
      uniforms:{room,hearth,glint,phase,ripple,coffeeRing,sunSide,illumination:light,color:{value:new T.Color(color)},
        albedo:{value:albedo},arm:{value:arm},relief:{value:relief}},
      vertexShader:vertex,fragmentShader:fragment});
  }
  const geometry=new Set(),paint=new Set();
  function add(parent,g,m){
    const part=new T.Mesh(g,m);part.frustumCulled=false;parent.add(part);
    geometry.add(g);paint.add(m);return part;
  }
  const lens=optics(glass,kit,material,add);
  const liquid=crockery(tea,saucer,material,add);
  const ink=stock();maps.push(ink);
  const leaf=new T.PlaneGeometry(.184,.074,cols,rows).rotateX(-Math.PI/2);
  const pos=leaf.attributes.position,base=pos.array.slice();
  add(ticket,leaf,material('PAPER',0xffffff,[ink]));
  // Render a projected silhouette only as the geometry moves. Do not
  // light or render a second copy of the train for shadows.
  const cast=new T.ShaderMaterial({
    uniforms:{sunSide},depthWrite:false,depthTest:false,side:T.DoubleSide,vertexShader:projection,
    fragmentShader:'varying float height; void main(){gl_FragColor=vec4(1.,clamp(height*12.,0.,1.),0.,1.);}'});
  const contacts=Array.from({length:4},()=>new T.Vector3(0,2,0));
  const floor=add(ground,new T.PlaneGeometry(1.265,.511).rotateX(-Math.PI/2),
    new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{
      contacts:{value:contacts},projectionMap:{value:shadowMap.texture},illumination:light,tilt,
      body:{value:glass.position},cup:{value:tea.position},plate:{value:saucer.position},note:{value:ticket.position},sunSide},vertexShader:vertex,fragmentShader:shadow}));
  floor.position.set(.178,.8581,.301);
  camera.updateMatrixWorld();
  const surface=new T.Vector3(),brew={value:new T.Vector2(.58145,.20288)};
  const bg=new T.Color();
  let before=-100;
  const focus={camera:0,cup:0,ticket:0};
  let curve=-1,flap=0,oldLift=-1,oldHeight=-1,oldTilt=-1,oldSide=0,oldLens=-1,oldRoll=-1;
  const cleanFloor={value:null},cleanShade={value:null},liveTable={value:true};
  const desk=movable(camera,controls,wake);
  writingTable(add,ground,vertex,{room,hearth,sunSide,phase,cleanFloor,illumination:light},kit.wood||[]);
  const mate=seatMate({contacts,water:coffeeRing.value,camera,scene,glass,tea,light,sunSide,room,desk,controls,wake});
  const fixture=lamp(scene,add,room,phase);
  const pane=reflection(camera,scene,ground);
  const view=seating(camera,desk);
  return {uniforms:{cleanFloor,cleanShade,liveTable,brew},pane,landscape:view.landscape,
    update(state,direct,shade,reverse,t,still){
      cleanFloor.value=direct;cleanShade.value=shade;
      // Resolve even sub-pixel paper motion at the loop boundary.
      // Otherwise the previous cycle can leave its final shadow cached.
      const wrapped=t<before;
      const mix=1-Math.exp(-Math.min(.085,Math.max(0,t-before))*13);
      before=t;
      for(const key of ['camera','cup','ticket']){
        const target=state?.hover===key?1:0;
        focus[key]+=(target-focus[key])*mix;
      }
      const p=deskMotion(t,state?.camera??8,state?.cup??8,state?.ticket??8,focus,still||state?.reduced);
      const loc=desk.layout,pose=cameraPose(p,loc),cup=cupPose(p,loc);
      glass.position.set(pose.x,pose.y,pose.z);
      saucer.position.set(loc.cup.x,.858,loc.cup.z);
      ticket.position.set(loc.ticket.x,.858,loc.ticket.z);
      glass.rotation.set(pose.pitch,pose.yaw,pose.roll,'YXZ');
      tea.position.set(cup.x,cup.y,cup.z);
      liquid.rotation.z=.026*Math.sin(t*tau*59/144)*p.ripple;
      lens(p.lens);
      const flex=wrapped||Math.abs(curve-p.curve)>.00008||Math.abs(flap-p.flap)>.00032;
      if(flex){
        curlTicket(pos.array,base,cols,rows,p.curve,p.flap);
        pos.needsUpdate=true;leaf.computeVertexNormals();
        curve=p.curve;flap=p.flap;
      }
      glint.value=p.glint;ripple.value=p.ripple;phase.value=t*tau/144;tilt.value=p.tilt;
      sunSide.value=reverse?-1:1;
      const lampChanged=fixture.update(document.body.dataset.lava!=='off',desk.layout);
      const guestMotion=mate?.update(still||state?.reduced);
      view.update(document.body.dataset.couch==='on',mate?.mark,still||state?.reduced,performance.now());
      mate?.place();
      surface.set(cup.x,cup.y+.0601,cup.z).project(camera);
      brew.value.set((surface.x*.5+.5-view.crop.x)/view.crop.z,(surface.y*.5+.5-view.crop.y)/view.crop.z);
      const dirty=desk.change()||lampChanged||guestMotion||flex||Math.abs(p.lift-oldLift)>.000025||Math.abs(p.height-oldHeight)>.000025||
        Math.abs(p.tilt-oldTilt)>.0001||Math.abs(pose.roll-oldRoll)>.001||
        Math.abs(p.lens-oldLens)>.0003||sunSide.value!==oldSide;
      if(dirty){
        oldLift=p.lift;oldHeight=p.height;oldTilt=p.tilt;oldSide=sunSide.value;oldRoll=pose.roll;oldLens=p.lens;
      }
      return dirty;
    },
    draw(renderer,dirty){
      const current=renderer.getRenderTarget(),clear=renderer.autoClear;
      renderer.autoClear=false;
      try{
        if(dirty){
          const alpha=renderer.getClearAlpha();renderer.getClearColor(bg);
          const vapour=mate?.smoke,show=vapour?.visible;
          if(vapour)vapour.visible=false;
          fixture.bloom.visible=false;
          scene.overrideMaterial=cast;
          try{
            renderer.setRenderTarget(shadowMap);renderer.setClearColor(0,0);renderer.clear(true,false,false);
            renderer.render(scene,camera);
          }finally{
            fixture.bloom.visible=true;
            scene.overrideMaterial=null;
            if(vapour)vapour.visible=show;
            renderer.setRenderTarget(current);renderer.setClearColor(bg,alpha);
          }
        }
        renderer.clearDepth();
        renderer.render(ground,camera);
        renderer.render(scene,camera);
      }finally{renderer.autoClear=clear;}
    },
    dispose(){
      for(const g of geometry)g.dispose();
      for(const m of paint)m.dispose();
      cast.dispose();shadowMap.dispose();pane.dispose();
      for(const t of maps){t.image?.close?.();t.dispose();}
      maps.length=0;
    }
  };
}
