// Pieces just outside the bay. Everything affecting perspective is actual
// geometry, including the cord, rolled lamp rim, glaze and curling leaves.
import * as T from './vendor/three.module.js';
import {sheet,rng,lightMap,tones} from './set-art.js';
import {pane as glassBox} from './room-layout.js';
import {texture} from './studio-sets.js';
const metal=(color,roughness=.34,metalness=.1)=>new T.MeshStandardMaterial({color,roughness,metalness});
function add(p,obj,x=0,y=0,z=0){p.add(obj);obj.position.set(x,y,z);return obj;}
function solid(p,g,m,...xyz){
  const a=add(p,new T.Mesh(g,m),...xyz);
  a.castShadow=true;a.receiveShadow=true;
  return a;
}
const lathe=(p,points,m,...xyz)=>solid(p,new T.LatheGeometry(points.map(q=>new T.Vector2(...q)),64),m,...xyz);
const cord=(p,points,size,m)=>solid(p,new T.TubeGeometry(new T.CatmullRomCurve3(points),32,size,6),m);
const TAU=2*Math.PI;

function lampshade(root,scene,name){
  const dark=metal('#221a19',.23,.45),gold=metal('#ce935c',.25,.78);
  const warm=['reading','punchline','dossier'].includes(name);
  const color=warm?'#ffb15d':tones[name][3];
  const lamp=add(root,new T.Group(),-5.126,2.176,-.41);
  const cover=metal(warm?'#993d1b':'#6b5031',.22,.53);
  const line=new T.MeshBasicMaterial({color:warm?'#fff1bb':color,side:T.DoubleSide});
  solid(lamp,new T.CylinderGeometry(.016,.016,2.8,12),dark,0,1.87,0);
  lathe(lamp,[[.093,.31],[.126,.412],[.11,.53],[.05,.595],[.05,.65],[.03,.65]],gold);
  const dome=[[.65,-.04],[.61,.071],[.565,.14],[.486,.222],[.309,.29],[.143,.336],[.12,.378],[.118,.419],[.052,.43]];
  lathe(lamp,dome,cover);
  lathe(lamp,[[.649,-.041],[.55,.069],[.1,.25]],line);
  lathe(lamp,[[.608,-.063],[.658,-.062],[.66,-.027],[.642,-.009]],gold);
  for(const point of [[.053,.61],[.125,.45],[.124,.412],[.647,-.052]])
    solid(lamp,new T.TorusGeometry(point[0],.008,8,64),point[1]<0?line:dark,0,point[1],0).rotation.x=Math.PI/2;
  solid(lamp,new T.SphereGeometry(.175,56,36),line,0,-.082,0);
  const light=add(lamp,new T.PointLight(color,6.8,5.5,1.72),0,-.292,0);
  const glow=add(lamp,new T.Sprite(new T.SpriteMaterial({map:texture(lightMap(color)),
    transparent:true,opacity:.75,blending:T.AdditiveBlending,depthWrite:false})),0,-.154,.45);
  glow.scale.set(3.31,2.37,1);
  return t=>{light.intensity=6.3+.09*Math.sin(t*.87);};
}

function vine(root){
  const pot=add(root,new T.Group(),-2.786,2.629,-.773);
  const ceramic=metal('#b69272',.34),earth=metal('#16160e',.92);
  lathe(pot,[[.01,0],[.219,0],[.231,.04],[.26,.042],[.365,.488],[.378,.537],[.395,.55],[.398,.612],[.324,.621],[.334,.495]],ceramic);
  solid(pot,new T.CylinderGeometry(.337,.19,.05,48),earth,0,.55,0);
  const c=sheet(256,394),rand=rng(9267);
  const g=c.createLinearGradient(0,0,256,18);
  ['#486d45','#abc176','#88aa56','#406937','#92b750','#6a8029'].forEach((col,i)=>g.addColorStop(i/5,col));
  c.fillStyle=g;c.fillRect(0,0,256,394);
  for(let i=0;i<385;i++){
    c.strokeStyle=i%22?'#161a0d18':'#eaf28e55';c.lineWidth=i%22?.8:2.4;
    for(const s of [-1,1]){
      c.beginPath();c.moveTo(128,i);c.quadraticCurveTo(128+s*85,i-7,128+s*138,i-157);c.stroke();
    }
  }
  c.fillStyle='#daea9278';c.fillRect(126,0,3,394);
  const m=new T.MeshStandardMaterial({map:texture(c.canvas),roughness:.41,side:T.DoubleSide,color:'#80a351'});
  const shape=new T.PlaneGeometry(1,1,10,19),p=shape.attributes.position;
  for(let i=0;i<p.count;i++){
    const v=shape.attributes.uv.getY(i),u=p.getX(i)*2;
    const w=Math.sin(Math.PI*(v**.69))**.74;
    p.setXYZ(i,u*.341*w,v-1-.12*Math.abs(u)*w,.082*Math.abs(u)*w+.32*v*(1-v)-.146*(1-v)**2);
  }
  shape.computeVertexNormals();
  const leaves=[],stem=metal('#495623',.76);
  for(let i=0;i<8;i++){
    const side=i%2?1:-1,reach=i===0?.84:i<3?.68+rand()*.256:.36+rand()*.374;
    const drop=i===0?1.866:i===1?.45:i===2?.76:.04+rand()*.214;
    const curve=new T.CatmullRomCurve3([
      new T.Vector3(.04,.57,.04),new T.Vector3(.45*reach*side,.88+rand()*.21,.28),
      new T.Vector3(side*reach,.628,.825),new T.Vector3(side*(reach+.092),.374,1.29),
      new T.Vector3(side*(reach+.24),.018-drop*.32,1.425),new T.Vector3(side*(reach+.147),-.03-drop,1.398),
    ]);
    cord(pot,curve.points,.008,stem);
    for(let j=0;j<9;j++){
      const a=curve.getPoint(.202+j*.098),angle=(j%2?1:-1)*(.46+rand()*.86);
      const dummy=new T.Object3D();
      dummy.position.copy(a);dummy.rotation.set(rand()*.526-.15,rand()*1.86-.875,angle);
      dummy.scale.setScalar((.19+rand()*.208)*(1-j*.022));dummy.updateMatrix();
      leaves.push([dummy.matrix,new T.Color().setScalar(.56+rand()*.596)]);
    }
  }
  const plant=add(pot,new T.InstancedMesh(shape,m,leaves.length));
  plant.castShadow=plant.receiveShadow=true;
  leaves.forEach(([a,b],i)=>{plant.setMatrixAt(i,a);plant.setColorAt(i,b);});
}

function glass(root,name){
  const wet=name==='kowloon',snow=name==='north',rand=rng(42);
  const pane=sheet(680,984);
  // Surface beads catch small highlights from the lamp.
  if(wet)for(let i=0;i<950;i++){
    const x=rand()*680,y=rand()*984,r=.46+rand()**3*2.9;
    pane.beginPath();pane.ellipse(x,y,r,r*(1.22+rand()),.03,0,TAU);
    pane.fillStyle='#34231a52';pane.fill();pane.fillStyle='#ffeed476';
    pane.beginPath();pane.arc(x-r*.22,y+r*.6,r*.54,0,TAU);pane.fill();
  }
  const upper=pane.createLinearGradient(0,0,518,724);
  upper.addColorStop(0,'#fedfb247');upper.addColorStop(.53,'#76533900');upper.addColorStop(1,'#1f0f0945');
  pane.fillStyle=upper;pane.fillRect(0,0,680,984);
  const refl=add(root,new T.Mesh(new T.PlaneGeometry(glassBox.w-.09,glassBox.h-.07),new T.MeshBasicMaterial({
    map:texture(pane.canvas),transparent:true,depthWrite:false})), glassBox.x,glassBox.y,glassBox.z);
  if(!wet&&!snow)return ()=>{};
  const total=snow?128:257,coords=[];
  for(let i=0;i<total;i++)coords.push(glassBox.x-2.64+rand()*4.7,glassBox.y-2.68+rand()*5.4,glassBox.z-.29-rand()*.89);
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  const mat=new T.ShaderMaterial({
    uniforms:{clock:{value:0},flake:{value:+snow}},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,flake; varying float a;
      void main(){
        vec3 p=position;
        float r=fract(position.z*143.6);
        p.y=mod(p.y-clock*mix(4.2,.47,flake)*(.77+r*.7)+1.77,5.45)-1.77;
        p.x+=flake*.19*sin(clock*.77+position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=(2.+r*3.);a=.14+r*.3;
      }`,
    fragmentShader:`
      uniform float flake; varying float a;
      void main(){
        vec2 q=gl_PointCoord-.5;q.x*=mix(5.,1.,flake);
        gl_FragColor=vec4(1.,.88,.69,a*(1.-smoothstep(.06,.49,length(q))));
      }`,
  });
  add(root,new T.Points(geo,mat));
  return t=>{mat.uniforms.clock.value=t;refl.material.opacity=.966;};
}

export function details(root,scene,name){
  const pendant=lampshade(root,scene,name);
  vine(root);
  const pane=glass(root,name);
  return t=>{pendant(t);pane(t);};
}
