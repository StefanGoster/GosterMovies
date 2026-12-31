import {unpack} from './tree-data.js';
import * as T from './vendor/three.module.js';

// Ground-relative dimensions in metres. Trees below the eye line are rooted
// under the ballast, even on the wider display where the sill is lowest.
const tau=Math.PI*2;
const forestVertex=`
attribute vec2 detail;
uniform float phase;
varying vec3 world;
varying vec2 tint;
void main(){
  vec3 p=(modelMatrix*vec4(position,1.)).xyz;
  float wood=step(0.,detail.y);
  float gain=pow(max(.0,position.y),1.89);
  float gust=sin(phase*23.+p.z*1.73+p.y*.394);
  float breeze=sin(phase*11.+p.z*.241);
  float rustle=sin(phase*65.+position.z*111.+position.x*147.+p.y*4.2);
  p.x+=gain*(breeze*.132+gust*.053)+wood*.011*rustle;
  p.z+=gain*(.066*gust+.046*breeze)+.007*wood*rustle;
  world=p;tint=detail;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const forestFragment=`
uniform vec3 low,high,air,sun;
uniform float frost;
varying vec3 world;
varying vec2 tint;
void main(){
  vec3 normal=cross(dFdx(world),dFdy(world));
  normal/=max(length(normal),1e-8);
  float diffuse=dot(normal,sun);
  float thin=step(0.,tint.y);
  float transmitted=.34*max(.0,-diffuse)+.414*max(.0,diffuse);
  float growth=clamp(tint.x*(.73+transmitted)+.12*tint.y,0.,1.);
  vec3 leaf=mix(low,high,clamp((growth-.19)*1.27,0.,1.));
  vec3 bark=vec3(.195,.121,.081)*tint.x*(.756+.61*diffuse+.22*normal.y);
  vec3 color=mix(bark,leaf,thin);
  color=mix(color,vec3(.795,.693,.695),frost*thin*smoothstep(.466,.909,growth+.311*normal.y));
  float edge=max(.0,dot(normalize(world),sun));
  color+=vec3(1.,.56,.269)*pow(edge,13.)*(.038+.198*thin*growth+.37*pow(edge,69.));
  color=mix(color,air,clamp((-world.z-9.)*.00287,.0,.19));
  gl_FragColor=vec4(color,1.);
}`;

function geometry({v,colors,indices}){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(v,3));
  g.setAttribute('detail',new T.BufferAttribute(colors,2));
  g.setIndex(new T.BufferAttribute(indices,1));
  g.computeBoundingSphere();
  g.boundingSphere.radius+=.03;
  return g;
}
export function verge(scene,bytes,sequence){
  if(!bytes)return null;
  let forms;
  try{forms=unpack(bytes).map(geometry);}catch{return null;}
  const u={low:{value:new T.Vector3()},high:{value:new T.Vector3()},air:{value:new T.Vector3()},
    sun:{value:new T.Vector3()},frost:{value:0},phase:{value:0}};
  const mat=new T.ShaderMaterial({vertexShader:forestVertex,fragmentShader:forestFragment,side:T.DoubleSide,uniforms:u});
  const rng=sequence(5733),positions=[];
  // Clusters, rests and glimpses. Maintain a clear opening between stands.
  for(let i=0;i<24;i++){
    const baseline=41+i*75+rng()*17;
    const grove=i%4===1?1:i%4===2?3:2;
    for(let j=0;j<grove;j++){
      const x=baseline+j*(10+rng()*4),d=j===0?32+rng()*12:16+rng()*11;
      const ht=d*(.379+.14*rng()+(i%5===1&&j===0?.12:0));
      const pose=rng()*tau;
      const type=(i+j)%3;
      const holder=new T.Mesh(forms[type],mat);
      holder.rotation.y=pose;
      holder.visible=false;
      scene.add(holder);
      positions.push({x,d,ht,holder,type});
    }
  }
  const tints=[
    [[.046,.039,.021],[.289,.281,.105],[.716,.47,.337]],
    [[.098,.027,.017],[.937,.301,.048],[.877,.503,.326]],
    [[.033,.03,.041],[.244,.225,.228],[.695,.524,.558]],
    [[.127,.078,.018],[.657,.422,.095],[1.,.761,.411]],
    [[.027,.048,.023],[.333,.451,.132],[.644,.67,.438]],
    [[.036,.052,.031],[.407,.431,.167],[.897,.713,.538]]
  ];
  let previous='';
  const move=(distance,zone,sun,climate=zone)=>{
    if(previous!==zone){
      previous=zone;
      const [low,high,air]=tints[climate]||tints[0];
      u.low.value.fromArray(low);u.high.value.fromArray(high);u.air.value.fromArray(air);
      u.frost.value=climate===2?.93:0;
      u.sun.value.set(sun.x,.5+sun.y,-1).normalize();
      for(const {holder,type,ht,d} of positions){
        const id=climate===2?type%2:climate===4||climate===1||climate===5?2:type;
        holder.geometry=forms[id];
        holder.position.set(0,-d*.432-1,-d);
        const wide=id===2?.83:1;
        holder.scale.set(ht*wide,ht,ht*wide);
      }
    }
    u.phase.value=distance/1800*tau;
    for(const {x,d,holder} of positions){
      const delta=x-distance;
      const lateral=delta-1800*Math.floor(delta/1800+.5);
      holder.visible=climate!==3&&lateral<d*1.62&&lateral>-d*2.45;
      if(holder.visible)holder.position.x=lateral;
    }
  };
  move.dispose=()=>{for(const g of forms)g.dispose();mat.dispose();};
  return move;
}
