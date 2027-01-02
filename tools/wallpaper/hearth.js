// Spun metal, a sealed glass flask and warm wax. All dimensions in metres.
// Profile reference was the 43 x 14 cm Astro. The bulb lights the desk as
// well as the wax and follows the lamp if a saved layout needs more room.
import * as T from './vendor/three.module.js';

const common=`
varying vec3 P,N,local;
uniform vec4 room,hearth;
uniform float phase;
`;
const vertex=common+`
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  local=position;P=p.xyz;
  N=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const optical=common+`
float sq(float x){return x*x;}
float glassStrip(vec3 w,float x,float spread,float y){
  return exp(-sq((w.x-x)/spread)-sq((w.y-y)*1.56));
}
vec3 reflected(vec3 r,float w){
  vec3 windowLight=vec3(.96,.774,.576)*(.20+.8*room.x);
  float edge=glassStrip(r,-.9,.038*w,.08)+.62*glassStrip(r,-.82,.032*w,.07);
  float panel=glassStrip(r,-.66,.19*w,.3)*.4+glassStrip(r,.94,.046*w,.045)*.73;
  return (edge+panel)*windowLight+vec3(.98,.795,.53)*
    (.59*glassStrip(r,.583,.022*w,.23)+.09*glassStrip(r,.59,.16*w,.1)+.11*exp(-sq(22.*(r.y+.3))));
}
`;
const metal=optical+`
void main(){
  vec3 n=normalize(N),v=normalize(cameraPosition-P),r=reflect(-v,n);
  float h=local.y;
  float edge=pow(1.-max(0.,dot(v,n)),3.);
  float band=smoothstep(.921,.978,abs(n.y));
  float fine=fract(sin(dot(floor(vec2(130.,11200.)*vec2(local.x,h)),vec2(21.13,1.064)))*412.66);
  float light=clamp(.42+.36*n.y-.29*n.x,.09,1.);
  vec3 brass=vec3(.60,.452,.28),steel=vec3(.254,.20,.155);
  float bead=smoothstep(.51,.85,abs(n.y));
  float lip=max(exp(-sq((h-.1506)/.0021)),exp(-sq((h-.391)/.0014)));
  vec3 alloy=mix(steel,brass,max(lip,bead*.55));
  float hot=hearth.w;
  vec3 shade=alloy*(.48+light*(.49+room.x*.38)+.28*band);
  shade+=reflected(r,1.77)*vec3(.925,.81,.70)*(.56+.4*light);
  shade+=alloy*(.37*edge+.096*(fine-.5));
  shade+=vec3(1.,.35,.056)*hot*(.10*exp(-abs(h-.148)*29.)+.40*lip);
  shade*=mix(.63,1.,smoothstep(.003,.012,h));
  if(h<.005||abs(h-.073)<.0012||abs(h-.077)<.00075||abs(h-.394)<.0008)shade*=.31;
  gl_FragColor=vec4(shade,1.);
}`;
// Smooth union of ellipsoids along the transmitted ray. Keeping a few
// moving controls costs much less than constructing a volume on every frame.
const flask=optical+`
uniform vec4 motion[9];
float blend(float a,float b,float k){
  float m=max(0.,k-abs(a-b))/k;
  return min(a,b)-m*m*k*.25;
}
void main(){
  vec3 n=normalize(N),v=normalize(cameraPosition-P);
  float facing=max(dot(n,v),0.);
  float fresnel=.041+.959*pow(1.-facing,4.);
  vec3 ray=refract(-v,n,.762);
  vec3 r=reflect(-v,n);
  float h=local.y;
  float fall=clamp((h-.15)/.236,0.,1.);
  float radius=mix(.070,.030,clamp((h-.193)/.193,0.,1.));
  float edge=abs(dot(local.xz,normalize(vec2(v.z,-v.x))))/radius;
  float shell=.15+.85*smoothstep(.84,.998,edge);
  float fill=1.-smoothstep(.3775,.379,h+.004*(facing-.75));
  float body=sqrt(max(0.,1.-edge*edge));
  float d=10.,back=0.;
  for(int i=0;i<9;i++){
    vec4 wax=motion[i];
    vec3 offset=local-wax.xyz;
    float scaleY=i<2?1.39:(i<6?.751:.96);
    vec3 ax=vec3(1.,scaleY,1.);
    vec3 k=ray*ax;
    float t=clamp(-dot(k,offset*ax)/dot(k,k),.004,max(.004,1.94*radius*body));
    vec3 s=(offset+ray*t)*ax;
    float e=length(s)-wax.w;
    if(e<d)back=t;
    d=blend(d,e,i<6?.014:.007);
  }
  float px=clamp(fwidth(d),.00024,.0018);
  float inside=fill*(1.-smoothstep(-px,px,d));
  float rim=exp(-abs(d)*188.);
  float bulb=exp(-fall*5.5);
  float glow=clamp(hearth.w+.27,0.,1.);
  vec3 fluid=mix(vec3(.943,.263,.022),vec3(1.,.853,.377),body*.63+bulb*.32);
  vec3 red=mix(vec3(.655,.018,.004),vec3(1.07,.128,.014),smoothstep(-.031,-.003,d));
  red+=vec3(.66,.31,.038)*(rim+bulb*.86);
  red+=vec3(.40,.174,.061)*back*3.;
  vec3 colour=mix(fluid,red,inside);
  colour+=vec3(1.,.655,.242)*(bulb*1.31+.095*rim)*fill;
  colour*=mix(vec3(.73,.55,.48),vec3(1.),glow);
  colour*=mix(.17,1.,fill);
  colour+=vec3(.93,.586,.239)*exp(-abs(h-.378)*592.)*(.37+.39*facing);
  colour*=mix(1.,.59,shell);
  colour+=reflected(r,.89)*(.52+.41*fresnel)+vec3(.805,.687,.524)*fresnel;
  colour+=vec3(1.,.849,.535)*exp(-sq(17.*(edge-.901)))*.164;
  float alpha=max(.17+fresnel*.78,fill*mix(.63+shell*.25+.10*bulb,.997,inside));
  gl_FragColor=vec4(colour,clamp(alpha,0.,1.));
}`;
const halo=`
varying vec2 st;
uniform vec4 hearth;
void main(){
  vec2 q=(st-.5)*vec2(4.7,4.);
  float a=exp(-dot(q,q)*.8)*.18+.12*exp(-dot(q,q)*1.79);
  a*=1.-smoothstep(.68,1.,2.*max(abs(st.x-.5),abs(st.y-.5)));
  gl_FragColor=vec4(1.,.376,.063,hearth.w*a);
}`;
export function lamp(scene,add,room,phase){
  const root=new T.Group(),metalGroup=new T.Group();
  scene.add(root);root.add(metalGroup);
  const list=Array.from({length:9},()=>new T.Vector4());
  const hearth=room.hearth,uniforms={motion:{value:list},room,phase,hearth};
  const alloy=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:metal});
  function lathe(points,m=alloy){
    const profile=points.map(([x,y])=>new T.Vector2(x/1000,y/1000));
    return add(metalGroup,new T.LatheGeometry(profile,96),m);
  }
  lathe([[0,0],[66,0],[68,1],[68,4],[69.6,5],[70,7],[69,9.6],[39,68],[37.4,73],[37,77],[38,81],
    [60.8,144],[62,148],[62,150],[60.8,151.5],[57.6,151.5],[55.9,146],[0,146]]);
  lathe([[0,390],[30,390],[30.4,391],[30.2,394],[27,427],[26,429],[24.5,430],[0,430]]);
  const flaskMesh=lathe([[56,149],[58.3,151],[67.1,178],[68.2,182],[68.7,187.5],[68.8,193],
    [68.6,199],[67.8,206],[31,371],[29.45,381],[29,395]],
    new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:flask,transparent:true}));
  flaskMesh.renderOrder=4;
  const bloom=add(root,new T.PlaneGeometry(.4,.62),new T.ShaderMaterial({
    uniforms:{hearth},transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 st;void main(){st=uv;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);
      gl_Position=projectionMatrix*(c+vec4(position.xy,0.,0.));}`,fragmentShader:halo}));
  bloom.renderOrder=5;bloom.position.set(0,.236,-.009);
  let signature='';
  function update(enabled,layout){
    const p=hearth.value;
    let x=-.379,z=.143;
    const safe=()=>Math.hypot(layout.camera.x-x,layout.camera.z-z)>.174&&
      Math.hypot(layout.cup.x-x,layout.cup.z-z)>.15&&
      Math.hypot(Math.max(0,Math.abs(layout.ticket.x-x)-.103),Math.max(0,Math.abs(layout.ticket.z-z)-.059))>.079;
    if(enabled&&!safe()){x=.716;z=.129;}
    root.visible=enabled&&safe();
    const next=String(root.visible)+x;
    const dirty=signature!==next;signature=next;
    if(!root.visible){p.w=0;return dirty;}
    root.position.set(x,.858,z);
    const light=.944-.61*room.value.x;
    const a=phase.value;
    p.set(x,1.077,z,light*(1.+.031*Math.sin(a*13)+.022*Math.sin(a*5.)));
    list[0].set(0,.137+.006*Math.sin(13*a),0,.043);
    list[1].set(.005,.389+.003*Math.cos(a*10),.003,.024);
    for(let i=2;i<9;i++){
      const k=i-2,t=a*[4,3,5,4,7,6,8][k]+[0,2.33,4.8,1.37,4.7,3.6,.81][k];
      const u=.5-.495*Math.cos(t+.123*Math.sin(3*t));
      const d=[.026,.021,.016,.012,.0078,.009,.0054][k]*(1.-.24*u);
      const width=.067-.040*u-d;
      const v=a*(i+1)+k*2.32;
      list[i].set(Math.sin(v)*width*.58,.152+.218*u,.43*width*Math.cos(v),d*(.97+.046*Math.sin(2*t)));
    }
    return dirty;
  }
  return {update,root,bloom};
}
