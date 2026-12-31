// Contoured, eroded stacks in Hạ Long Bay, strata along Monument Valley
// and the smaller tuff cones of Cappadocia. Local space is anchored to
// the rock. Both cameras see the same crevices in the same light.
import {section,profiles} from './rock-profiles.js';
import * as T from './vendor/three.module.js';
const tau=2*Math.PI;
const cliff=`
attribute vec3 layers;
varying vec3 materialID,v,world,up;
varying vec2 photo;
void main(){
  v=position;photo=uv;
  up=normal;
  materialID=layers;
  vec4 p=modelMatrix*vec4(position,1.);
  world=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const stone=`
uniform sampler2D grain,wall,faces;
uniform vec3 sunDir;
uniform bool rockMap,source;
uniform float turn;
varying vec3 materialID,v,world,up;
varying vec2 photo;
float noiseAt(vec2 p){return texture2D(grain,p/256.).r;}
void main(){
  float kind=materialID.x;
  bool reef=kind<.5;
  if(reef&&world.y< -18.)discard;
  vec3 view=normalize(vec3(world.xy,-world.z));
  vec3 sun=normalize(vec3(sunDir.x,.313+sunDir.y,-.64));
  vec3 norm=normalize(up);
  vec2 a=vec2(v.x+.329*v.z,v.y+.178*v.z);
  vec2 b=vec2(v.z-.312*v.x,v.y-.072*v.x);
  // Blend orthogonal sides to avoid wrapping a seam around the back.
  float x=smoothstep(.348,.858,abs(norm.x));
  vec3 textureA=mix(texture2D(wall,a*.038).rgb,texture2D(wall,b*.035).rgb,x);
  vec3 textureB=texture2D(wall,(a.yx*.11+b*.089)).rgb;
  if(!rockMap){textureA=vec3(.476,.5,.5);textureB=vec3(.461,.5,.5);}
  vec2 vein=textureA.gb-.5+.39*(textureB.gb-.5);
  vec3 n=normalize(norm+vec3(vein.x*(1.-x),vein.y,vein.x*x)*1.146);
  float salt=noiseAt(a*1.27);
  float haze=noiseAt(a*.061+vec2(2.*cos(turn),sin(turn)));
  float k=noiseAt((a+.218*b)*.152)*.58+.42*noiseAt(b*.431);
  float age=noiseAt(vec2(a.x*.03,v.y*.741+k));
  float elevation=materialID.y;
  float groove=materialID.z;
  vec3 base;
  if(reef){
    vec3 limestone=mix(vec3(.202,.153,.133),vec3(.73,.619,.486),.239+.414*k+.321*age);
    float leaching=noiseAt(vec2(a.x*.489+k,v.y*.032));
    limestone*=.707+.512*leaching;
    vec3 jungle=mix(vec3(.042,.049,.026),vec3(.326,.376,.127),.671*k+.307*salt);
    float crown=smoothstep(.446,.976,k-.266+.47*norm.y+.316*elevation+.147*salt+.166*leaching);
    base=mix(limestone,jungle,crown*smoothstep(.042,.159,elevation));
    // Lower tidal notch and pale water mark are part of the geometry.
    float height=world.y+18.+.13*salt;
    base*=.446+.554*smoothstep(.89,2.281,height);
    base=mix(base,vec3(.672,.585,.484),.42*(1.-smoothstep(.1,.51,abs(height-2.059))));
  }else{
    float band=.574+.37*noiseAt(vec2(.022*v.x,.39*v.y+.87*k))+.22*age;
    vec3 ground=kind>1.5?vec3(.917,.628,.349):vec3(.793,.351,.162);
    base=ground*band*(.793+.364*k+.204*norm.y);
    if(kind>1.5)base*=1.-.517*smoothstep(.798,.887,elevation);
  }
  if(source&&(reef||kind>1.5)){
    // The surface is registered to the rock, including in the water.
    // Preserve highly directional fissures while replacing the baked
    // colour cast with the lighting of this carriage window.
    vec3 texel=texture2D(faces,photo,-.28).rgb;
    float detail=dot(texel,vec3(.287,.643,.07));
    if(reef){
      vec3 hue=mix(vec3(.867,.803,.941),vec3(.509,.739,.343),
        smoothstep(-.081,.046,texel.g-texel.b));
      vec3 rock=detail*hue;
      rock=mix(rock,rock*vec3(.437,.609,.336),smoothstep(.59,.966,.713*k+.392*elevation+.171*salt));
      base=mix(rock*1.897,base,.164);
      base*=.612+.388*smoothstep(.0,3.6,world.y+18.);
    }else{
      vec3 tuff=texel*vec3(1.,.797,.641);
      base=mix(tuff,base,.14);
    }
  }
  float rim=exp(-4.46*length(view-normalize(sunDir)));
  float facing=max(.0,dot(n,sun));
  float bounce=max(.0,dot(n,vec3(-sun.x,.31,.54)));
  vec3 cool=reef?vec3(.389,.426,.521):vec3(.572,.493,.571);
  vec3 tint=cool+vec3(1.127,.789,.481)*facing+.271*bounce;
  float light=(.628+.656*textureA.r+.452*textureB.r)*(.741+.385*groove)*(.842+.232*haze);
  if(!reef&&kind<1.5)tint*=vec3(.441,.526,.616);
  vec3 c=base*tint*light;
  vec3 veil=reef?vec3(.528,.296,.351):vec3(.994,.629,.361);
  c=mix(c,veil,1.-exp(min(0.,world.z)*(reef?.000712:.00119)));
  c+=vec3(.448,.211,.086)*rim;
  gl_FragColor=vec4(c,1.);
}`;

function diameter(t){
  return .922*Math.pow(1.-t*t,.438)+.022;
}
function formation(kind,parts,depth,rng,shrubs,random){
  const xyz=[],channels=[],idx=[],coords=[];
  for(const [offset,radius,h,offsetZ=0] of parts){
    const base=kind===0?-18:-depth*(kind===1?.346:.313);
    const sides=kind===0?136:kind===1?76:64,rows=kind===0?68:48;
    const shape=kind===2?(offset>0?2:3):(offset===0||offset>23?0:1);
    const plate=kind===1?-1:shape;
    const profile=profiles[plate];
    const lo=profile?Math.min(...profile.lines.map(q=>q[1])):0;
    const hi=profile?Math.max(...profile.lines.map(q=>q[2])):2;
    const seed=rng()*tau,twist=rng()-.5,lean=(rng()-.5)*.341;
    const stretch=.612+.364*rng(),at=xyz.length/3;
    // Each fractured stratum is a ring of the same piece of rock.
    // The skirt on dry land runs below even the steepest camera ray.
    for(let i=-1;i<=rows;i++){
      const t=Math.max(i,0)/rows;
      const [,left,right]=profile?section(profile,t):[0,0,2];
      const shift=radius*((left+right-2*lo)/(hi-lo)-1);
      const body=profile?(right-left)/(hi-lo):diameter(t);
      for(let j=0;j<sides;j++){
        const a=tau*j/sides,c=Math.cos(a),s=Math.sin(a);
        const b=a+twist*(t-.5);
        const channel=Math.sin(9*b+seed+1.4*Math.sin(3*b+t*3));
        const wrinkle=.47*Math.sin(17*b+2*t)+.32*Math.sin(33*b+.42*channel+seed)+.21*Math.cos(23*b+7*t);
        const broad=.11*Math.sin(2*b+seed)+.079*Math.cos(5*b-seed)+.047*Math.cos(6*b+t);
        const cracks=.044*wrinkle+.062*channel-.055*Math.max(0.,-wrinkle)**3;
        const grain=(kind===0?.057:.026)*(rng()-.5)+.009*Math.sin(t*51+2*b);
        const edge=kind===0?1+broad*.802+cracks+grain:1+broad*.468+cracks*.63+grain;
        const r=radius*body*edge;
        const bump=kind===0?.026*Math.sin(3*b+seed)+.009*Math.sin(11*b+t):
          kind===1?.031*Math.sin(2*b+seed)+.02*Math.sin(7*b+t):.022*Math.sin(4*b+seed);
        coords.push(.5*((plate&1)+.5+.491*c),.5*((plate<2?1:0)+.007+.984*t));
        const level=i<0?(kind===0?-2:-depth):h*t+h*Math.min(1,t*4)*(bump+.006*(rng()-.5));
        const px=offset+c*r+shift+lean*radius*t;
        const pz=offsetZ+s*r*stretch,py=base+level;
        xyz.push(px,py,pz);
        if(kind===0&&t>.328&&random()<(t>.776?.0223:.0038)){
          const height=(1.79+4.46*random())*Math.min(1,radius*.042);
          shrubs.push({x:px-.711*c,y:py-.5*height,z:pz-.721*s,
            h:height,width:1.07+.82*random(),light:.13+.36*random(),seed:4,shrub:true});
        }
        channels.push(kind,t,.5+.341*wrinkle+.18*channel);
        if(i<0)continue;
        const n=at+(i+1)*sides+j,m=j+1===sides?n+1-sides:n+1;
        idx.push(n-sides,n,m,n-sides,m,m-sides);
      }
    }
    const k=xyz.length/3;
    const [,a,b]=profile?section(profile,1):[0,0,2];
    coords.push(.5*((plate&1)+.5),.5*((plate<2?1:0)+.99));
    xyz.push(offset+lean*radius+radius*((a+b-2*lo)/(hi-lo)-1),base+h*1.006,offsetZ);
    channels.push(kind,1,.82);
    for(let j=0;j<sides;j++)idx.push(k,k-sides+(j+1)%sides,k-sides+j);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  g.setAttribute('layers',new T.Float32BufferAttribute(channels,3));
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}

// Every tower is off the course of the junk boats. The red ledges leave
// the three real buttes intact. The near tuff chimneys stay below the
// balloon course and outside the minimum flight radius.
export function outcrops(scene,grain,basalt,sunDir,turn,sequence,faces,grove){
  const rng=sequence(734083),random=sequence(5644);
  const m=new T.ShaderMaterial({vertexShader:cliff,fragmentShader:stone,side:T.DoubleSide,uniforms:{
    grain:{value:grain},faces:{value:faces||grain},source:{value:!!faces},wall:{value:basalt||grain},sunDir,turn,rockMap:{value:!!basalt}
  }});
  const clusters=[];
  function group(zone,pan,d,parts){
    const kind=zone===10?0:zone===9?1:2;
    const shrubs=[];
    const mesh=new T.Mesh(formation(kind,parts,d,rng,shrubs,random),m);
    if(shrubs.length)grove?.(mesh,shrubs);
    if(kind===0)mesh.layers.enable(1);
    mesh.visible=false;scene.add(mesh);
    clusters.push({zone,pan,d,mesh});
  }
  group(10,1706,243,[[-19,39,60],[15,25,47,15],[36,18,22,26]]);
  group(10,254,208,[[0,36,64],[-27,21,28,12],[24,22,48,-8]]);
  group(10,562,326,[[-52,41,43],[3,64,78],[58,33,49,21]]);
  group(10,741,318,[[1,36,73],[-22,22,29,11]]);
  group(10,1056,234,[[0,38,68],[32,27,36,10],[67,22,54]]);
  group(10,1253,354,[[-38,49,61],[15,42,78],[76,35,41]]);
  group(10,1510,174,[[0,22,41],[-31,17,23]]);
  for(const [i,x]of [178,512,873,1153,1427,1662].entries()){
    const d=77+31*rng(),h=d*(i%3===2?.167:.148);
    group(9,x,d,[[-18,22,h*.684],[.2,36,h],[23,17,h*.69]]);
  }
  for(const x of [232,433,726,1097,1448,1728]){
    const d=87+rng()*22,h=d*(.257+.056*rng());
    const clusters=x===433||x===1448?[[-4,12,h],[12,7,h*.69],[-19,7,h*.61]]:
      x===726?[[5,11,h]]:[[-14,10,h*.81],[1,11,h],[16,7,h*.68],[26,9,h*.437]];
    group(8,x,d,clusters);
  }
  return stop=>{
    for(const {zone,pan,d,mesh} of clusters){
      const u=pan-12.5*stop.local;
      const x=u-1800*Math.floor(.5+u/1800);
      mesh.visible=zone===stop.place&&x<d*1.01+155&&x>-d*2.08-155;
      if(mesh.visible)mesh.position.set(x,0,-d);
    }
  };
}
