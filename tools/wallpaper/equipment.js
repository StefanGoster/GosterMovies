// Original miniature hardware, in centimetres. The cast grip sections,
// dial faces and perforated speaker mesh are geometry or procedural print.
// There are no remote models, invented game covers or media downloads.
import * as T from './vendor/three.module.js';
import {RoundedBoxGeometry} from './rounded.js';
import {mergeGeometries} from './geometry.js';

const pi=Math.PI,tau=pi*2;
const coat=(color,roughness=.39,metalness=.09,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra});
function mesh(p,g,m,x=0,y=0,z=0){
  const a=g?new T.Mesh(g,m):new T.Group();
  if(g){a.castShadow=true;a.receiveShadow=true;}
  a.position.set(x,y,z);p.add(a);return a;
}
const block=(p,x,y,z,w,h,d,r,m)=>mesh(p,r?new RoundedBoxGeometry(w,h,d,3,r):new T.BoxGeometry(w,h,d),m,x,y,z);
const coin=(p,x,y,z,r,d,m,n=48)=>{
  const a=mesh(p,new T.CylinderGeometry(r,r,d,n),m,x,y,z);
  a.rotation.x=pi/2;return a;
};
const rim=(p,x,y,z,r,s,m,n=52)=>mesh(p,new T.TorusGeometry(r,s,8,n),m,x,y,z);
const wire=(p,points,r,m)=>mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a))),24,r,9),m);
function print(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d');draw(ctx);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map;
}
function batch(parent){
  // Collapse all fixed parts by finish. Each moving component keeps a
  // local pivot. An entire radio needs only a handful of draw calls.
  const groups=new Map();
  parent.updateMatrixWorld(true);
  parent.traverse(n=>{
    if(!n.isMesh)return;
    const tri=n.geometry.index?n.geometry.toNonIndexed():n.geometry.clone();
    tri.applyMatrix4(n.matrixWorld);
    if(!groups.has(n.material))groups.set(n.material,[]);
    groups.get(n.material).push(tri);n.geometry.dispose();
  });
  parent.clear();
  for(const [m,list]of groups){
    const g=mergeGeometries(list);
    mesh(parent,g,m);
    for(const temp of list)temp.dispose();
  }
}
function relief(p,points,z,d,bevel,m){
  const shape=new T.Shape();
  points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));
  shape.closePath();
  return mesh(p,new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:true,bevelSize:bevel,
    bevelThickness:bevel,bevelSegments:5}),m,0,0,z);
}

// A moulded twin-stick controller. Cross-sections describe the flare
// from each shoulder through the collar to the end of the grip.
function shell(p,sign,body){
  const path=[
    [-5.12,6.34,6.38,-1.36,.03],[-5.02,5.91,6.96,-1.33,.53],
    [-4.51,5.51,7.54,-1.16,.98],[-3.48,5.02,7.83,-.79,1.32],
    [-2.38,4.4,7.82,-.56,1.56],[-1.35,3.96,7.68,-.283,1.62],
    [-.45,3.61,7.52,-.071,1.668],[.61,3.33,7.26,.014,1.69],
    [1.76,3.08,6.96,.055,1.691],[2.78,2.8,6.56,.04,1.594],
    [3.56,2.56,6.15,-.04,1.462],[4.01,2.85,5.64,-.13,1.32],
    [4.29,3.37,5.12,-.16,1.02],[4.42,4.18,4.23,-.21,.061]];
  const steps=67,n=54,position=[],index=[],uv=[];
  const ease=x=>Math.sign(x)*Math.pow(Math.abs(x),.68);
  for(let j=0;j<=steps;j++){
    const t=(j/steps)*(path.length-1),i=Math.min(path.length-2,Math.floor(t)),k=t-i;
    const [y,L,R,zc,d]=path[i].map((b,h)=>{
      const a=path[Math.max(0,i-1)][h],c=path[i+1][h],d=path[Math.min(path.length-1,i+2)][h];
      return b+.5*k*((c-a)+k*(2*a-5*b+4*c-d+k*(3*(b-c)+d-a)));
    });
    for(let l=0;l<n;l++){
      const a=l*tau/n;
      position.push(sign*((R+L)*.5+.5*(R-L)*ease(Math.cos(a))),y,zc+d*ease(Math.sin(a)));
      uv.push(l/n,j/steps);
      if(j){
        const b=(j-1)*n+l,c=(j-1)*n+(l+1)%n;
        if(sign===1)index.push(b,b+n,c,c,b+n,c+n);
        else index.push(b,c,b+n,c,c+n,b+n);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
  mesh(p,g,body);
}
export function controller(){
  const p=new T.Group();
  const pearl=coat('#dddcd6',.295,.08),clay=coat('#b6b6b3',.22,.1),ink=coat('#17171b',.51,.09);
  const button=coat('#ccc9c5',.206,.097),well=coat('#090a0c',.358,.085),boot=coat('#303035',.67,.06);
  const light=coat('#74391d',.22,.45,{emissive:'#ffa854',emissiveIntensity:.035});
  const mark=coat('#353537',.37,.19);
  block(p,0,1.324,-.06,9.018,5.33,2.71,1.19,ink);
  // Small smoked display cradle. Its rear rest carries the shoulders
  // while the flared grips touch the shelf at the two forward feet.
  // The case back lies at z = -1.415 cm. At the resting pitch the
  // base underside shares the grip seam's minimum y of -5.36573 cm.
  block(p,0,-2.184,-1.765,6.307,5.12,.70,.256,well);
  block(p,0,-4.67835,-2.456,8.321,.367,3.83,.166,ink).rotation.x=.287;
  block(p,0,-4.965,-.673,6.331,.111,.181,.05,mark).rotation.x=.287;
  relief(p,[[-3.18,3.56],[-3.69,-.62],[-2.74,-2.04],[-1.65,-2.17],[-.83,-1.96],[.83,-1.96],[1.65,-2.17],[2.74,-2.04],[3.69,-.62],[3.18,3.56]],.71,.535,.294,ink);
  for(const s of [-1,1]){
    shell(p,s,pearl);
    block(p,s*4.7,4.094,.384,2.43,.658,1.551,.306,well).rotation.z=-s*.128;
    block(p,s*4.72,4.029,-1.286,2.391,.977,1.707,.42,ink).rotation.z=-s*.119;
    // The black seam turns away from the touch surface into each handle.
    wire(p,[[s*6.4,-5.02,-1.86],[s*7.64,-4.18,-1.33],[s*7.84,-2.68,-.79],
      [s*7.49,-.3,-.142],[s*7,1.67,.06],[s*6.41,3.07,.088],[s*5.88,3.922,.24]],.032,boot);
    const x=1.951*s,y=-.916;
    coin(p,x,y,1.344,1.34,.356,ink);
    rim(p,x,y,1.549,1.068,.132,well);
    coin(p,x,y,1.659,.976,.213,boot);coin(p,x,y,1.811,.635,.514,well);
    block(p,s*3.351,2.854,1.686,.308,.775,.164,.122,well).rotation.z=.22*s;
    block(p,s*3.351,2.854,1.772,.224,.677,.164,.109,clay).rotation.z=.22*s;
    wire(p,[[s*3.082,3.891,1.702],[s*2.855,3.016,1.706],[s*2.452,1.706,1.698],[s*2.222,1.329,1.708]],.058,light);
  }
  // Touch panel sits inside a narrow pair of warm light pipes.
  for(const [z,s,m]of [[1.414,.19,well],[1.52,.122,light],[1.647,.108,pearl]]){
    relief(p,[[-3.033,3.97],[-2.423,1.649],[-2.156,1.397],[2.156,1.397],[2.423,1.649],[3.033,3.97],
      [2.895,4.086],[-2.895,4.086]],z,.088,s,m);
  }
  // Steering cross, each key mounted separately in its own bezel.
  const key=[[-.193,.284],[-.337,.479],[-.337,1.143],[.337,1.143],[.337,.479],[.193,.284]];
  for(let i=0;i<4;i++){
    const a=i*pi/2;
    const arm=mesh(p,null,null,-5.108,1.318,1.695);arm.rotation.z=a;
    relief(arm,key,-.094,.106,.106,well);
    relief(arm,key,.034,.121,.060,button);
    relief(arm,[[0,.987],[-.114,.83],[.114,.83]],.218,.007,.007,mark);
    const x=5.108+Math.cos(a)*1.02,y=1.318+Math.sin(a)*1.02;
    coin(p,x,y,1.607,.549,.282,ink);
    coin(p,x,y,1.826,.481,.324,button);
    rim(p,x,y,1.98,.426,.04,clay);
    const z=1.995;
    if(i===0)rim(p,x,y,z,.241,.03,mark);
    else if(i===3){
      for(const r of [-1,1])block(p,x,y,z,.064,.679,.029,.011,mark).rotation.z=r*pi/4;
    }else{
      const count=i===1?3:4,r=.328;
      for(let j=0;j<count;j++){
        const t=(j+.5)*tau/count+(i===1?0:pi/4);
        const h=r*Math.cos(pi/count);
        block(p,x+h*Math.sin(t),y+h*Math.cos(t),z,2*r*Math.sin(pi/count)+.038,.063,.029,.011,mark).rotation.z=-t;
      }
    }
  }
  for(let j=0;j<3;j++)for(let i=j-5;i<=5-j;i++)coin(p,i*.157,.965-.176*j,1.556,.039,.032,well,10);
  block(p,0,-.85,1.551,.876,.288,.124,.103,boot);
  block(p,0,-.861,1.625,.52,.044,.022,.01,light);
  coin(p,0,-.057,1.561,.308,.139,well);
  rim(p,0,-.057,1.627,.224,.029,clay);
  batch(p);
  const sticks=[-1,1].map(s=>{
    const stick=mesh(p,null,null,1.951*s,-.916,1.981);
    coin(stick,0,0,.173,.859,.268,well);
    coin(stick,0,0,.316,.722,.043,boot);
    rim(stick,0,0,.34,.758,.122,ink,56);
    for(let i=0;i<4;i++)rim(stick,0,0,.336,.704-.086*i,.011,ink,48);
    return stick;
  });
  p.userData.animate=(clock,level)=>{
    light.emissiveIntensity=.025+level*(1.76+.63*Math.cos(8*clock));
    sticks[0].rotation.set(0,level*Math.sin(clock*5)*.18,0);
    sticks[1].rotation.set(level*Math.cos(clock*4)*.14,0,0);
  };
  return p;
}

// Two 16 cm woofers, 5 cm tweeters and a central tape transport within a
// 56.4 by 32.5 by 16.2 cm envelope, following the RX-5600 proportions.
export function radio(){
  const p=new T.Group();
  const black=coat('#161517',.34,.24),charcoal=coat('#35332f',.47,.17),paper=coat('#efdbb1',.51,.06);
  const silver=coat('#b8b5ac',.291,.556),chrome=coat('#d5ccc0',.245,.81),obsidian=coat('#090808',.596,.17);
  const aluminium=coat('#f6ede0',.37,.41),orange=coat('#eb692c',.25,.44);
  const texture=print(1024,192,c=>{
    c.fillStyle='#151719';c.fillRect(0,0,1024,192);
    c.fillStyle='#ffdfb6';c.font='20px Bahnschrift, sans-serif';
    for(let i=0;i<4;i++){
      const y=12+i*45;
      c.fillStyle=i===0?'#ffc777':'#d3cfc6';
      c.fillText(['FM','MW','SW1','SW2'][i],18,y+16);
      for(let j=0;j<=100;j++){
        const x=84+8.33*j;
        c.fillRect(x,y+19,1.4,j%5?6:13);
        if(j%10===0)c.fillText(String([88+j*.2,530+j*11,4+j*.1,14+j*.1][i]),x-9,y+15);
      }
      c.fillText(i===1?'kHz':'MHz',955,y+18);
    }
    const g=c.createLinearGradient(0,0,0,192);
    g.addColorStop(0,'#ffffef33');g.addColorStop(.63,'#ffffef00');g.addColorStop(1,'#04030399');
    c.fillStyle=g;c.fillRect(0,0,1024,192);
  });
  const scale=coat('#eee9de',.25,.09,{map:texture,emissiveMap:texture,emissive:'#ffb56b',emissiveIntensity:.38});
  const perforated=print(256,256,c=>{
    c.fillStyle='#262321';c.fillRect(0,0,256,256);
    for(let j=0;j<32;j++)for(let i=-1;i<32;i++){
      const x=i*8+(j%2?4:0),y=j*8;
      c.fillStyle='#020304';c.beginPath();c.arc(x,y,3.04,0,tau);c.fill();
      c.strokeStyle='#82776d';c.lineWidth=.77;c.beginPath();c.arc(x,y,3.156,.16,2.33);c.stroke();
    }
  });
  const grille=coat('#ddcfc1',.59,.49,{map:perforated,bumpMap:perforated,bumpScale:.074});
  block(p,0,-1.3,-.86,56.18,27.24,14.1,1.016,charcoal);
  block(p,0,-1.317,4.939,56.4,27.34,3.226,.55,black);
  block(p,0,-1.27,6.391,56.36,27.258,.618,.24,silver);
  block(p,0,-1.19,6.708,55.32,26.17,.128,.062,aluminium);
  for(const s of [-1,1]){
    block(p,20.7*s,-15.29,-.64,7.73,.87,10.08,.32,black);
    block(p,s*23.5,13.161,-2.42,1.077,5.772,3.092,.404,chrome);
    block(p,s*23.49,12.2,-2.42,1.769,1.021,3.408,.28,black);
    block(p,s*27.13,-1.13,6.93,.207,24.389,.211,.08,chrome);
    for(const y of [-13.32,10.11])for(const x of [8.16,26.31])coin(p,x*s,y,6.8,.138,.097,black,14);
    const x=s*17.493;
    const y=-4.58;
    coin(p,x,y,6.93,9.32,.42,black,80);
    coin(p,x,y,7.19,8.787,.409,chrome,80);
    coin(p,x,y,7.46,8.47,.376,black,80);
    rim(p,x,y,7.68,8.022,.303,charcoal,80);
    coin(p,x,y,7.673,7.66,.12,grille,80);
    rim(p,x,y,7.814,7.292,.102,obsidian,80);
    coin(p,x,y,7.796,4.021,.115,obsidian,60);
    rim(p,x,y,7.898,3.503,.175,black);
    coin(p,x,y,7.895,3.166,.12,grille);
    coin(p,x,y,8.012,1.03,.148,silver);
    // Recessed tweeters on the two sides of the glass tuning dial.
    const tx=23.61*s;
    for(const [i,[r,m]] of [[3.1,black],[2.81,chrome],[2.562,grille],[.93,black],[.686,silver]].entries())
      coin(p,tx,7.85,6.857+i*.181,r,.244,m);
    for(let i=0;i<6;i++){
      block(p,s*(7.44+1.89*i),3.92,7.043,1.411,.397,.517,.101,i===0?orange:black);
      block(p,s*(7.44+1.89*i),4.39,6.893,1.19,.118,.228,.04,charcoal);
    }
    for(let i=0;i<3;i++){
      const shift=6.8+i*2.508;
      const a=coin(p,s*shift,12.067,4.135,1.011,1.873,black,32);a.rotation.x=0;
      const b=coin(p,s*shift,13.134,4.135,.942,.567,silver,32);b.rotation.x=0;
      block(p,s*shift,13.432,4.779,.095,.084,.471,.021,black);
    }
    // Precise LED meter slots. No drawn waveform or playing status.
    block(p,s*2.946,3.859,6.968,5.47,1.81,.359,.113,black);
    for(let i=0;i<9;i++)block(p,s*2.946-2.14+i*.537,3.853,7.167,.346,.663,.091,.037,i>6?orange:paper);
  }
  block(p,0,15.371,-2.438,47.959,1.673,3.099,.58,black);
  block(p,0,15.771,-.963,45.8,.292,.16,.054,chrome);
  block(p,0,7.938,6.871,39.334,6.173,.411,.19,black);
  mesh(p,new T.PlaneGeometry(38.182,5.402),scale,0,7.917,7.097);
  block(p,7.463,7.879,7.169,.117,5.093,.05,.016,orange);
  block(p,0,-4.051,6.973,14.82,12.986,.309,.137,black);
  block(p,0,-4.134,7.201,14.035,12.093,.29,.141,silver);
  block(p,0,-3.771,7.398,12.217,7.386,.272,.094,black);
  block(p,0,-3.741,7.563,11.32,6.76,.128,.084,charcoal);
  block(p,0,-3.273,7.713,9.44,4.655,.131,.059,obsidian);
  block(p,0,-1.376,7.795,9.28,.381,.159,.045,orange);
  block(p,0,-8.605,7.511,8.103,.258,.118,.034,black);
  for(const s of [-1,1]){
    coin(p,s*2.73,-3.479,7.84,1.119,.165,paper);
    coin(p,s*2.73,-3.479,7.966,.561,.165,black);
  }
  block(p,0,-12.114,6.931,14.228,2.311,.383,.15,black);
  for(let i=-3;i<=3;i++)block(p,i*1.906,-12.113,7.42,1.802,1.615,1.022,.118,i===-3?orange:silver);
  batch(p);
  const needles=[-1,1].map(s=>{
    const pivot=mesh(p,null,null,s*2.946,3.147,7.32);
    block(pivot,0,.646,0,.117,1.3,.064,.029,black);return pivot;
  });
  p.userData.animate=(time,level)=>{
    needles.forEach((o,i)=>o.rotation.z=.63-level*(.93+.38*Math.sin(time*8.81+i)+.18*Math.sin(time*31.8-i)));
    scale.emissiveIntensity=.33+level*.896;
  };
  return p;
}

// The CC0 projector already has a real film path. Preserve the bearings,
// winding direction and flange clearance at the two measured spindle axes.
export function refineProjector(asset){
  const alloy=coat('#afa597',.291,.641),edge=coat('#cab69d',.239,.77),pin=coat('#262422',.312,.28);
  const reels=[];
  asset.traverse(o=>{
    if(o.isMesh&&/spool_(takeup|feed)$/.test(o.name))reels.push(o);
  });
  for(const wheel of reels){
    wheel.material=alloy;
    const supply=wheel.name.endsWith('feed'),r=supply?.0869:.0844;
    const face=mesh(wheel,null,null,supply?-.00332:-.00636,0,0);
    face.rotation.y=-pi/2;
    rim(face,0,0,.00015,r,.00133,edge,70);
    rim(face,0,0,.00021,r-.00421,.00058,pin,62);
    coin(face,0,0,.001,.0145,.0027,edge);
    coin(face,0,0,.00279,.0098,.0021,pin);
    coin(face,0,0,.00432,.0069,.00181,edge);
    block(face,0,0,.00525,.00916,.00141,.00064,.00021,pin).rotation.z=pi*.26;
  }
  const lamp=coat('#9f6236',.204,.39,{emissive:'#ffb570',emissiveIntensity:.089});
  const indicator=coin(asset,-.1006,.0751,-.004,.00442,.00336,lamp,24);
  indicator.rotation.set(0,-pi/2,0);
  asset.userData.animate=(clock,level)=>{lamp.emissiveIntensity=.09+level*(.919+.127*Math.sin(22*clock));};
  return asset;
}
