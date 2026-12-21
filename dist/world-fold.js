// The paper loop follows a trefoil. Pleated sections alternate between a
// mountain fold and a valley fold, with creases that travel around the knot.
import * as T from './vendor/three.module.js';

const tau=2*Math.PI;
const {clamp,euclideanModulo:wrap,smoothstep:step}=T.MathUtils;

function laminatedPaper() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const c=canvas.getContext('2d');
  const g=c.createLinearGradient(0,0,256,0);
  [[0,'#baa290'],[.04,'#f8f0e8'],[.06,'#fff'],[.7,'#f9f2ea'],[.96,'#f9f1e8'],[1,'#b8afa6']]
    .forEach(([p,col])=>g.addColorStop(p,col));
  c.fillStyle=g;c.fillRect(0,0,256,256);
  for(let j=0;j<4096;j++){
    const v=187*(j+131);
    c.fillStyle=j%3===0?'#2c0e0d1b':'#fff9dc63';
    c.fillRect(v%256,(v*17.358)%256,2,1);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Build the whole hinged surface in one draw. The surface basis comes from
// the tangent of the knot and its projected normal, for periodic joints.
function ribbon(scene) {
  const steps=96,faces=4;
  const geo=new T.BufferGeometry();
  const p=new T.BufferAttribute(new Float32Array(steps*faces*4*3),3).setUsage(T.DynamicDrawUsage);
  const color=[],uv=[],idx=[];
  const colors=[0xfff3db,0xe76432,0xff3b18,0xad271e,0xf0b78c,0xffe5bd].map(n=>new T.Color(n));
  for(let i=0;i<steps;i++){
    for(let j=0;j<faces;j++){
      const n=(faces*i+j)*4;
      const bright=colors[[0,2,2,0][j]];
      const shade=colors[[4,3,3,1][j]];
      const shadeFactor=i%2===0 ? .85:1;
      for(let k=0;k<4;k++){
        const side=k===0||k===3;
        const base=bright.clone().lerp(shade,(side!==!!(i%2)) ? .92:.12).multiplyScalar(shadeFactor);
        color.push(base.r,base.g,base.b);
      }
      uv.push(0,0,1,0,1,1,0,1);
      idx.push(n,n+1,n+2,n,n+2,n+3);
    }
  }
  geo.setIndex(idx);geo.setAttribute('position',p);
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const surface=new T.Mesh(geo,new T.MeshPhongMaterial({
    map:laminatedPaper(),vertexColors:true,side:T.DoubleSide,flatShading:true,
    shininess:15,specular:0x372d27,
  }));
  surface.frustumCulled=false;
  scene.add(surface);
  const frames=Array.from({length:steps},()=>Array.from({length:faces},()=>new T.Vector3()));
  const origin=new T.Vector3(), tangent=new T.Vector3(), cross=new T.Vector3(), fold=new T.Vector3();
  const near=new T.Vector3(),far=new T.Vector3();
  function point(a,out,w,h,flex) {
    const z=-2.41+1.71*Math.sin(3*a);
    const d=1-z/9;
    const u=w*(Math.sin(a)+2*Math.sin(2*a));
    const v=h*(-Math.cos(a)+2*Math.cos(2*a)-.48);
    return out.set(d*(u+.12*flex*Math.cos(3*a)),d*(v+.24*flex*Math.sin(2*a)),z);
  }
  return (room,cursor,x,y,time)=>{
    const w=.74+.61*room,h=.656;
    const spin=cursor*tau/16+.055*Math.sin(.62*time)+.036*x;
    const flex=Math.sin(cursor*tau+.31*time)*.72;
    surface.rotation.set(-.034*y,.086*x,.075*Math.sin(.47*time)-.05*x);
    for(let i=0;i<steps;i++){
      const a=i*tau/steps+spin;
      point(a,origin,w,h,flex);
      tangent.subVectors(point(a+.001,far,w,h,flex),point(a-.001,near,w,h,flex)).normalize();
      cross.set(-tangent.y,tangent.x,0).normalize();
      fold.crossVectors(tangent,cross).normalize();
      const turn=a*3+.67*flex+.15*time;
      const size=(i%2 ? .53:.84)*(1+.14*Math.cos(6*a+cursor*tau));
      for(let j=0;j<faces;j++){
        const phi=tau*j/faces+turn;
        frames[i][j].copy(origin).addScaledVector(cross,Math.cos(phi)*size).addScaledVector(fold,Math.sin(phi)*size*.76);
      }
    }
    for(let i=0;i<steps;i++){
      const head=frames[i],tail=frames[(i+1)%steps];
      for(let j=0;j<faces;j++){
        const k=(j+1)%faces, n=(i*faces+j)*4;
        p.setXYZ(n,head[j].x,head[j].y,head[j].z);
        p.setXYZ(n+1,tail[j].x,tail[j].y,tail[j].z);
        p.setXYZ(n+2,tail[k].x,tail[k].y,tail[k].z);
        p.setXYZ(n+3,head[k].x,head[k].y,head[k].z);
      }
    }
    p.needsUpdate=true;
  };
}

function jacket(scene,item) {
  const outer=new T.Group();
  outer.userData.pick=item.index;
  scene.add(outer);
  const creases=8;
  const card=new T.PlaneGeometry(2,3,creases,1);
  const border=new T.PlaneGeometry(2.11,3.14,creases,1);
  const paper=new T.Mesh(border,new T.MeshBasicMaterial({color:0xffeed6,side:T.DoubleSide}));
  const face=new T.Mesh(card,new T.MeshBasicMaterial({map:item.map,side:T.DoubleSide,vertexColors:true}));
  const colors=new T.BufferAttribute(new Float32Array(6*(creases+1)),3);
  card.setAttribute('color',colors);
  paper.position.z=-.012;
  outer.add(paper,face);
  function crease(turn,bright){
    let u=0,d=0;
    const pos=card.attributes.position,bg=border.attributes.position;
    for(let i=0;i<=creases;i++){
      const a=(i%2===0?1:-1)*turn;
      const shade=bright*(1-Math.abs(turn)*(.24+(i%2===0 ? .18:-.02)));
      for(const k of [i,i+creases+1]){
        pos.setXYZ(k,u-Math.cos(a),pos.getY(k),d);
        // Extend just the outer margin, keeping all interior creases exactly
        // registered. Scaling the backing would cut through a folded image.
        const margin=i===0?-.055:i===creases ? .055:0;
        bg.setXYZ(k,u-Math.cos(a)+margin*Math.cos(turn),bg.getY(k),d-Math.abs(margin)*Math.sin(turn));
        colors.setXYZ(k,shade,shade,shade);
      }
      u+=Math.cos(a)*2/creases;
      d+=Math.sin(a)*2/creases;
    }
    colors.needsUpdate=pos.needsUpdate=bg.needsUpdate=true;
  }
  return {outer,crease};
}

export function createScene({scene,items}) {
  const pleat=ribbon(scene);
  const prints=items.map(item=>jacket(scene,item));
  const key=new T.DirectionalLight(0xfff8f2,2.64);
  const bounce=new T.DirectionalLight(0xffac82,1.85);
  bounce.position.set(-4,-1,2);
  scene.add(key,bounce,new T.AmbientLight(0xffe4e0,.76));
  return ({cursor,x,y,active,hover,aspect,reduced,time=0})=>{
    if(reduced){cursor=active;time=x=y=0;}
    const room=clamp((aspect-1.10)/.7,0,1);
    pleat(room,cursor,x,y,time);
    key.position.set(3+x*5,5+y*3,4);
    prints.forEach(({outer,crease},i)=>{
      const offset=wrap(i-cursor+items.length/2,items.length)-items.length/2;
      const a=Math.abs(offset),d=Math.min(a,1),s=Math.sign(offset);
      const lit=i===hover;
      const frame=1-step(a,1.01,1.51);
      outer.visible=frame>.01;
      const spring=Math.sin(d*Math.PI);
      const spread=Math.sin(d*Math.PI/2);
      const open=step(d,0,1);
      const z=1.05-.89*open+.12*Math.cos(time*.93+i*1.2);
      const gap=1-z/9;
      const px=s*(2.00+1.27*room)*spread-x*.26;
      const py=.14*Math.sin(time*.79+offset*1.1)+.33*open*s-y*.16+.35*spring*s;
      outer.position.set(gap*px,gap*py,z+(lit ? .19:0));
      outer.scale.setScalar((1.09-.5*open)*frame*(lit?1.06:1));
      outer.rotation.set(-.078*y,-.32*s*open+.25*x+.18,-.19*s*open-.058*Math.sin(time*.55)+.05*x);
      const bend=.10+spring*.79+.048*Math.sin(time*1.2)+open*.16;
      crease(bend,lit?1:1-.18*open);
    });
  };
}

// Fold a single continuous strip past the edges of the viewport. Each ridge
// has its own depth so scrolling reveals a different set of triangular faces.
export function environment({scene}) {
  const wings=[-1,1].map(sign=>{
    const strokes=[],colors=[];
    const palette=[0x541623,0x8e2113,0xf95029,0x761b12,0x47111c].map(h=>new T.Color(h));
    function tri(a,b,c,key){
      strokes.push(...a,...b,...c);
      const col=palette[key%palette.length];
      for(const f of [.31,.95,.56])colors.push(f*col.r,f*col.g,f*col.b);
    }
    let left=[.1,-8,-3.42],right=[6,-8,-1];
    for(let i=1;i<=12;i++){
      const y=i*1.4-8;
      const elbow=[.75+.69*Math.sin(i*2.1),y+.31*Math.cos(i),i%2?-3:0];
      const edge=[6.4,y+.46*Math.sin(i),i%2?0:-1.8];
      tri(left,right,elbow,i);
      tri(right,edge,elbow,i+2);
      left=elbow;right=edge;
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(strokes,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const wing=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.54,
      side:T.DoubleSide,forceSinglePass:true,depthWrite:false}));
    scene.add(wing);
    return {wing,sign};
  });
  return ({aspect,x,y,scroll=0,reduced,time=0})=>{
    if(reduced)x=y=time=scroll=0;
    for(const {wing,sign} of wings){
      wing.scale.x=sign*aspect;
      wing.position.set(aspect*(sign*.36+.12*x),sign*(Math.sin(.5*scroll)*1.93+.57)+y*.28,-.34);
      wing.rotation.set(.035*y,-.08*x,.133*sign*Math.sin(time*.16)+.049*x);
    }
  };
}
