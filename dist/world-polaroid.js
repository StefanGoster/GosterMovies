// A bellows-style instant camera with a multi-coated lens, knurled focus ring
// and paper prints. The shutter and the print emerging from the slot share a cam.
import * as T from './vendor/three.module.js';

const tau=Math.PI*2;
const {clamp,euclideanModulo:wrap,smoothstep:step}=T.MathUtils;

function stamp(w,h,painter) {
  const paper=document.createElement('canvas');
  paper.width=w;paper.height=h;
  painter(paper.getContext('2d'),w,h);
  const map=new T.CanvasTexture(paper);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
function add(root,geo,mat,x,y,z) {
  const mesh=new T.Mesh(geo,mat);
  mesh.position.set(x,y,z);
  root.add(mesh);
  return mesh;
}
const matte=(color,specular=0x383330,shininess=28)=>new T.MeshPhongMaterial({color,specular,shininess});
const dye=color=>new T.MeshBasicMaterial({color});
function label(root,map,w,h,x,y,z) {
  return add(root,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),x,y,z);
}
function block(root,mat,w,h,d,r,x,y,z) {
  const a=w/2,b=h/2,q=Math.min(r*.47,d*.31);
  const rect=new T.Shape();
  rect.moveTo(-a+r,-b+q);
  rect.lineTo(a-r,-b+q);rect.quadraticCurveTo(a-q,-b+q,a-q,-b+r);
  rect.lineTo(a-q,b-r);rect.quadraticCurveTo(a-q,b-q,a-r,b-q);
  rect.lineTo(-a+r,b-q);rect.quadraticCurveTo(-a+q,b-q,-a+q,b-r);
  rect.lineTo(-a+q,-b+r);rect.quadraticCurveTo(-a+q,-b+q,-a+r,-b+q);
  const shape=new T.ExtrudeGeometry(rect,{depth:d-2*q,bevelEnabled:true,bevelSize:q,bevelThickness:q,bevelSegments:3,curveSegments:4});
  return add(root,shape,mat,x,y,z-d/2+q);
}
function knob(root,mat,r,d,x,y,z,teeth=0) {
  const geo=new T.CylinderGeometry(r,r*1.01,d,teeth||72);
  if(teeth){
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const a=Math.atan2(p.getX(i),p.getZ(i));
      if(Math.round(a*teeth/tau)%2)p.setXYZ(i,p.getX(i)*.977,p.getY(i),p.getZ(i)*.977);
    }
    geo.computeVertexNormals();
  }
  const m=add(root,geo,mat,x,y,z);
  m.rotation.x=Math.PI/2;
  return m;
}
function lens(c,w) {
  const r=w/2;
  c.translate(r,r);
  const g=c.createRadialGradient(0,-r*.28,r*.05,0,0,r);
  ['#05060b','#311e44','#2b406c','#266573','#2d2242','#151219','#092736','#09080e']
    .forEach((color,i)=>g.addColorStop(i/7,color));
  c.fillStyle=g;c.fillRect(-r,-r,w,w);
  for(let i=0;i<8;i++){
    c.beginPath();c.arc(0,0,r*(.85-i*.035),0,tau);
    c.lineWidth=i%2===0?2:4;c.strokeStyle=i%2===0?'#ef5b3f48':'#07051188';c.stroke();
  }
  c.fillStyle='#08080e';
  c.beginPath();c.arc(0,0,r*.49,0,tau);c.fill();
  c.strokeStyle='#70d2dd99';c.lineWidth=3;c.stroke();
  c.strokeStyle='#f1eaff80';c.lineWidth=r*.16;
  c.beginPath();c.arc(0,0,r*.69,3.35,4.59);c.stroke();
  c.strokeStyle='#ff8c72a6';c.lineWidth=r*.054;
  c.beginPath();c.arc(0,0,r*.81,.2,1.24);c.stroke();
  c.fillStyle='#86a9ff47';c.beginPath();c.arc(44,72,38,0,tau);c.fill();
}
function barrel(c,w) {
  c.translate(w/2,w/2);
  c.textAlign='center';
  c.fillStyle='#f5e6cc';
  c.font='bold 25px Arial, sans-serif';
  const text='G O S T E R    •    F  2 . 8    8 0 m m    •    I N S T A N T    •    ';
  for(const s of text){c.fillText(s,0,-207);c.rotate(tau/text.length);}
  for(let i=0;i<135;i++){c.fillRect(0,-255,i%5?1:3,i%5?6:11);c.rotate(tau/135);}
}
function bodyArt(c) {
  c.fillStyle='#181a1a';c.font='900 90px Arial, sans-serif';c.fillText('GOSTER',4,84,356);
  c.font='bold 44px "Courier New",monospace';c.fillText('I N S T A N T',10,143,350);
  c.fillStyle='#ca2b16';c.fillRect(8,165,354,11);
  c.font='800 62px Arial,sans-serif';c.fillText('600',192,249,164);
  c.fillStyle='#14191d';c.font='bold 28px Arial,sans-serif';c.fillText('AUTO',10,220);
  c.fillText('FOCUS',10,252);
}
function diffuser(c,w,h) {
  const g=c.createLinearGradient(0,0,0,h);
  ['#7d7371','#ece4da','#bababc','#ffffec','#a99e9c','#f6efde','#6c6161'].forEach((a,i)=>g.addColorStop(i/6,a));
  c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let i=0;i<w;i+=7){c.fillStyle='#312b3048';c.fillRect(i,0,2,h);c.fillStyle='#fff9';c.fillRect(i+2,0,1,h);}
}
function camera(parent) {
  const root=new T.Group();
  parent.add(root);
  const ivory=matte(0xe0dbcd),graphite=matte(0x211e20,0x242021),black=matte(0x090809,0x141315);
  const silver=matte(0xa9a29a,0xf4f4f4,18),red=matte(0xde3329,0xffb99f);
  block(root,graphite,4.14,2.48,1.36,.27,0,.04,-.39);
  block(root,ivory,4.15,2.34,.79,.21,0,.12,.19);
  block(root,black,4.23,.87,1.78,.17,0,-1.24,-.02);
  block(root,ivory,4.24,.19,1.88,.075,0,-1.62,0);
  block(root,graphite,4.05,.54,.23,.08,0,-1.3,.86);
  block(root,black,3.81,.23,.028,.055,0,-1.28,.985);
  block(root,silver,3.63,.024,.014,.009,0,-1.367,1.01);
  block(root,graphite,1.40,.55,.94,.13,-1.08,1.42,.08);
  label(root,stamp(384,120,diffuser),1.22,.37,-1.08,1.422,.565);
  block(root,graphite,.83,.80,.34,.16,1.46,.69,.68);
  block(root,black,.66,.66,.09,.1,1.46,.69,.864);
  block(root,matte(0x164153,0x92def9),.5,.48,.065,.07,1.46,.69,.929);
  block(root,dye(0x8cb3c2),.38,.037,.013,.007,1.46,.84,.97);
  label(root,stamp(375,260,bodyArt),.84,.585,-1.403,.72,.603);
  const stripes=stamp(200,270,(c,w,h)=>{
    ['#e53027','#f47721','#ffce39','#54a45d','#2170bb'].forEach((color,i)=>{
      c.fillStyle=color;c.fillRect(40*i,0,w/5,h);
    });
  });
  label(root,stripes,.49,.56,.04,1.017,.593);
  label(root,stripes,.49,.63,.04,-.71,.593);
  knob(root,graphite,.361,.18,-1.42,-.38,.644);
  knob(root,silver,.312,.07,-1.42,-.38,.752);
  const shutter=knob(root,red,.284,.139,-1.42,-.38,.832);
  shutter.userData.pick=1;
  knob(root,graphite,.308,.105,1.48,-.33,.635);
  knob(root,black,.246,.073,1.48,-.33,.727,80);
  block(root,dye(0xfce5d3),.035,.15,.012,.005,1.48,-.18,.78);
  knob(root,dye(0xabf979),.053,.06,.95,-.625,.609);
  const drum=new T.Group();
  root.add(drum);
  drum.position.set(.04,.032,.55);
  knob(drum,graphite,.952,.21,0,0,.11);
  knob(drum,silver,.876,.05,0,0,.217);
  knob(drum,black,.844,.32,0,0,.39,176);
  knob(drum,graphite,.814,.068,0,0,.57);
  label(drum,stamp(512,512,barrel),1.606,1.606,0,0,.611);
  knob(drum,silver,.603,.044,0,0,.608);
  const glass=add(drum,new T.CircleGeometry(.578,72),new T.MeshBasicMaterial({map:stamp(512,512,lens)}),0,0,.632);
  const glint=add(drum,new T.PlaneGeometry(.4,.4),new T.MeshBasicMaterial({
    map:stamp(96,96,(c,w,h)=>{
      const g=c.createRadialGradient(48,48,0,48,48,47);
      g.addColorStop(0,'#fff');g.addColorStop(.14,'#fffce8db');g.addColorStop(.22,'#7becfe83');g.addColorStop(1,'#8bb6ff00');
      c.fillStyle=g;c.fillRect(0,0,w,h);
    }),blending:T.AdditiveBlending,transparent:true,depthWrite:false,
  }),.22,.15,.638);
  return {root,shutter,drum,glass,glint};
}

function caption(title,year) {
  return stamp(640,125,(c,w)=>{
    c.fillStyle='#211d21';c.font='bold 73px "Segoe Print","Comic Sans MS",cursive';
    c.translate(7,92);c.rotate(-.032);
    c.fillText(title,0,0,w-137);
    c.fillStyle='#a2412c';c.font='bold 40px "Segoe Print","Comic Sans MS",cursive';c.fillText(year,w-110,0,100);
  });
}
function photograph(parent,item) {
  const photo=new T.Group();
  photo.userData.pick=item.index;
  parent.add(photo);
  add(photo,new T.BoxGeometry(2.23,3.54,.038),new T.MeshBasicMaterial({color:0xf7eddd}),0,0,0);
  const image=add(photo,new T.PlaneGeometry(2,3),new T.MeshBasicMaterial({map:item.map}),0,.152,.022);
  label(photo,caption(item.title,item.year),2.06,.364,0,-1.557,.026);
  const shadow=label(photo,stamp(256,384,(c,w,h)=>{
    c.fillStyle='#080103bf';c.filter='blur(9px)';c.fillRect(22,25,w-46,h-51);
  }),2.67,4.16,0,-.068,-.06);
  return {photo,image,shadow};
}

export function createScene({scene,items}) {
  const group=new T.Group();
  const light=new T.DirectionalLight(0xfff2e4,2.46);
  const edge=new T.DirectionalLight(0x9db4de,2.9);
  edge.position.set(-1.4,2,-1.5);
  scene.add(group,light,edge,new T.AmbientLight(0xffefe2,.92));
  const {root,drum,glass,glint,shutter}=camera(group);
  const prints=items.map(item=>photograph(group,item));
  return ({aspect,cursor,x,y,hover,reduced,active,time=0})=>{
    if(reduced){cursor=active;time=x=y=0;}
    const f=wrap(cursor,1);
    const click=Math.sin(Math.PI*f)**6;
    const sw=clamp((aspect-1.05)/.73,0,1);
    const sway=Math.sin(time*.8);
    group.scale.setScalar(.79+.2*sw);
    light.position.set(-1.2+x*3,3+y*1.74,4);
    root.position.set(-1.38-.30*sw+.15*x,.46+.14*y+.067*sway-.085*click,-.37);
    root.rotation.set(.156+.09*y,.213+.205*x,.077+.035*sway-.087*click);
    drum.rotation.z=.16*x+cursor*Math.PI/2;
    glass.rotation.z=-drum.rotation.z;
    glint.position.set(.08+x*.24,.19+.14*y,.64);
    shutter.position.z=.832-click*.083;
    shutter.userData.pick=(active+1)%items.length;
    prints.forEach(({photo,image,shadow},i)=>{
      const d=wrap(i-cursor+items.length/2,items.length)-items.length/2;
      const dist=Math.abs(d),current=1-step(dist,0,1);
      const entering=step(d,0,1), leaving=step(-d,0,1);
      const pop=Math.sin(Math.PI*Math.min(1,dist))**2;
      const s=(1-step(dist,1,1.65))*(1+.049*(hover===i?1:0));
      photo.visible=s>.01;
      photo.scale.setScalar(s*(.81+.22*current-.36*leaving));
      const px=1.17+.18*sw+entering*(1.18+.32*sw)-leaving*2.57-pop*.37;
      const py=-.17+entering*.92-leaving*1.29-pop*(d<0?-.14:.38);
      photo.position.set(px-.12*x,py+.05*sway+.10*y,.21+current*1.07+leaving*1.05+pop*.48);
      photo.rotation.set(-.074+.1*y-.44*leaving,.12*x-.167+.39*leaving,-.085-.20*entering+.30*leaving-.037*sway-.15*pop);
      image.material.color.setScalar(hover===i?1:.75+.25*current);
      shadow.material.opacity=.64*current;
    });
  };
}

export function environment({scene}) {
  const frames=[],blips=[];
  const photo=stamp(192,232,(c,w,h)=>{
    c.fillStyle='#ffba99';c.fillRect(0,0,w,h);c.clearRect(7,7,w-14,h-37);
    c.fillStyle='#281520';c.fillRect(15,h-18,72,4);
  });
  const flare=stamp(128,128,(c,w,h)=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#fff');g.addColorStop(.18,'#ff8e6599');g.addColorStop(1,'#ff6c5a00');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.fillStyle='#ffe8d6';c.beginPath();
    for(let i=0;i<8;i++){const r=i%2?4:64;c.lineTo(64+r*Math.cos(i*tau/8),64+r*Math.sin(i*tau/8));}
    c.fill();
  });
  for(let i=0;i<9;i++){
    const frame=label(scene,photo,1.62,1.96,0,0,0);
    frame.material.opacity=.103+(i%3)*.027;frame.material.side=T.DoubleSide;
    frame.scale.setScalar(.57+i%4*.36);
    frames.push(frame);
    const glint=label(scene,flare,.32,.32,0,0,0);
    glint.material.opacity=.6;blips.push(glint);
  }
  return ({aspect,x,y,scroll=0,time=0,reduced})=>{
    if(reduced)x=y=time=scroll=0;
    frames.forEach((frame,i)=>{
      const a=i*4.7+time*.106,d=i%3+1;
      const z=-5+i%4*1.36;
      const px=Math.sin(i*9.91+1.39)*3.3*aspect;
      const py=wrap(i*2.38+.23*scroll*d+Math.sin(a)*.32,10)-5;
      frame.rotation.set(.23*Math.cos(a)+.21*y,.37*Math.sin(a)-.29*x,.56*Math.cos(a)+i*.13);
      frame.position.set((px-x*.18*d)*(1-z/9),py*(1-z/9)+.07*d*y,z);
      const g=blips[i];
      g.position.set(-px*.85+x*.28,Math.sin(a+1)*2.9-.3*y,0);
      g.scale.setScalar(.47+.48*Math.cos(a*2.74)**6);
    });
  };
}
