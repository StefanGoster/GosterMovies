// The scale here is millimetres. A digit has two printed half cards in
// the well and a third, hinged card with a different digit on the reverse.
import * as T from './vendor/three.module.js';
import {RoundedBoxGeometry} from './rounded.js';

function mesh(parent,geometry,material,x,y,z){
  const v=new T.Mesh(geometry,material);
  v.position.set(x,y,z);parent.add(v);return v;
}
function board(p,w,h,d,r,m,x,y,z){
  return mesh(p,new RoundedBoxGeometry(w,h,d,4,r),m,x,y,z);
}
function metal(c,shininess=38,spec=0x674733){
  return new T.MeshPhongMaterial({color:c,shininess,specular:spec});
}
function print(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d'),t=new T.CanvasTexture(c);
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
  return {ctx,t};
}
function dialMaterial(){
  const {ctx:c,t}=print(512,512);
  c.translate(256,256);
  const g=c.createRadialGradient(-37,-54,8,0,0,262);
  g.addColorStop(0,'#50463e');g.addColorStop(.86,'#2e2521');g.addColorStop(1,'#100e0d');
  c.fillStyle=g;c.fillRect(-256,-256,512,512);
  for(let i=0;i<60;i++){
    c.fillStyle=i%5?'#c8b9a3':'#f7ead2';
    c.fillRect(i%5?-1.75:-3.6,-226,i%5?3.5:7.2,i%5?13:30);
    c.rotate(Math.PI/30);
  }
  c.font='500 43px Bahnschrift, "Segoe UI", sans-serif';
  c.textAlign='center';c.textBaseline='middle';
  for(const [n,x,y] of [['60',0,-155],['15',151,0],['30',0,156],['45',-151,0]])c.fillText(n,x,y);
  return new T.MeshBasicMaterial({map:t});
}
function drop(root){
  const {ctx:c,t}=print(768,384);
  c.scale(8,8);
  for(const [r,opacity] of [[2,.58],[.48,.8]]){
    c.shadowColor='rgba(6,3,1,'+opacity+')';
    c.shadowBlur=8*r;c.shadowOffsetX=-5*r;c.shadowOffsetY=6*r;
    c.beginPath();c.roundRect(6,9,84,30,5);c.fill();
  }
  mesh(root,new T.PlaneGeometry(96,48),new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false}),-.86,-.83,.02);
}
function numerals(){
  const {ctx:c,t}=print(2560,432);
  for(let n=0;n<10;n++){
    c.save();c.translate(n*256,0);
    const g=c.createLinearGradient(0,0,0,432);
    for(const [k,col] of [[0,'#24201d'],[.11,'#403a34'],[.48,'#332d29'],[.502,'#211c18'],[.55,'#403a32'],[.935,'#2a241f'],[1,'#181513']])g.addColorStop(k,col);
    c.fillStyle=g;c.beginPath();c.roundRect(3,2,250,428,15);c.fill();
    c.fillStyle='#fff1dd';c.textAlign='center';c.textBaseline='alphabetic';
    c.font='500 410px Bahnschrift, "Segoe UI", sans-serif';
    const m=c.measureText(String(n));
    const y=(432+m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)*.5;
    c.fillText(String(n),128,y,217);
    c.fillStyle='#161311';c.fillRect(0,213,256,6);
    c.fillStyle='#92816e';c.fillRect(5,219,246,1.1);
    c.restore();
  }
  return t;
}
function flipCard(root,x,t){
  const g=new T.Group();root.add(g);g.position.set(x,0,12.75);
  function half(top,forward){
    const side=top?1:-1;
    const geo=new T.PlaneGeometry(12.23,10.78).translate(0,side*5.44,0);
    const f=mesh(g,geo,new T.MeshBasicMaterial({map:t,side:T.DoubleSide}),0,0,forward?.09:0);
    f.visible=!forward;
    const uv=geo.attributes.uv;
    return {f,show(n){
      const value=n+':'+side;
      if(f.userData.value===value)return;
      f.userData.value=value;
      for(let k=0;k<4;k++){
        uv.setXY(k,(n+(k%2?.992:.008))*.1,(top?.5:0)+(k<2?.499:.001));
      }
      uv.needsUpdate=true;
    }};
  }
  const up=half(true,false),down=half(false,false),front=half(true,true),reverse=half(false,true);
  let old=-1,target=-1,phase=1;
  return (v,dt,still)=>{
    if(target!==v){
      old=target;target=v;
      phase=old<0||still?1:0;
      up.show(target);front.show(Math.max(0,old));reverse.show(target);
    }
    phase=still?1:Math.min(1,phase+dt/.324);
    const theta=Math.PI*phase**1.57;
    down.show(phase===1?target:old);
    const back=theta>=Math.PI*.5;
    front.f.visible=!back;
    reverse.f.visible=back&&phase<1;
    if(phase===1)return;
    const blade=back?reverse.f:front.f;
    blade.rotation.x=back?theta-Math.PI:theta;
    blade.material.color.setScalar(.98-.415*Math.sin(theta));
  };
}

export function timepiece(scene){
  const root=new T.Group();
  scene.add(root);root.scale.setScalar(.03);
  root.position.set(-.02,2.04,.001);
  drop(root);
  const ebony=metal('#17130f',24,0x282320),brass=metal('#b4874b',53,0xefe2b1);
  const shell=metal('#554037',37,0x776251);
  board(root,86.71,31.4,12,4.5,shell,0,0,6.01);
  board(root,85.22,30.71,9.8,4.6,brass,0,0,7.35);
  board(root,84.56,29.95,8.84,4.31,ebony,0,0,8.04);
  board(root,54.46,23.42,1,.493,metal('#080707',6),-12.7,0,12.01);
  const printMap=numerals();
  const cards=[-32.91,-20.5,-5.92,6.49].map(x=>flipCard(root,x,printMap));
  const ring=(r,d,m,x,y,z)=>mesh(root,new T.TorusGeometry(r,d,12,96),m,x,y,z);
  const disk=(r,m,x,y,z)=>mesh(root,new T.CircleGeometry(r,100),m,x,y,z);
  const pearl=metal('#eed7a6',41);
  for(const y of [-2.61,2.61])disk(.586,pearl,-13.21,y,12.623);
  for(const x of [-39.11,-26.68,-14.31,-12.08,.29,12.75]){
    board(root,.49,2.1,.41,.14,brass,x,0,12.825);
  }
  const pivot=27.02;
  disk(11.495,dialMaterial(),pivot,0,12.57);
  ring(11.617,.258,brass,pivot,0,12.84);
  ring(11.887,.118,ebony,pivot,0,12.83);
  const dial=new T.Group();dial.position.set(pivot,0,13.14);root.add(dial);
  const red=new T.MeshBasicMaterial({color:'#f06135'});
  board(dial,.232,13.75,.259,.104,red,0,3.31,.119);
  board(dial,.735,2.3,.241,.097,red,0,-2.73,.119);
  disk(.88,red,pivot,0,13.59);
  disk(.391,pearl,pivot,0,13.736);
  const shaft=mesh(root,new T.CylinderGeometry(3.252,3.252,1.418,64),brass,43.91,.23,6.8);
  shaft.rotation.z=Math.PI/2;
  const glow=new T.DirectionalLight(0xffdcac,2.7);
  glow.position.set(2.5,1.7,5);scene.add(glow);
  const edge=new T.DirectionalLight(0xffebda,1.99);
  edge.position.set(-4,3,1);scene.add(edge,new T.HemisphereLight(0xffefe5,0xb4895b,1.58));
  let previous=0;
  return ({dt,still,light,wallTime=Date.now()})=>{
    const body=document.body.dataset;
    root.visible=body.clock!=='off';
    if(!root.visible)return;
    const current=new Date(wallTime);
    const hours=current.getHours();
    const hh=body.clock==='24'?hours:hours%12||12,mm=current.getMinutes();
    const seconds=current.getSeconds()+(still?0:current.getMilliseconds()*.001);
    const digits=[Math.floor(hh/10),hh%10,Math.floor(mm/10),mm%10];
    const jump=Math.abs(wallTime-previous)>2000;
    cards.forEach((set,i)=>set(digits[i],dt,still||jump));
    previous=wallTime;
    dial.rotation.z=-(seconds/60)*Math.PI*2;
    glow.intensity=1.26+1.44*light;
  };
}
