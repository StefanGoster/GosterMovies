// The listening table is a separate, shallow scene. It can move under the
// player without rebuilding the player, its menu or its playback state.
import * as T from './vendor/three.module.js';
import {jacketTop} from './player-motion.js';
import {texture} from './studio-sets.js';
import {sheet,rng,tones,plate,walnut} from './set-art.js';
import {studioImage,studioLight} from './studio-light.js';
const labels={reading:'After Hours',kowloon:'Kowloon',north:'Northern Lights',cirrus:'Cloud Nine',dossier:'Case Files',punchline:'Laugh Track'};
const tau=2*Math.PI;
function put(p,g,m,x=0,y=0,z=0){
  const obj=g?new T.Mesh(g,m):new T.Group();p.add(obj);obj.position.set(x,y,z);
  return obj;
}
const mat=(color,roughness=.35,metalness=.23,opt={})=>new T.MeshStandardMaterial({color,roughness,metalness,...opt});
const plane=(p,w,h,m,...pos)=>put(p,new T.PlaneGeometry(w,h),m,...pos);
const block=(p,w,h,d,m,...pos)=>put(p,new T.BoxGeometry(w,h,d),m,...pos);
const circle=(p,r,d,m,...pos)=>{
  const v=put(p,new T.CylinderGeometry(r,r,d,96),m,...pos);v.rotation.x=Math.PI/2;return v;
};

export function contactShadow(w=1,h=1,blur=.09,r=.036){
  const c=sheet(512,512);c.shadowColor='#000';c.shadowBlur=blur*392;c.shadowOffsetX=1024;
  c.fillStyle='#000';c.beginPath();c.roundRect(-1024+256-w*192,256-h*192,w*384,h*384,r*512);c.fill();
  return new T.MeshBasicMaterial({map:texture(c.canvas),transparent:true,depthWrite:false,toneMapped:false});
}
function album(room,img){
  const n=Object.keys(labels).indexOf(room)+1;
  const c=sheet(1280,1280),r=rng(144),edge=tones[room][2];
  c.fillStyle=tones[room][0];c.fillRect(0,0,1280,1280);
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,s=Math.min(w,h);
  c.drawImage(img,Math.round((w-s)/2),Math.round((h-s)/2),s,s,0,0,1280,1280);
  const fade=c.createLinearGradient(0,0,243,1313);
  fade.addColorStop(0,'#1b0e0882');fade.addColorStop(.42,'#26130b0a');fade.addColorStop(.94,'#250e067d');
  c.fillStyle=fade;c.fillRect(0,0,1280,1280);
  c.fillStyle='#fff6e8';c.font='540 28px "Segoe UI"';c.fillText('G O S T E R      R E C O R D S',59,82);
  c.font='bold 28px Consolas';c.textAlign='right';c.fillText('STEREO     •     0'+n,1222,82);
  c.fillRect(58,108,1164,3);
  c.font='700 146px "Segoe UI Variable Display", "Segoe UI"';c.fillText(labels[room],1222,1188,1110);
  for(let i=0;i<89026;i++){
    c.fillStyle=r()>.48?'#fff2':'#09080d1a';c.fillRect(r()*1280,r()*1280,2.6,2.12);
  }
  c.strokeStyle='#eeeeef69';c.lineWidth=3;c.strokeRect(2,2,1276,1276);c.strokeStyle='#20150a9b';
  c.beginPath();c.moveTo(21,0);c.lineTo(21,1280);c.stroke();
  for(let i=0;i<5;i++){c.strokeStyle=edge+'22';c.beginPath();c.arc(640,644,583+i*2,0,tau);c.stroke();}
  return c.canvas;
}
function lightGobo(){
  const c=sheet(1200,880);c.save();c.translate(625,420);c.rotate(-.57);
  const grad=c.createLinearGradient(0,-590,0,547);
  grad.addColorStop(0,'#fff0');grad.addColorStop(.3,'#fff3');grad.addColorStop(.83,'#fff5');grad.addColorStop(1,'#fff0');
  c.fillStyle=grad;c.filter='blur(16px)';
  for(let i=-4;i<4;i++)c.fillRect(-47,i*144,655,79);
  c.restore();return texture(c.canvas);
}
function headset(root){
  const dark=mat('#221c19',.63,.04),alloy=mat('#a59c91',.276,.89),leather=mat('#2a231c',.52,.07);
  const mask=sheet(512,512);mask.fillStyle='#302f2e';mask.fillRect(0,0,512,512);
  for(let i=0;i<54;i++)for(let j=0;j<58;j++){
    mask.fillStyle='#69696a';mask.fillRect(i*10,j*9,7.2,7.2);
    mask.fillStyle='#111116';mask.fillRect(i*10,j*9,6.8,6.1);
  }
  const grille=mat('#a2a1a4',.34,.58,{map:texture(mask.canvas)});
  const arc=put(root,new T.TorusGeometry(1.63,.17,24,108,3.32),leather,0,0,0);arc.rotation.z=-.09;
  arc.scale.z=1.9;
  put(root,new T.TorusGeometry(1.799,.037,12,108,Math.PI),alloy,0,0,0);
  for(const side of [-1,1]){
    const ear=put(root,null,null,side*1.41,-.88,0);ear.rotation.z=side*.245;ear.rotation.y=side*.285;
    block(ear,.22,1.15,.065,alloy,0,.805,-.08);
    block(ear,.262,.427,.22,dark,0,.859,0);
    const pad=put(ear,new T.TorusGeometry(.589,.231,24,96),leather);pad.scale.set(.92,1.16,1.09);
    circle(ear,.657,.194,dark,0,0,.169);
    circle(ear,.601,.111,alloy,0,0,.282);
    circle(ear,.572,.172,dark,0,0,.34);
    put(ear,new T.CircleGeometry(.494,84),grille,0,0,.444);
    circle(ear,.162,.017,alloy,0,0,.469);
    const mark=sheet(128,128);mark.fillStyle='#211c18';mark.textAlign='center';mark.font='bold 88px Arial';mark.fillText(side===1?'R':'L',64,96);
    plane(ear,.308,.308,new T.MeshBasicMaterial({map:texture(mark.canvas),transparent:true}),0,0,.481);
    put(ear,new T.TorusGeometry(.51,.018,9,96),alloy,0,0,.437);
    plane(ear,2.54,2.54,contactShadow(.91,.91,.22,.41),.11,-.245,-.49);
  }
}

export function table(scene,room,refresh,wallpaper){
  const [base,,rim,trim]=tones[room],warm=room==='reading'||room==='dossier',rand=rng(233);
  const environment=studioLight(scene,room);
  let live=true;
  scene.background=new T.Color(base);
  const table=put(scene),albums=put(table),headphones=put(table);
  const wood=mat(warm?'#ad754d':'#895632',.61,.042,{map:texture(walnut())});
  const surface=plane(table,40,24,wood,0,0,jacketTop-.222);surface.rotation.z=-.277;
  const updateMap=(key,img)=>{
    if(!live||!img)return;
    const map=new T.Texture(img);
    if(key==='map')map.colorSpace=T.SRGBColorSpace;
    map.wrapT=map.wrapS=T.RepeatWrapping;map.repeat.set(2.12,2.1);map.anisotropy=4;map.needsUpdate=true;
    wood[key]?.dispose();wood[key]=map;wood.needsUpdate=true;refresh();
  };
  const finish=Promise.all(['walnut.jpg','walnut-grain.jpg','walnut-finish.jpg'].map(studioImage)).then(maps=>{
    ['map','normalMap','roughnessMap'].forEach((key,i)=>updateMap(key,maps[i]));
    return maps.every(Boolean);
  });
  wood.normalScale.setScalar(.714);
  const paper=mat('#e0dacb',.72,.01),satin=mat('#38271c',.311,.17);
  const sleeve=put(albums);
  plane(sleeve,7.53,7.6,contactShadow(1,1,.115,.01),.09,-.16,-.093);
  block(sleeve,5.65,5.65,.076,paper,0,0,-.0565);
  block(sleeve,5.65,5.65,.017,satin,0,0,-.01);
  const print=texture(album(room,plate(room)));
  const jacket=plane(sleeve,5.633,5.633,mat('#fff7eb',.49,.014,{map:print,emissiveMap:print,emissive:'#ffffff',emissiveIntensity:.38}));
  const illustration=studioImage(room+'.png').then(image=>{
    if(!live||!image)return;
    print.image=album(room,image);print.needsUpdate=true;refresh();return true;
  });
  // A second paper inner and a partially slid-out unlabelled 12-inch.
  const insert=put(albums,null,null,.34,-.46,-.1865);insert.rotation.z=-.186;
  plane(insert,7.68,7.77,contactShadow(1,1,.22,.01),.12,-.12,-.035);
  block(insert,5.67,5.67,.071,paper);
  const side=put(albums,null,null,1.171,.224,-.124);
  circle(side,2.746,.053,satin);
  const t=sheet(1024,1024);t.translate(512,512);
  const g=t.createConicGradient(.711,0,0);
  ['#05060a','#17181b','#524747','#0a0810','#0a0a0c','#3a312c','#0e0d0f','#554a42','#05060a'].forEach((a,i)=>g.addColorStop(i/8,a));
  t.fillStyle=g;t.fillRect(-512,-512,1024,1024);
  for(let i=0;i<178;i++){t.strokeStyle=i%32?'#f8e7c12f':'#000a';t.beginPath();t.arc(0,0,184+i*1.779+rand()*.67,0,tau);t.stroke();}
  put(side,new T.CircleGeometry(2.726,144),new T.MeshBasicMaterial({map:texture(t.canvas)}),0,0,.029);
  const shaft=plane(table,15.22,10.5,new T.MeshBasicMaterial({color:rim,map:lightGobo(),transparent:true,opacity:.184,
    blending:T.AdditiveBlending,depthWrite:false}),.41,.49,-.405);
  headset(headphones);
  const sky=new T.HemisphereLight('#fff6db','#6b533c',.67);
  const warmLight=new T.DirectionalLight(warm?'#ffc485':trim,1.74);warmLight.position.set(-5,1,4.21);
  const source=new T.PointLight(rim,26,12,1.9);source.position.set(1.48,2.84,2.15);
  scene.add(sky,warmLight,source);
  return {ready:Promise.all([finish,illustration]).then(states=>states.every(Boolean)),
    dispose(){live=false;environment();},tick({aspect,x,y,time,instrument}){
    const slim=aspect<1;
    table.position.set(-x*.148,y*.17,0);table.rotation.z=x*.012;
    const factor=slim?Math.min(.82,aspect*1.246):Math.min(1.24,aspect*.611);
    albums.scale.set(factor,factor,1);
    albums.position.set(slim?.358:aspect*1.664,slim?1.423:.05,jacketTop);
    albums.rotation.z=slim?.174:.196+.013*Math.sin(.28*time);
    headphones.position.set(slim?-3.21:-Math.max(3.51,aspect*(wallpaper?3.14:3.33)),
      slim?-3.318:wallpaper?3.41:4.53,slim?-1.103:-1.01);
    headphones.rotation.z=slim?1.11:-.93;
    headphones.scale.setScalar(slim?.74:1.08);
    source.position.x=aspect*1.26+x*.551;
    shaft.position.x=.061+.042*Math.sin(time*.422);
    jacket.material.emissiveIntensity=instrument==='vinyl'?.475:.347;
  }};
}
