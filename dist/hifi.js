// The lower bay is a real piece of furniture. A brushed aluminium
// receiver sits on four feet between linen speakers on a second shelf.
import * as T from './vendor/three.module.js';
import {rng,sheet} from './set-art.js';
import {texture} from './studio-sets.js';

const alloy=(color,roughness=.29,metalness=.6,options={})=>new T.MeshStandardMaterial({color,roughness,metalness,...options});
const ink=(color,map=null)=>new T.MeshBasicMaterial({color,map});
function part(parent,g,m,x=0,y=0,z=0){
  const o=g?new T.Mesh(g,m):new T.Group();
  parent.add(o);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;return o;
}
const slab=(p,w,h,d,m,...at)=>part(p,new T.BoxGeometry(w,h,d),m,...at);
function dial(p,r,d,m,...at){
  const obj=part(p,new T.CylinderGeometry(r,r,d,48),m,...at);obj.rotation.x=Math.PI/2;return obj;
}
const rim=(p,r,t,m,...at)=>part(p,new T.TorusGeometry(r,t,8,50),m,...at);
const face=(p,x,y,w,h,z,m)=>part(p,new T.PlaneGeometry(w,h),m,x,y,z);
function brushed(){
  const c=sheet(1360,480),r=rng(70),g=c.createLinearGradient(0,0,1223,321);
  ['#948071','#e1dbca','#857567','#b6aa98','#827665'].forEach((color,i)=>g.addColorStop(i/4,color));
  c.fillStyle=g;c.fillRect(0,0,1360,480);
  for(let i=0;i<4400;i++){
    c.fillStyle=r()<.5?'#f8dfc319':'#1514101d';c.fillRect(r()*1725-500,r()*480,r()*690,.6);
  }
  c.fillStyle='#30251e';c.textAlign='left';c.font='bold 29px Arial';c.fillText('GOSTER',42,70);
  c.font='15px Arial';c.fillText('REFERENCE STEREO',42,96);
  c.fillText('SOLID STATE    /    78',42,125);
  c.textAlign='center';c.font='bold 14px Arial';
  for(const [i,name] of ['POWER','BASS','TREBLE','BALANCE','TAPE','AUX','MONITOR'].entries())c.fillText(name,110+i*132,421,109);
  c.fillText('OUTPUT',1154,429,134);
  c.translate(1154,244);
  for(let i=0;i<=32;i++){
    c.save();c.rotate((i-16)*.145);
    c.fillRect(-1,-153,2,i%4?6:15);c.restore();
  }
  return texture(c.canvas);
}
function meters(accent){
  const c=sheet(1096,330);
  c.fillStyle='#141215';c.fillRect(0,0,1096,330);
  for(let i=0;i<2;i++){
    c.save();c.translate(24+540*i,21);c.beginPath();c.roundRect(0,0,509,286,16);c.clip();
    const grad=c.createLinearGradient(0,0,0,284);
    ['#5a3727',accent,'#ffde99','#e39746','#6e3816'].forEach((s,k)=>grad.addColorStop(k*.25,s));
    c.fillStyle=grad;c.fillRect(0,0,509,286);c.translate(255,369);
    c.fillStyle='#201b1b';c.textAlign='center';c.font='bold 38px Georgia';c.fillText('VU',0,-148);
    c.font='bold 17px Arial';c.fillText(i?'RIGHT':'LEFT',0,-115);
    for(let j=0;j<=32;j++){
      c.save();c.rotate(-.834+j*.052);
      c.fillStyle=j<24?'#291b13':'#b42513';
      c.fillRect(-1.2,-285,2.4,j%4?17:29);
      c.fillRect(-7.62,-250,15.48,j<24?3:11);
      if(j%4===0)c.fillText(['–20','–10','–7','–5','–3','–1','0','+1','+3'][j/4],0,-293);
      c.restore();
    }
    c.rotate(i?-.33:-.482);c.fillStyle='#523a2584';c.fillRect(-8,-273,4,272);
    c.fillStyle='#151019';c.fillRect(-2,-276,4,276);c.restore();
  }
  return texture(c.canvas);
}
function fabric(){
  const c=sheet(512,512);c.fillStyle='#121219';c.fillRect(0,0,512,512);
  const r=rng(102);
  for(let i=0;i<128;i++)for(let j=0;j<128;j++){
    c.fillStyle=r()<.5?'#73635b':'#544942';c.fillRect(i*4+1,4*j+(i%2)*1.6,2.9,2.1);
  }
  const g=c.createRadialGradient(256,271,8,256,271,227);g.addColorStop(0,'#0007');g.addColorStop(.84,'#0008');
  g.addColorStop(.92,'#0003');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,512,512);
  return texture(c.canvas);
}

export function system(parent,wood,brass,accent){
  const black=alloy('#19181c',.42,.13),ebony=alloy('#242328'),alloyFace=alloy('#e8dcca',.357,.55);
  const red=ink('#ff6433'),paper=ink('#edd6ae'),woven=alloy('#b2a094',.91,.012,{map:fabric()});
  const receiver=part(parent,null,null,.575,-2.527,-.196);
  slab(receiver,4.092,1.364,1.774,black,0,0,-.936);
  for(const side of [-1,1]){
    slab(receiver,.086,1.412,1.857,wood,side*2.049,0,-.878);
    for(const z of [-.196,-1.63])part(receiver,new T.CylinderGeometry(.169,.177,.094,32),ebony,side*1.68,-.753,z);
  }
  slab(receiver,4.019,1.367,.117,alloyFace,0,0,-.006);
  face(receiver,0,0,4.013,1.365,.054,alloy('#fffcf0',.47,.27,{map:brushed()}));
  slab(receiver,2.158,.57,.038,black,-.316,.277,.075);
  face(receiver,-.316,.277,2.127,.546,.097,ink('#ffdeb0',meters(accent)));
  dial(receiver,.036,.01,red,-1.69,.141,.064);
  for(let i=0;i<8;i++){
    const large=i===7,x=large?1.403:-1.685+i*.391,y=large?-.018:-.284,r=large?.407:.127;
    dial(receiver,r+.024,.027,black,x,y,.069);
    dial(receiver,r,.157,alloyFace,x,y,.148);
    rim(receiver,r-.015,.014,ebony,x,y,.222);
    dial(receiver,r*.885,.015,alloyFace,x,y,.232);
    slab(receiver,.014,r*.39,.009,black,x,y+r*.58,.243);
  }
  for(const [x,w] of [[-2.471,1.698],[3.881,1.726],[5.614,1.584]]){
    const speaker=part(parent,null,null,x,-2.566,-.47);
    slab(speaker,w,1.522,1.551,wood,0,0,-.752);
    slab(speaker,w-.069,1.441,.057,black,0,0,.025);
    face(speaker,0,0,w-.117,1.411,.056,woven);
    rim(speaker,.278,.013,brass,0,.298,.077);
    dial(speaker,.266,.026,black,0,.298,.073);
    rim(speaker,.184,.032,ebony,0,.298,.093);
    const cone=part(speaker,new T.SphereGeometry(.13,32,16),ebony,0,.298,.095);cone.scale.z=.3;
    slab(speaker,.24,.047,.01,paper,0,-.592,.064);
  }
}

// A twin-lens camera. The two separate lenses, focusing rings and waist
// level finder share a single base. Its centre of mass stays on the ledge.
export function cameraProp(parent){
  const black=alloy('#17161a',.39,.086),ring=alloy('#aca49b',.232,.859),bright=alloy('#e0d9c7',.29,.67);
  const dark=alloy('#080912',.2,.38),glass=alloy('#244363',.084,.8,{envMapIntensity:2.7});
  const camera=part(parent,null,null,3.447,-1.495,-.68);camera.rotation.y=-.203;
  slab(camera,.837,1.357,.804,black,0,.706,-.07);
  slab(camera,.858,.059,.834,ring,0,.0295,-.07);
  slab(camera,.856,.041,.829,bright,0,1.38,-.07);
  slab(camera,.74,.154,.655,black,0,1.474,-.054);
  slab(camera,.764,.036,.68,ring,0,1.557,-.054);
  slab(camera,.696,1.226,.148,ebony(),0,.678,.36);
  const top=sheet(512,104);
  top.fillStyle='#19171a';top.fillRect(0,0,512,104);top.textAlign='center';
  top.font='bold italic 83px Georgia';top.fillStyle='#eee4db';top.fillText('Goster',256,85);
  face(camera,0,1.316,.662,.139,.439,ink('#fff',texture(top.canvas)));
  for(const y of [.369,.939]){
    dial(camera,.271,.162,ring,0,y,.498);
    dial(camera,.244,.123,black,0,y,.55);
    for(const z of [.552,.587,.61])rim(camera,.236,.012,z===.61?bright:ring,0,y,z);
    dial(camera,.2,.048,dark,0,y,.621);rim(camera,.171,.013,black,0,y,.649);
    const bubble=part(camera,new T.SphereGeometry(.151,36,18),glass,0,y,.634);bubble.scale.z=.294;
    rim(camera,.126,.004,ring,0,y,.661);
  }
  for(const [x,y] of [[.293,.129],[-.288,.129],[.296,1.18],[-.296,1.18]])dial(camera,.03,.025,bright,x,y,.441);
  const focus=dial(camera,.133,.118,ring,.447,.84,-.072);focus.rotation.y=Math.PI/2;
  function ebony(){return alloy('#252329',.462,.291);}
}
