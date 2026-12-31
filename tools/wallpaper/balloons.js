// Hot-air balloons seen from the Göreme valley. Held up by fluted gores
// and load tapes, the envelope and the suspended basket travel together.
// One instanced draw per detail level, including the far group.
import * as T from './vendor/three.module.js';
const tau=2*Math.PI;
const rise=`
attribute vec4 positionOnRoute;
attribute vec3 flight;
uniform float seconds;
varying vec3 norm,vPos;
varying vec4 design;
varying float flame,depth;
void main(){
  float radius=positionOnRoute.w;
  float theta=seconds*.0436332313;
  float phase=flight.x;
  float turn=phase+.23*sin(theta*2.+phase);
  float extent=1800.;
  float ahead=.397*positionOnRoute.z;
  float stepX=positionOnRoute.x-12.5*seconds+5.5*sin(theta*2.+phase);
  float x=mod(stepX+ahead+extent*.5,extent)-extent*.5-ahead;
  float y=positionOnRoute.y+1.82*sin(5.*theta+phase)+1.34*sin(2.*theta+phase*2.13);
  float tilt=.032*sin(theta*4.+phase);
  mat2 spin=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
  mat2 sway=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt));
  vec3 p=position;
  norm=normal;
  p.xz=spin*p.xz;
  norm.xz=spin*norm.xz;
  p.xy=sway*p.xy;norm.xy=sway*norm.xy;
  depth=positionOnRoute.z;
  vPos=vec3(x,y,-depth)+radius*p;
  design=vec4(uv,flight.yz);
  flame=pow(.5+.5*cos(13.*theta+phase),23.)*(.88+.12*sin(theta*167.+phase));
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`;
const fabric=`
varying vec3 norm,vPos;
varying vec4 design;
varying float flame,depth;
uniform vec3 sunDir;
void main(){
  float gore=design.x,h=design.y,kind=design.z;
  float column=floor(gore);
  float block=floor(h*14.);
  float tape=min(fract(gore),1.-fract(gore));
  vec3 wine=vec3(.671,.085,.036),maize=vec3(1.,.594,.061);
  vec3 linen=vec3(.975,.836,.539),dark=vec3(.124,.093,.075);
  float band=mod(column+block,2.);
  vec3 ink=mix(wine,maize,step(.5,mod(column,3.)));
  if(kind<.5){
    ink=mix(wine,linen,step(.5,mod(column,2.)));
    if(block==3.||block==4.||block==11.)ink=mix(dark,maize,band);
  }else if(kind<1.5){
    ink=mix(vec3(.097,.244,.222),linen,step(1.,mod(column,3.)));
    if(abs(h-.59)<.117)ink=mix(wine,maize,band);
  }else if(kind<2.5){
    ink=mix(maize,wine,.499+.492*cos(23.*h+3.*sin(column*.673)));
    if(h<.27)ink=dark;
  }else if(kind<3.5){
    ink=mix(linen,vec3(.786,.26,.074),step(.5,mod(block,4.)));
    if(block==7.||block==8.)ink=mix(wine,dark,band);
  }else if(kind<4.5){
    ink=mix(vec3(.362,.087,.041),wine,band);
    if(mod(column,4.)>1.)ink=maize;
  }
  if(h<.112||h>.979)ink=dark;
  vec3 N=normalize(norm);
  float light=dot(N,normalize(vec3(-.781,.632,-.281)));
  float torch=flame*(1.-smoothstep(.07,.438,h));
  float fold=.5+.5*cos(gore*6.283185);
  float stripe=(1.-smoothstep(.003,.039,tape))*(1.-smoothstep(.09,.74,fwidth(gore)));
  vec3 c=ink*vec3(1.,.915,.879)*(.584+.577*max(0.,light)+.167*light);
  c*=.93+.13*design.w-.103*fold-.189*stripe;
  c+=vec3(.951,.337,.066)*torch;
  float sun=exp(-length(normalize(vPos)-normalize(vec3(sunDir.xy,-1.)))*5.);
  c+=vec3(.613,.236,.063)*sun;
  if(h<0.)c=h< -1.5?vec3(.134,.062,.029):vec3(.094,.057,.042)+torch*vec3(1.,.422,.047);
  c=mix(c,vec3(.994,.637,.448),1.-exp(-.000959*depth));
  gl_FragColor=vec4(c,1.);
}`;
function envelope(near){
  const g=new T.InstancedBufferGeometry(),xyz=[],uv=[],indices=[];
  const sections=near?20:16,sides=sections*(near?5:2),rows=near?32:13;
  const profile=[[1.14,2.18],[1.51,3.186],[2.67,5.511],[5.446,8.932],
    [8.872,13.803],[10.461,18.79],[10.,22.282],[7.828,25.447],[4.48,27.436],[.01,28.2]];
  const curve=new T.CatmullRomCurve3(profile.map(([r,y])=>new T.Vector3(r,y,0)));
  for(let j=0;j<=rows;j++){
    const k=j/rows,section=curve.getPoint(k);
    for(let i=0;i<=sides;i++){
      const theta=i*tau/sides;
      const r=section.x*(.99-.011*Math.cos(theta*sections));
      xyz.push(Math.cos(theta)*r,section.y,Math.sin(theta)*r);
      uv.push(i*sections/sides,k);
      if(!i||!j)continue;
      const z=xyz.length/3-1;
      indices.push(z-sides-2,z-1,z,z-sides-2,z,z-sides-1);
    }
  }
  // Suspended cab, burner and four lines. Negative coordinates in
  // the material's pattern separate these parts from the envelope.
  function tube(a,b,y0,y1,r,sides,h){
    for(let i=0;i<=sides;i++){
      const t=i*tau/sides;
      for(const y of [y0,y1]){
        xyz.push(a+r*Math.cos(t),y,b+r*Math.sin(t));uv.push(0,h);
      }
      const n=xyz.length/3-1;
      if(i)indices.push(n-3,n-2,n,n-3,n,n-1);
    }
  }
  tube(0,0,-1.99,-.368,1.136,8,-2);
  tube(0,0,-.394,-.23,1.25,8,-2);
  tube(0,0,1.414,2.69,.401,8,-1);
  for(const x of [-.72,.72])for(const z of [-.72,.72])tube(x,z,-.39,3.47,.051,4,-2);
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

export function balloons(scene,sunDir,sequence){
  const random=sequence(727),seconds={value:0};
  const mat=new T.ShaderMaterial({vertexShader:rise,fragmentShader:fabric,uniforms:{seconds,sunDir},side:T.DoubleSide});
  const groups=[],fleet=[];
  for(const near of [true,false]){
    const data=[],style=[];
    function add(x,y,d,size,kind){
      // Maximum combined radius including both wind excursions and
      // all bank angles. Reject collisions even behind the viewer.
      if(fleet.some(([px,pd])=>Math.hypot(Math.min(Math.abs(x-px),1800-Math.abs(x-px)),d-pd)<39))return false;
      fleet.push([x,d]);data.push(x,y,d,size);style.push(random()*tau,kind,random());
      return true;
    }
    if(near){
      add(43,1,134,1.07,0);add(138,22,199,.932,1);
      add(-71,33,233,.987,4);add(264,-6,205,1.076,3);
      for(let i=0;i<10;i++){
        const d=139+random()*103;
        add(381+i*134+random()*65,(random()*.188-.034)*d,d,.85+.289*random(),i%6);
      }
    }else{
      for(let i=0,attempt=0;i<36&&attempt<300;attempt++){
        const d=252+random()*229;
        const x=random()*1800;
        if(add(x,d*(-.026+random()**1.7*.28),d,.74+.431*random(),i%6))i++;
      }
    }
    const g=envelope(near);
    g.setAttribute('positionOnRoute',new T.InstancedBufferAttribute(Float32Array.from(data),4));
    g.setAttribute('flight',new T.InstancedBufferAttribute(Float32Array.from(style),3));
    g.instanceCount=data.length/4;
    const group=new T.Mesh(g,mat);
    group.visible=false;group.frustumCulled=false;
    groups.push(group);scene.add(group);
  }
  return stop=>{
    for(const g of groups)g.visible=stop.key==='goreme';
    seconds.value=stop.local;
  };
}
