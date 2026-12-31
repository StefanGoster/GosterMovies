// An interpretation of the Giza plateau in the Old Kingdom. Lengths in
// metres. Distances along the river and sight lines are composed to fit the
// two windows. The camera sees the shells, plain and piers from below too.
import * as T from './vendor/three.module.js';

const casing=`
varying vec3 p,world,samplePoint,normalWorld;
varying vec2 tile;
attribute vec3 courses;
void main(){
  normalWorld=normal;
  samplePoint=position;
  p=courses;
  tile=uv;
  vec4 v=modelMatrix*vec4(position,1.);
  world=v.xyz;
  gl_Position=projectionMatrix*viewMatrix*v;
}`;
const surface=`
uniform sampler2D grain,stone,sunMap;
uniform mat4 sunView;
uniform vec3 direction;
uniform vec3 sunDir;
uniform float turn;
varying vec3 p,world,samplePoint,normalWorld;
varying vec2 tile;
float value(vec2 uv){return texture2D(grain,uv/256.).r;}
float rand(vec2 uv){return fract(52.982*fract(dot(uv,vec2(.06711056,.00583715))));}
float sunlight(vec3 pos,vec3 normal){
  vec3 coord=(sunView*vec4(pos+normal*.63,1.)).xyz*.5+.5;
  if(any(greaterThan(abs(coord.xy-.5),vec2(.499))))return 1.;
  float sum=0.;
  for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){
    vec2 pixel=vec2(float(i),float(j))*.884/2048.;
    sum+=step(coord.z-.00049,textureLod(sunMap,coord.xy+pixel,0.).r);
  }
  return sum/9.;
}
void main(){
  if(world.y< -18.)discard;
  vec3 a=samplePoint;
  vec3 n=normalize(normalWorld);
  if(p.x<.5&&n.y<0.)n=-n;
  vec3 sun=direction;
  float shadow=sunlight(a,n);
  float direct=max(0.,dot(n,sun));
  vec2 uv=vec2(a.x+.476*a.z,a.y-a.z*.31);
  float wash=value(uv*.104)*.72+value(uv*.37)*.28;
  float grit=value(uv*1.76);
  vec3 stoneGrain=texture2D(stone,uv*vec2(.028,.029)).rgb;
  float folds=texture2D(stone,(uv.yx+uv*vec2(.7,1.2))*.006).r;
  float wind=value(uv*vec2(.021,.029)+vec2(1.79*sin(turn),cos(turn)));
  vec3 ray=normalize(vec3(world.xy,-world.z));
  float glow=exp(-4.62*length(ray-normalize(sunDir)));
  vec3 c=vec3(0.);
  if(p.x<.5){
    float layer=a.y*.57+wash*.717+a.x*.006;
    float strata=.806+.178*value(vec2(a.x*.007,layer*1.14))+.089*grit;
    vec3 alluvium=mix(vec3(.246,.168,.062),vec3(.478,.339,.126),wash);
    vec3 sand=mix(vec3(.621,.337,.164),vec3(.968,.726,.424),.24+.65*wash);
    c=mix(alluvium,sand,smoothstep(-14.,-5.,a.y+5.*grit));
    c*=strata*(.631+.799*direct)*p.z*(.79+.29*wind);
    c*=.64+.792*stoneGrain.g+.356*folds;
    c*=.54+.46*smoothstep(-18.,-15.7,world.y);
  }else{
    // The staggered block pattern fades below pixel scale to avoid
    // moire and shimmer on distant masonry.
    vec2 grid=tile*vec2(.678,1.32);
    vec2 footprint=max(fwidth(grid),vec2(.02));
    grid.x+=floor(grid.y)*.5;
    float block=rand(floor(grid));
    vec2 edge=abs(fract(grid)-.5);
    vec2 seam=smoothstep(vec2(.423)-.22*footprint,vec2(.507),edge);
    float cut=max(seam.x*(1.-smoothstep(.167,.544,footprint.x)),seam.y*(1.-smoothstep(.167,.544,footprint.y)));
    block=mix(block,.5,smoothstep(.238,.583,max(footprint.x,footprint.y)));
    bool red=(p.x>1.5&&p.x<2.5&&tile.y<15.)||p.x>3.5;
    vec3 rock=red?vec3(.567,.292,.196):p.x>2.5?vec3(.801,.56,.363):vec3(1.,.952,.854);
    vec3 light=mix(vec3(.468,.334,.296),vec3(1.01,.938,.856),smoothstep(-.11,.47,dot(n,sun)));
    c=rock*light*(.638+.182*wash+.047*grit+.066*block+.466*stoneGrain.r-.142*cut)*p.z;
    if(p.x<2.5){
      c*=.784+.216*smoothstep(0.,6.,tile.y);
      float polish=pow(max(0.,dot(reflect(normalize(world),n),sun)),32.);
      c+=vec3(.341,.186,.08)*(polish+.314*smoothstep(.987,1.,p.y));
    }
  }
  c*=mix(vec3(.541,.41,.393),vec3(1.),shadow);
  float dust=1.-exp(.000296*world.z);
  dust+=.17*(1.-smoothstep(-8.,57.,a.y))*(.547+wind*.5);
  c=mix(c,vec3(.997,.656,.361),dust);
  c+=vec3(.396,.205,.092)*glow*(.57+wind*.375);
  gl_FragColor=vec4(c,1.);
}`;

export function plateau(scene,grain,turn,sunDir,sequence,stone){
  const rng=sequence(497),xyz=[],st=[],color=[],index=[];
  const vertex=(v,s,t,mode=0,height=0,light=1)=>{
    xyz.push(...v);st.push(s,t);color.push(mode,height,light);
  };
  const face=(a,b,c,d,mode=0,light=1)=>{
    const i=xyz.length/3;
    const distance=([x,y,z],[u,v,w])=>Math.hypot(u-x,v-y,w-z);
    const w=distance(a,b),h=distance(a,d);
    vertex(a,0,0,mode,0,light);vertex(b,w,0,mode,0,light);
    vertex(c,w,h,mode,1,light);vertex(d,0,h,mode,1,light);
    index.push(i,i+1,i+2,i,i+2,i+3);
  };
  function block(x,y,z,w,h,d,mode=3,light=1){
    const r=x+w*.5,l=x-w*.5,f=z+d*.5,b=z-d*.5,t=y+h;
    face([l,y,f],[r,y,f],[r,t,f],[l,t,f],mode,light);
    face([l,y,b],[l,y,f],[l,t,f],[l,t,b],mode,.795*light);
    face([r,y,f],[r,y,b],[r,t,b],[r,t,f],mode,light);
    face([l,t,f],[r,t,f],[r,t,b],[l,t,b],mode,light);
  }
  function pyramid(x,y,z,w,h,mode=1){
    const rot=.048;
    const dir=i=>[Math.cos(i*Math.PI/2+rot)*w/Math.SQRT2+x,y,Math.sin(i*Math.PI/2+rot)*w/Math.SQRT2+z];
    // One unbroken plane per face, projecting the cut block courses
    // horizontally. The apex shares the exact coordinate on every face.
    for(let j=0;j<4;j++){
      const k=xyz.length/3;
      vertex(dir(j),0,0,mode);vertex(dir(j+1),w,0,mode);
      vertex([x,y+h,z],.5*w,h,mode,1);
      index.push(k,k+2,k+1);
    }
    for(let j=0;j<4;j++){
      const base=(k,s,h)=>{
        const [u,,v]=dir(k);
        return [x+(u-x)*s,y+h,z+(v-z)*s];
      };
      face(base(j,1,0),base(j+1,1,0),base(j+1,1.047,0),base(j,1.047,0),3,1.22);
      face(base(j,1.047,0),base(j+1,1.047,0),base(j+1,1.059,-3.72),base(j,1.059,-3.72),3,.83);
      face(base(j,1.059,-3.72),base(j+1,1.059,-3.72),base(j+1,1.17,-35),base(j,1.17,-35),0,.717);
    }
  }

  // Multiple terraces rise out of a single continuous riverbank.
  const plain=(x,z)=>{
    const j=Math.sin(.012*x+.008*z)*3.141+Math.cos(.021*x-.018*z)*2.301+.675*Math.sin(.104*x);
    const offset=3.76*Math.sin(x*.031)+5.41*Math.cos(.007*x)+1.246*Math.sin(.117*x);
    const t=Math.max(0,Math.min(1,(-z-268+offset*1.68)/354));
    return -21.34+55.81*(t*t*(3-2*t))+.781*j+offset*.417-5.3*Math.sin(x*.004);
  };
  const w=276,h=59;
  for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
    const x=-2360+3900*i/w,z=-221-j*17.786;
    const y=plain(x,z)+rng()*1.83;
    const k=xyz.length/3;
    const shadow=Math.sin(x*.021+z*.009)*.071;
    vertex([x,y,z],0,0,0,0,.912+.174*rng()+shadow);
    if(i&&j)index.push(k-w-2,k-w-1,k,k,k-1,k-w-2);
  }
  // Far desert ridges are behind the temples even from the portrait view.
  for(let j=0;j<6;j++){
    const z=-1350-97*j;
    const crown=x=>[x,39+6*j+14*Math.sin(x*.011+j)+21*Math.sin(x*.004+j)+rng()*4,z];
    let prev=crown(-4096);
    for(let x=-4080;x<=2400;x+=16){
      const curr=crown(x);
      face([x-16,-18,z+20],[x,-18,z+20],curr,prev,0,1+j*.036);prev=curr;
    }
  }

  // Menkaure with lower granite courses, Khafre on higher ground, Khufu
  // closer to the channel. Three smaller companions sit off the main axis.
  pyramid(-357,40,-880,104,65,2);
  pyramid(-66,42,-757,215.25,143.5);
  pyramid(213,34,-692,230.3,146.6);
  for(let i=0;i<3;i++)pyramid(359+i*57,35,-659-i*31,44.8,28.3);
  for(let i=0;i<3;i++)pyramid(-443-i*48,40,-865-i*16,32,20);
  // Causeways descend into the valley. Sides, gateway and lintels share
  // the same heights, with their foundations buried below local grade.
  for(const [x,z,width] of [[206,-538,44],[-55,-614,55],[-325,-754,32]]){
    const end=x-111;
    for(let j=0;j<32;j++){
      const t=j/32,step=(j+1)/32;
      const p=(s,y,u)=>[x+(end-x)*u+s,Math.max(plain(x+(end-x)*u,z+(-335-z)*u)+2,32-46*u)+y,z+(-335-z)*u];
      face(p(-4,0,t),p(4,0,t),p(4,0,step),p(-4,0,step),3,1.32);
      for(const s of [-4,4])face(p(s,-42,t),p(s,-42,step),p(s,.42,step),p(s,.42,t),3,.813);
    }
    const y=-3.5;
    block(end,y-18,-329,width,20,39,4);
    for(const s of [-1,1]){
      block(end+s*.294*width,y,-317,.412*width,9,10);
      block(end+s*.294*width,y+9,-317,.43*width,.73,11,4);
    }
    for(let i=-4;i<=4;i++){
      block(end+i*.099*width,y,-305,.05*width,7,2,4);
      block(end+i*.099*width,y+7,-305,.099*width,.97,3);
    }
    block(end,y-18,-298,width*1.181,18,17);
    for(let i=0;i<23;i++)block(end,y-22,-290+i*.99,18,22-.657*i,1.02);
  }
  for(let j=0;j<48;j++){
    const x=rng()*1940-1250,z=-334-rng()*177;
    if(Math.min(...[-325,-55,206].map(k=>Math.abs(k-x-111*(548+z)/219)))<42)continue;
    for(let ix=0;ix<6;ix++)for(let iz=0;iz<3;iz++){
      if(rng()<.21)continue;
      const u=x+ix*12.1,v=z-iz*15.1,w=5+rng()*4,d=6+rng()*7;
      const h=plain(u,v)+1.6+3.8*rng();
      const light=.639+rng()*.42;
      block(u,h-11,v,w,11,d,3,light);
      block(u,h,v,.96*w,.67,.96*d,3,light*1.17);
      if(rng()<.61)block(u,h+.67,v,w*.91,.45,d*.91,3,light*1.27);
    }
  }
  const geometry=new T.BufferGeometry();
  for(const [key,data,n] of [['position',xyz,3],['uv',st,2],['courses',color,3]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(data,n));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Daylight does not change direction on a leg. One orthographic
  // depth bake shadows every foundation, even in the reflected view.
  const direction=new T.Vector3(-.648,.615,-.536).normalize();
  const eye=new T.OrthographicCamera(-843,843,676,-676,270,3940);
  const centre=new T.Vector3(0,24,-592);
  eye.position.copy(centre).addScaledVector(direction,2100);
  eye.lookAt(centre);eye.updateMatrixWorld();
  const sunView=new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
  const shade=new T.WebGLRenderTarget(2048,2048,{depthTexture:new T.DepthTexture(2048,2048)});
  const uniforms={grain:{value:grain},turn,sunDir,stone:{value:stone||grain},
    direction:{value:direction},sunView:{value:sunView},sunMap:{value:shade.depthTexture}};
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({vertexShader:casing,fragmentShader:surface,
    uniforms,side:T.DoubleSide}));
  mesh.layers.enable(1);mesh.visible=false;
  scene.add(mesh);
  const matte=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
  const caster=new T.Mesh(geometry,matte);
  let baked=false;
  const update=(stop,renderer)=>{
    mesh.visible=stop.key==='giza';
    // For a through trip there is time to bake the static shadows on
    // approach, without uploading the first visible set in the same frame.
    const approach=stop.next==='giza'&&stop.left<9&&stop.left>3;
    if(!baked&&(mesh.visible||approach)){
      const previous=renderer.getRenderTarget();
      try{
        renderer.setRenderTarget(shade);renderer.clear();
        renderer.render(caster,eye);
        baked=true;
      }finally{renderer.setRenderTarget(previous);if(baked)matte.dispose();}
    }
    if(mesh.visible)mesh.position.x=-337*stop.ride;
    return mesh.visible;
  };
  update.compile=renderer=>{if(!baked)renderer.compile(caster,eye);};
  update.dispose=()=>{if(!baked)matte.dispose();shade.dispose();};
  return update;
}
