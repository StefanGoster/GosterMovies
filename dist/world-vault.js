// A brass escapement. The twelve curved leaves share a cam angle, while the
// two numbered bezels travel in opposite directions around the selected plate.
import * as T from './vendor/three.module.js';

const tau = 2*Math.PI;
const {clamp,euclideanModulo:wrap} = T.MathUtils;

function texture(size, draw) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = size;
  const c = sheet.getContext('2d');
  c.translate(size/2,size/2);
  draw(c,size/2);
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function dial(c,r) {
  const finish = c.createConicGradient(.72,0,0);
  ['#201711','#b1854b','#fada94','#65401f','#170d08','#9c6c3d','#ffe6b0','#987145','#27170c','#dab871','#201711']
    .forEach((color,i)=>finish.addColorStop(i/10,color));
  c.fillStyle=finish;
  c.fillRect(-r,-r,2*r,2*r);
  for(let i=0;i<72;i++){
    c.strokeStyle=i%7===0?'#ffeba855':'#150c0750';
    c.lineWidth=i%7===0?2:1;
    c.beginPath();c.arc(0,0,r-i,0,tau);c.stroke();
  }
  c.strokeStyle='#150d09';
  c.lineWidth=2;
  c.beginPath();c.arc(0,0,r-23,0,tau);c.stroke();
  c.fillStyle='#15100a';
  c.textAlign='center';
  c.font='bold 29px Georgia,serif';
  for(let i=0;i<240;i++){
    const major=i%10===0;
    c.fillRect(major?-2:-1,-r,major?4:2,major?21:12);
    if(major)c.fillText(String(i/10).padStart(2,'0'),0,-r+57);
    c.rotate(tau/240);
  }
}

function mesh(root,geometry,material,z=0) {
  const m=new T.Mesh(geometry,material);
  m.position.z=z;
  root.add(m);
  return m;
}

// Index the full radial sheet instead of stretching its corners onto a ring.
function scaleBand(parent,inside,outside,z) {
  const geo=new T.RingGeometry(inside,outside,144);
  const {position:p,uv}=geo.attributes;
  for(let i=0;i<p.count;i++)uv.setXY(i,.5+.5*p.getX(i)/outside,.5+.5*p.getY(i)/outside);
  return mesh(parent,geo,new T.MeshBasicMaterial({map:texture(1024,dial)}),z);
}

function teeth(parent,n,r,w,h,d,z,mat) {
  const row = new T.InstancedMesh(new T.BoxGeometry(w,h,d),mat,n);
  const key=new T.Object3D();
  for(let i=0;i<n;i++){
    const a=tau*i/n;
    key.rotation.z=a;
    key.position.set(-r*Math.sin(a),r*Math.cos(a),0);
    key.updateMatrix();
    row.setMatrixAt(i,key.matrix);
  }
  row.position.z=z;
  parent.add(row);
  return row;
}

function frame(parent,item,brass) {
  const box=new T.Group();
  box.userData.pick=item.index;
  parent.add(box);
  mesh(box,new T.BoxGeometry(2.10,3.10,.12),brass);
  const art=mesh(box,new T.PlaneGeometry(2,3),new T.MeshBasicMaterial({map:item.map}),.062);
  const glint=mesh(box,new T.PlaneGeometry(2,3),new T.MeshPhongMaterial({
    transparent:true,opacity:.23,color:0x191920,specular:0xffebc6,shininess:34,
    blending:T.AdditiveBlending,depthWrite:false,
  }),.064);
  return {box,art,glint};
}

export function createScene({scene,items}) {
  const body = new T.Group(), dialRoot = new T.Group();
  scene.add(body);
  body.add(dialRoot);
  const brass=new T.MeshPhongMaterial({color:0xbc8037,specular:0xffedb9,shininess:23});
  const black=new T.MeshPhongMaterial({color:0x151e26,specular:0x536784,shininess:24});
  const gold=new T.MeshBasicMaterial({color:0xfadb93});
  const key=new T.DirectionalLight(0xffe5b5,3.2);
  const edge=new T.DirectionalLight(0xa4c7ed,3.3);
  edge.position.set(-3,-4,1);
  scene.add(key,edge,new T.AmbientLight(0xfff1dd,.74));
  const darkFace=mesh(dialRoot,new T.CylinderGeometry(2.53,2.58,.45,128),black,-.31);
  darkFace.rotation.x=Math.PI/2;
  function rim(radius,width,z,mat) {
    return mesh(dialRoot,new T.TorusGeometry(radius,width,10,144),mat,z);
  }
  rim(2.58,.052,-.32,brass);
  rim(2.485,.094,-.065,brass);
  rim(2.43,.012,.03,gold);
  rim(2.09,.064,.07,brass);
  rim(2.01,.014,.073,gold);
  const rimBand=scaleBand(dialRoot,2.105,2.43,.036);
  const crown=teeth(dialRoot,168,2.59,.06,.15,.29,-.23,brass);
  const indicators=teeth(dialRoot,48,1.98,.022,.063,.012,.10,gold);
  const wing=new T.Shape();
  wing.moveTo(-.16,.01);
  wing.bezierCurveTo(-1.60,.14,-2.53,.19,-2.95,.72);
  wing.quadraticCurveTo(-2.06,1.06,-.38,.82);
  wing.lineTo(-.16,.01);
  const blades=new T.InstancedMesh(new T.ExtrudeGeometry(wing,{
    depth:.004,bevelEnabled:true,bevelSegments:1,bevelThickness:.005,bevelSize:.016,curveSegments:12,
  }),black,12);
  const hub=new T.Object3D();
  for(let i=0;i<12;i++)blades.setColorAt(i,new T.Color().setScalar(.67+(i%3)*.16));
  dialRoot.add(blades);
  const lamp=mesh(dialRoot,new T.CircleGeometry(1.99,96),new T.MeshBasicMaterial({
    map:texture(512,(c,r)=>{
      const g=c.createRadialGradient(0,0,0,0,0,r);
      g.addColorStop(0,'#ffbf4e');g.addColorStop(.54,'#4f3017');g.addColorStop(.78,'#30414c');g.addColorStop(1,'#090c10');
      c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);
      c.strokeStyle='#bca57a72';
      for(let j=0;j<8;j++){c.beginPath();c.arc(0,0,r-6-8*j,0,tau);c.stroke();}
    }),
  }),-.075);
  const rimLight=mesh(dialRoot,new T.PlaneGeometry(7.4,7.4),new T.MeshBasicMaterial({
    map:texture(256,(c,r)=>{
      const g=c.createRadialGradient(0,0,0,0,0,r);
      g.addColorStop(.56,'#dda85700');g.addColorStop(.69,'#f8a94476');g.addColorStop(1,'#ab722500');
      c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);
    }),transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  }),-.6);
  const jewel=mesh(dialRoot,new T.OctahedronGeometry(.13),gold,.115);
  jewel.position.y=2.47;
  const prints=items.map(item=>frame(body,item,brass));
  return ({aspect,x,y,cursor,active,hover,reduced,time=0})=>{
    if(reduced){x=y=time=0;cursor=active;}
    const winding=Math.sin(cursor*Math.PI)**2;
    const room=clamp((aspect-1.05)/.74,0,1);
    const bob=Math.sin(time*.64);
    body.position.set(.13*x,.055*bob+.09*y,-.10);
    body.rotation.set(-.035-.13*y,.09+.20*x,.022*bob);
    dialRoot.rotation.y=-.23-.09*x;
    key.position.set(3.5+6*x,4.5+y*5,4);
    rimBand.rotation.z=cursor*tau/4+.07*bob;
    crown.rotation.z=-cursor*tau/6-.025*time;
    indicators.rotation.z=.02*time-cursor*tau/8;
    rimLight.material.opacity=.6+.36*winding;
    lamp.material.color.setScalar(.75-.54*winding);
    for(let i=0;i<12;i++){
      const a=tau*i/12;
      hub.position.set(1.94*Math.cos(a),1.94*Math.sin(a),-.017+i*.004);
      hub.rotation.z=a+.52-.29*winding+.025*bob;
      hub.updateMatrix();
      blades.setMatrixAt(i,hub.matrix);
    }
    blades.instanceMatrix.needsUpdate=true;
    prints.forEach(({box,art,glint},i)=>{
      const d=wrap(i-cursor+items.length/2,items.length)-items.length/2;
      const t=Math.min(1,Math.abs(d));
      const flank=Math.sin(t*Math.PI*.5);
      const shade=clamp(2-Math.abs(d)*1.29,0,1);
      box.visible=shade>.001;
      const lit=i===hover;
      const factor=(1.10-(.58-.10*room)*flank)*shade;
      const center=1-flank;
      box.scale.setScalar(factor*(lit?1.045:1));
      box.position.set(Math.sign(d)*flank*(2.19+1.41*room),.15*flank+.04*bob,.72+.18*center+.21*winding+(lit ? .09:0));
      box.rotation.set(.05*y,-.18*center-d*.27,-.042*d);
      art.material.color.setScalar(lit?1:1-.19*flank);
      glint.material.opacity=lit ? .37:.15;
    });
  };
}

// Thin orbital engravings drift independently of the foreground instrument.
export function environment({scene}) {
  const wheels=[0,1].map(i=>{
    const dial=new T.Group(),dots=[];
    const n=i?90:120;
    const path=(r,a)=>[Math.cos(a)*r,Math.sin(a)*r,0];
    for(let j=0;j<n;j++){
      const a=tau*j/n,b=tau*(j+1)/n;
      for(const radius of [1,.92,.72,.69])dots.push(...path(radius,a),...path(radius,b));
      dots.push(...path(.91,a),...path(j%6 ? .895:.77,a));
      if(j%10===0)dots.push(...path(.69,a),...path(.69,a+tau*5/12));
    }
    const lines=new T.BufferGeometry();
    lines.setAttribute('position',new T.Float32BufferAttribute(dots,3));
    dial.add(new T.LineSegments(lines,new T.LineBasicMaterial({
      color:0xe7bc70,opacity:i ? .17:.25,transparent:true,depthWrite:false,
    })));
    scene.add(dial);
    return dial;
  });
  const specks=[],stitches=[];
  let random=95;
  function roll(){random=random*16807%2147483647;return random/2147483647;}
  for(let i=0;i<82;i++){
    let a=roll()*2-1,b=roll()*2-1,d=roll();
    for(let j=0;j<4;j++){
      specks.push(a,b,d);
      const nx=a+roll()*.15-.09,ny=b+roll()*.23-.12;
      if(j<3&&i%4===0)stitches.push(a,b,d,nx,ny,d);
      a=nx;b=ny;
    }
  }
  function data(list){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(list,3));
    return geo;
  }
  const stars=new T.Group();
  stars.add(new T.Points(data(specks),new T.PointsMaterial({color:0xf4d9af,size:.031,opacity:.58,transparent:true,depthWrite:false})));
  stars.add(new T.LineSegments(data(stitches),new T.LineBasicMaterial({color:0xffe9b2,opacity:.18,transparent:true,depthWrite:false})));
  scene.add(stars);
  return ({aspect,x,y,time=0,scroll=0,reduced})=>{
    if(reduced)time=x=y=scroll=0;
    wheels.forEach((w,i)=>{
      w.position.set((i?3.42:-3.52)*aspect+x*.35,Math.sin(scroll*.72+i*3.08)*1.8+(i?2.2:-1.68)+y*.54,-1);
      w.scale.setScalar((i?3.94:3.34)*Math.min(1,aspect+.32));
      w.rotation.set(i ? .34:-.13,i?-.34:.18,(i?-1:1)*(time*.018+.23*x+.23*scroll));
    });
    stars.position.set(-.25*x,.41*Math.sin(scroll*.47)-y*.12,-3.4);
    stars.scale.set(aspect*4.46,4.63,3.6);
  };
}
