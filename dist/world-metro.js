// A miniature late-night express. The route indicators, lit windows and
// embossed metal trim share a single station with four moving lightboxes.
import * as T from './vendor/three.module.js';

const pi = Math.PI;
const flat = color => new T.MeshBasicMaterial({color});

function add(root, geometry, material, x, y, z) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x,y,z);
  root.add(object);
  return object;
}

// Batch the sleepers, tactile pavers, mullions and other repeated steelwork.
function workshop(parent) {
  const bins = [[],[]];
  const box = (color,x,y,z,w,h,d,emissive=false) =>
    bins[Number(emissive)].push({color,x,y,z,w,h,d});
  box.finish = () => {
    const transform = new T.Matrix4();
    const tint = new T.Color();
    bins.forEach((parts,i)=>{
      if (!parts.length) return;
      const material = i ? flat(0xffffff) : new T.MeshPhongMaterial({shininess:34,specular:0x3c414d});
      const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, parts.length);
      parts.forEach(({color,x,y,z,w,h,d},j)=>{
        transform.makeScale(w,h,d).setPosition(x,y,z);
        mesh.setMatrixAt(j,transform);
        mesh.setColorAt(j,tint.setHex(color));
      });
      parent.add(mesh);
    });
  };
  return box;
}

function panel(root,x,y,z,w,h,draw) {
  const c = document.createElement('canvas');
  c.width=768;c.height=Math.round(768*h/w);
  const g=c.getContext('2d');
  draw(g,c.width,c.height);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return add(root,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}),x,y,z);
}

function platform(group) {
  const box=workshop(group);
  const chrome=0x98a0a5, charcoal=0x20232b, yellow=0xffc823;
  box(0x141721,2,-2.32,0,12,.42,4.65);
  box(0x323438,2,-2.11,0,11.98,.12,4.58);
  for (let i=0;i<26;i++) {
    box(0x292b31,-3.8+i*.455,-2.02,-.38,.21,.11,2.41);
    for (const z of [-1.15,.47]) box(0x747679,-3.8+i*.455,-1.96,z,.23,.05,.22);
  }
  for (const z of [-1.15,.47]) box(chrome,2,-1.9,z,12,.12,.13);
  box(0x32343b,2,-1.94,1.65,12,.5,1.35);
  box(0x11141d,2,-2.03,2.336,11.99,.11,.025);
  box(0xffc62b,2,-1.85,2.348,11.95,.024,.01,true);
  for(let i=0;i<24;i++){
    box(i%3?0x858486:0x74777a,-3.75+i*.5,-1.65,1.69,.49,.1,1.25);
    box(yellow,-3.75+i*.5,-1.58,1.29,.492,.05,.25);
    for(let j=0;j<5;j++) for(const z of [1.233,1.34]){
      box(0xd29d21,-3.94+i*.5+j*.096,-1.545,z,.05,.024,.055);
    }
  }
  for(let i=0;i<8;i++) {
    const x=-3.8+i*1.64;
    box(0x272c33,x,.2,-2.09,.16,4.6,.18);
    box(chrome,x,2.37,-.78,.13,.1,2.79);
    box(0x303847,x,2.42,.49,.19,.15,.16);
    box(0xffedce,x,2.29,-.04,.08,.055,1.06,true);
  }
  for(const z of [-2.22,-1.8,-1.15,.4]) box(charcoal,2,2.48,z,12,.12,.09);
  box(0x333941,2,2.72,-.89,12,.10,2.94);
  for(let i=0;i<13;i++)box(0x757985,2,2.81,-2.26+i*.224,12,.08,.054);
  box(0xffb300,2,2.72,.6,12,.071,.06,true);
  for (const x of [-3.17,-.71]) box(0x191b1e,x,2.32,.75,.05,.92,.05);
  box(0x161823,-1.94,2.005,.81,3.13,.525,.17);
  panel(group,-1.94,2.005,.902,3.07,.461,(g,w,h)=>{
    g.fillStyle='#101115';g.fillRect(0,0,w,h);
    g.fillStyle='#ffd32b';g.fillRect(0,0,133,h);
    g.fillStyle='#101115';g.font='900 90px Arial';g.fillText('G',31,h*.78);
    g.fillStyle='#fffdf5';g.font='bold 64px Arial';g.fillText('Night Line',166,h*.68);
    g.fillStyle='#a4a5ad';g.font='32px Arial';g.fillText('EXP',507,h*.63);
    g.fillStyle='#ffd32b';g.font='bold 78px Arial';g.fillText('→',646,h*.71);
  });
  box.finish();
}

function express(group) {
  const box=workshop(group);
  const zinc=0xb8bdc1, carbon=0x191b23, amber=0xffbc10;
  const shell=new T.Shape();
  shell.moveTo(-3.33,-1.29);shell.lineTo(7.42,-1.29);shell.lineTo(7.42,1.56);
  shell.lineTo(-2.96,1.56);shell.quadraticCurveTo(-3.51,1.56,-3.51,.97);
  shell.lineTo(-3.51,-1.06);shell.quadraticCurveTo(-3.51,-1.29,-3.33,-1.29);
  add(group,new T.ExtrudeGeometry(shell,{depth:1.57,bevelSize:.085,bevelThickness:.08,bevelSegments:5}),
    new T.MeshPhongMaterial({color:zinc,specular:0xc7d1dc,shininess:27}),0,0,-.93);
  box(carbon,2,-1.47,-.16,10.48,.29,1.73);
  for (let i=0;i<5;i++){
    const x=-2.95+i*2.22;
    box(0x616771,x+.39,1.685,-.18,1.47,.105,1.24);
    for (let j=0;j<6;j++)box(0x262937,x-.17+j*.152,1.75,-.18,.08,.05,.84);
    for(const z of [-1.12,.53]){
      const wheel = add(group,new T.CylinderGeometry(.29,.29,.14,20),
        new T.MeshPhongMaterial({color:0x343642}),x,-1.55,z);
      wheel.rotation.x=pi/2;
    }
  }
  const nose=panel(group,-3.60,.43,-.145,1.58,1.53,(g,w,h)=>{
    const grd=g.createLinearGradient(0,0,w,h);
    grd.addColorStop(0,'#606a79');grd.addColorStop(.55,'#151822');grd.addColorStop(.56,'#232d3a');grd.addColorStop(1,'#100e12');
    g.fillStyle=grd;g.fillRect(0,0,w,h);
    g.fillStyle='#05070c';g.fillRect(w*.46,0,33,h);
    g.fillStyle='#fdb72a';g.font='900 101px Consolas';g.fillText('01  EXP',w*.2,h*.19);
    g.strokeStyle='#15151a';g.lineWidth=18;
    for(const x of [20,w*.55]){
      g.beginPath();g.moveTo(x,h*.9);g.lineTo(x+243,h*.63);g.stroke();
    }
  });
  nose.rotation.y=-pi/2;
  for(const z of [-.71,.38]){
    box(carbon,-3.602,-.69,z,.055,.37,.42);
    box(0xffedb7,-3.64,-.65,z,.02,.17,.31,true);
    box(0xee2c29,-3.64,-.83,z,.02,.043,.31,true);
  }
  box(0x232129,1.96,.45,.737,10.85,1.60,.04);
  box(amber,1.96,-.46,.754,10.84,.205,.04,true);
  box(carbon,1.96,-.62,.745,10.85,.061,.04);
  for(let i=0;i<4;i++) box(0x78818c,1.96,-.78-.113*i,.74,10.86,.058,.03);
  // Long amber windows, with alternating banks of seats and handrails.
  const windowStrip=panel(group,1.96,.46,.767,10.73,1.40,(g,w,h)=>{
    const sky=g.createLinearGradient(0,0,4,h);
    sky.addColorStop(0,'#a7844a');sky.addColorStop(.16,'#fff0bb');sky.addColorStop(.2,'#cab585');sky.addColorStop(.7,'#8e856e');sky.addColorStop(1,'#222931');
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    for (let i=0;i<32;i++) {
      const x=i*26;
      g.fillStyle='#365364';g.fillRect(x,72,23,33);
      g.fillStyle='#2b2b2c';g.fillRect(x+5,17,2,67);
      g.lineWidth=1.5;g.strokeStyle='#675141';g.beginPath();g.arc(x+19,32,4.5,0,pi*2);g.moveTo(x+19,28);g.lineTo(x+19,16);g.stroke();
      if (i%3===1||i%7===5) {
        g.fillStyle=i%2?'#43382e':'#1f2a36';g.beginPath();
        g.arc(x+14,53,8,0,pi*2);g.fill();g.fillRect(x+3,60,23,35);
      }
      g.fillStyle='#ffffff22';g.beginPath();g.moveTo(x,0);g.lineTo(x+11,0);g.lineTo(x+59,h);g.lineTo(x+48,h);g.fill();
    }
  });
  windowStrip.material.color.setScalar(.84);
  for(let i=0;i<9;i++){
    const x=-3.32+i*1.27;
    box(carbon,x,.45,.775,.127,1.59,.09);
    box(zinc,x,-.87,.78,.065,.94,.07);
    box(zinc,x,1.33,.78,.06,.54,.08);
    box(carbon,x+.062,.033,.82,.017,2.67,.014);
  }
  box.finish();
}

function billboard(parent,item) {
  const root=new T.Group();
  root.userData.pick=item.index;
  const box=workshop(root);
  box(0x10131a,0,0,0,1.946,2.86,.114);
  box(0xfdd04b,0,0,.06,1.864,2.754,.021,true);
  box(0x0d0f14,0,0,.076,1.825,2.715,.018);
  box.finish();
  const print=add(root,new T.PlaneGeometry(1.76,2.64),new T.MeshBasicMaterial({map:item.map}),0,0,.09);
  parent.add(root);
  return {root,print};
}

export function createScene({scene,items}) {
  const line=new T.Group(), train=new T.Group();
  scene.add(line);line.add(train);
  platform(line);express(train);
  const key=new T.DirectionalLight(0xfff4da,2.1);
  key.position.set(-6,7,4);
  const rim=new T.DirectionalLight(0x97c9ff,2.6);
  rim.position.set(6,2,-3);
  scene.add(key,rim,new T.HemisphereLight(0xf4f4ff,0x645344,1.25));
  const boards=items.map(i=>billboard(train,i));
  return ({aspect,x,y,time=0,cursor,active,hover,reduced})=>{
    if(reduced){time=x=y=0;cursor=active;}
    const scale=Math.min(.775,aspect*.516);
    line.scale.setScalar(scale);
    line.rotation.set(.145-y*.062,.55+x*.133,.035-x*.014,'YXZ');
    line.position.set(-aspect*.32-.12*x,.10+.054*Math.sin(time*.92)-.07*y,-.48);
    key.position.x=-6+x*5;
    const n=items.length, slip=Math.sin(pi*cursor)**2;
    train.position.x=.05-.16*slip;
    train.position.y=.026*Math.sin(pi*cursor*2);
    boards.forEach(({root,print},i)=>{
      // The wrap happens behind the cab, outside the sliding display track.
      const q=T.MathUtils.euclideanModulo(i-cursor+1.5,n)-1.5;
      const power=Math.max(0,1-Math.abs(q))**2;
      const flank=1-T.MathUtils.smoothstep(Math.abs(q),1,1.44);
      root.visible=flank>.001;
      root.position.set(.04+q*2.79,.07+.04*power,.95+.69*power+(i===hover ? .088:0));
      root.scale.setScalar((.79+.435*power)*flank);
      root.rotation.y=-.13*power;
      print.material.color.setScalar(i===hover?1:.72+.28*power);
    });
  };
}

export function environment({scene}) {
  // A tunnel traced in perspective. The repeated amber and zinc lights
  // advance past the viewer with the scroll position.
  const lines=new T.Group();
  scene.add(lines);
  const frame=new T.Shape();
  frame.moveTo(-6,-3);frame.lineTo(-6,1);
  frame.bezierCurveTo(-6,5,6,5,6,1);frame.lineTo(6,-3);
  const outline=frame.getPoints(42);
  const steel=new T.LineBasicMaterial({color:0xa7bfcc,transparent:true,opacity:.16,depthWrite:false});
  const ribs=new T.Group(), segments=[];
  for(let i=0;i<13;i++){
    for(let j=1;j<outline.length;j++)for(const p of [outline[j-1],outline[j]])segments.push(p.x,p.y,6-3*i);
  }
  const arches=new T.BufferGeometry();
  arches.setAttribute('position',new T.Float32BufferAttribute(segments,3));
  ribs.add(new T.LineSegments(arches,steel));
  lines.add(ribs);
  const stripe=(color,opacity)=>new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false});
  const rail=stripe(0x87939f,.23), gold=stripe(0xffba34,.35);
  const strip=new T.BoxGeometry(1,1,42);
  for(const [mat,sizes] of [
    [gold,[[5.88,.1,.092,.14],[3.5,-2.86,.08,.082]]],
    [rail,[[5.88,.43,.11,.042],[4.71,2.4,.21,.05],[2.2,-2.92,.05,.11],[4.2,-2.9,.16,.1]]],
  ]){
    const mesh=new T.InstancedMesh(strip,mat,sizes.length*2);
    sizes.forEach(([x,y,w,h],i)=>{
      for(let j=0;j<2;j++)mesh.setMatrixAt(i*2+j,new T.Matrix4().makeScale(w,h,1).setPosition(j===0?-x:x,y,-15));
    });
    lines.add(mesh);
  }
  const lanterns=new T.InstancedMesh(new T.BoxGeometry(.19,.15,1.35),stripe(0xffe8a8,.36),26);
  ribs.add(lanterns);
  const m=new T.Matrix4();
  for(let i=0;i<26;i++)lanterns.setMatrixAt(i,m.makeTranslation(i%2?-5.36:5.36,1.97,6-3*Math.floor(i/2)));
  return ({aspect,x,y,scroll,time=0,reduced})=>{
    if(reduced){time=x=y=scroll=0;}
    lines.position.set(1.39*aspect+x*.4,.21+y*.25,-.75);
    lines.rotation.set(.104,-.28+x*.04,-.19+.044*y);
    ribs.position.z=T.MathUtils.euclideanModulo(scroll*2.4+time*.42,3);
  };
}
