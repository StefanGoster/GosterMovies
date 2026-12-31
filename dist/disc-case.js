// A sleeve is a single edition. A scan is split once at its real fold lines.
// With no scan, keep the actual poster and use a plain index label and
// the catalogue facts. Never print a made-up release or publisher.
import * as T from './vendor/three.module.js';
import {sheet} from './set-art.js';
import {texture} from './studio-sets.js';

const tau=2*Math.PI,clamp=T.MathUtils.clamp;
function crop(ctx,image,x,y,w,h,center=.42){
  const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
  const scale=Math.max(w/width,h/height);
  ctx.drawImage(image,(width-w/scale)*.5,(height-h/scale)*center,w/scale,h/scale,x,y,w,h);
}
function gradient(c,from,to,...colors){
  const g=c.createLinearGradient(0,from,0,to);
  colors.forEach((ink,i)=>g.addColorStop(i/(colors.length-1),ink));return g;
}
function print(c,text,width,height,lines,x,y){
  const words=String(text||'').split(/\s+/);
  let row='';
  while(words.length&&lines>0){
    const next=row?row+' '+words[0]:words[0];
    if(row&&c.measureText(next).width>width){
      c.fillText(row+(lines===1?'…':''),x,y,width);row='';y+=height;lines--;continue;
    }
    row=next;words.shift();
  }
  if(row&&lines)c.fillText(row,x,y,width);
}
function printLogo(c,image,x,y,w,h) {
  const scale=Math.min(w/image.naturalWidth,h/image.naturalHeight);
  const a=image.naturalWidth*scale,b=image.naturalHeight*scale;
  c.drawImage(image,x+(w-a)*.5,y+(h-b)*.5,a,b);
}
function spine(item,image,index,warm,preview=false){
  const c=preview?sheet(82,672):sheet(164,1344);
  if(preview)c.scale(.5,.5);
  if(item.detailed||item.map?.userData.poster)crop(c,image,0,0,164,1344,.47);
  c.fillStyle=gradient(c,0,1344,'#191614ba','#141110dc','#0e0c0cc5');c.fillRect(0,0,164,1344);
  c.translate(82,672);c.rotate(Math.PI/2);c.textAlign='center';c.textBaseline='middle';
  if(item.logoArt)printLogo(c,item.logoArt,-555,-57,1110,114);
  else{
    c.fillStyle='#fff9ee';c.font='650 66px "Segoe UI",sans-serif';
    c.fillText(item.title,0,0,1160);
  }
  return c.canvas;
}
function reverse(item,image){
  const c=sheet(680,984);
  c.fillStyle='#191714';c.fillRect(0,0,680,984);
  if(item.store){
    if(image)printLogo(c,image,0,132,680,566);
    if(item.logoArt)printLogo(c,item.logoArt,88,686,504,160);
    else{
      c.fillStyle='#f8f2e6';c.textAlign='center';c.font='600 42px "Segoe UI",sans-serif';
      c.fillText(item.title,340,728,580);
    }
    return c.canvas;
  }
  c.fillStyle='#fff2da';c.font='48px Georgia';print(c,item.title,550,59,3,64,154);
  c.fillStyle='#dec092';c.font='600 23px "Segoe UI",sans-serif';
  c.fillText([item.year,...(item.genres||[]).slice(0,3)].filter(Boolean).join('   ·   '),64,340,546);
  c.fillStyle='#f1eade';c.font='25px "Segoe UI",sans-serif';print(c,item.description,550,37,12,64,431);
  return c.canvas;
}
function leaf(image,start,end,limit=1336){
  const width=image.naturalWidth||image.width,w=Math.round((end-start)*width),h=image.naturalHeight||image.height;
  const scale=Math.min(1,limit/h);
  const c=sheet(Math.round(w*scale),Math.round(h*scale));
  c.imageSmoothingQuality='high';
  c.drawImage(image,Math.round(start*width),0,w,h,0,0,c.canvas.width,c.canvas.height);
  return c.canvas;
}
export function cuts(image,span=.051,fine=false){
  const a=(1-span)/2;
  // Bindings stay sharp on a 4K panel. The closed case gets a small
  // jacket for the stand, not two full-height uploads for every slot.
  return {back:leaf(image,0,a,fine?1376:368),binding:leaf(image,a,1-a,1216),
    front:leaf(image,1-a,1,fine?1376:548)};
}
export function proof(item){
  const c=sheet(216,324);
  c.fillStyle='#221d18';c.fillRect(0,0,216,324);
  c.fillStyle='#fcf2e6';c.font='22px Georgia';print(c,item.title,174,26,6,21,115);
  return c.canvas;
}
function discPrint(){
  const c=sheet(768,768);
  const metallic=c.createConicGradient(-.82,384,384);
  const colors=['#58493b','#adaeb1','#efe9d9','#605165','#847b73','#e7d7bb','#f6daa9','#888692','#58493b'];
  colors.forEach((a,i)=>metallic.addColorStop(i/8,a));
  c.fillStyle=metallic;c.fillRect(0,0,768,768);
  return c.canvas;
}
function curve(){
  const g=new T.BufferGeometry(),p=[],uv=[],indices=[];
  for(let i=0;i<=24;i++){
    const t=i/24-.5,edge=Math.max(0,Math.abs(t)-.312)*8.35;
    const dx=-1.082+.081*(1-Math.cos(edge)),dz=.355*clamp(t,-.312,.312)+Math.sign(t)*.067*Math.sin(edge);
    for(const s of [-1,1]){
      p.push(dx,s*1.498,dz);uv.push(i/24,(s+1)/2);
    }
    if(i){const a=i*2-2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
function rounded(w,h,d,r){
  const shape=new T.Shape(),x=w/2,y=h/2;
  shape.moveTo(-x+r,-y);shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r);
  shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y);shape.lineTo(-x+r,y);
  shape.quadraticCurveTo(-x,y,-x,y-r);shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y);
  return new T.ExtrudeGeometry(shape,{depth:d,bevelSize:.013,bevelThickness:.011,bevelSegments:2,curveSegments:4}).translate(0,0,-d/2);
}
function rainbow(){
  const c=sheet(512,512),g=c.createConicGradient(.62,256,256);
  const stops=['#a4acae','#cbfbf7','#92c3ff','#ffefe1','#fdd38a','#fc858d','#b596ff','#908bb4','#ccc9bb','#b8fff6','#a4acae'];
  stops.forEach((a,i)=>g.addColorStop(i/10,a));c.fillStyle=g;c.fillRect(0,0,512,512);
  return texture(c.canvas);
}

const lit=(color,roughness=.341,metalness=.12)=>new T.MeshStandardMaterial({color,roughness,metalness});
const printed=(map,exposure=.67)=>new T.MeshStandardMaterial({map,emissiveMap:map,emissive:'#ffffff',emissiveIntensity:exposure,
  roughness:.315,color:'#a7a2a2',envMapIntensity:.68});
const ink=map=>new T.MeshBasicMaterial({map});
function mesh(parent,geometry,material,x=0,y=0,z=0){
  const m=geometry?new T.Mesh(geometry,material):new T.Group();parent.add(m);m.position.set(x,y,z);return m;
}
const plane=(p,w,h,m,...xyz)=>mesh(p,new T.PlaneGeometry(w,h),m,...xyz);
const block=(p,w,h,d,m,...xyz)=>mesh(p,new T.BoxGeometry(w,h,d),m,...xyz);
const ring=(p,r,t,m,...xyz)=>mesh(p,new T.TorusGeometry(r,t,7,84),m,...xyz);

// Each visible row owns one set of identical moulded parts. Only mesh
// transforms and the printed inserts change per title. The rack disposer
// de-duplicates the geometry, so none of these buffers outlive the row.
export function caseParts(){
  return {
    body:rounded(2.01,3.024,.108,.058),lid:rounded(1.982,3.024,.071,.058),
    hinge:new T.CylinderGeometry(.034,.034,3.028,16),strip:curve(),
  };
}
export function jewel(parent,item,number,warm,parts){
  const g=mesh(parent);g.userData.pick=item.index;
  const shell=lit(item.store?'#3e2d17':'#1c1d24',.272),silver=lit('#cfc1b4',.18,.88),insert=lit('#e1cead');
  const binding=texture(spine(item,item.map.image,number,warm,!item.detailed));
  const spineMat=printed(binding,.437);
  const bindingGroup=mesh(g);
  const strip=mesh(bindingGroup,parts.strip,spineMat);strip.receiveShadow=true;
  const volume=block(bindingGroup,.137,3.028,.342,shell,-.984,0,0);
  // The narrow metal line is distinct from the printed, rounded binding.
  for(const sign of [-1,1]){
    block(bindingGroup,.124,.029,.354,shell,-.998,sign*1.508,0);
    block(bindingGroup,.037,.01,.307,silver,-1.034,sign*1.526,0);
  }
  const body=mesh(g,parts.body,shell,.024,0,-.111);
  const pivot=mesh(g,null,null,-1.006,0,.134);
  const lid=mesh(pivot,parts.lid,shell,1.036,0,.008);
  const front=plane(pivot,1.977,2.982,printed(item.map,.73),1.036,0,.056);
  mesh(pivot,parts.hinge,shell);
  block(g,.057,3.016,.069,shell,-1.006,0,.085);
  // A fine strip of the insert remains visible between the clamshell lips.
  const paper=block(g,1.8,2.97,.11,insert,.015,0,.014);
  for(const part of [body,lid,volume])part.castShadow=true;
  const cap=block(g,.048,2.89,.153,shell,.987,0,0);
  const inside=mesh(g),back=plane(g,1.98,2.984,printed(item.map,.71),.023,0,-.181);
  back.rotation.y=Math.PI;
  let disc,foil,scan,backing,reverseMap,artwork,landscape,master;
  function rearArt(image){
    landscape=image;
    if(reverseMap&&!scan){reverseMap.image=reverse(item,landscape);reverseMap.needsUpdate=true;}
  }
  function logoArt(image){
    if(scan)return;
    if(binding.image.width!==164)binding.dispose();
    item.logoArt=image;binding.image=spine(item,item.map.image,number,warm);binding.needsUpdate=true;
    if(reverseMap){reverseMap.image=reverse(item,landscape);reverseMap.needsUpdate=true;}
  }
  function fill(){
    if(disc)return;
    const insertPanel=mesh(pivot,null,null,1.036,0,-.055);
    insertPanel.rotation.y=Math.PI;
    const insertArt=plane(insertPanel,1.783,2.723,printed(item.map,.625),0,0,.012);
    block(insertPanel,1.823,2.758,.015,insert,0,0,0);
    for(const y of [-.9,.9])mesh(insertPanel,rounded(.19,.3,.018,.057),shell,-.89,y,.022);
    backing=insertPanel;
    for(const y of [-1.383,1.383])block(inside,1.86,.027,.029,shell,.044,y,.007);
    const cradle=lit('#433934',.23,.27);
    ring(inside,.943,.029,cradle,0,0,-.013);
    const rainbowMat=ink(rainbow());
    foil=mesh(inside,new T.RingGeometry(.115,.912,128),rainbowMat,0,0,.029);
    const label=texture(discPrint());
    disc=mesh(inside,new T.CircleGeometry(.877,104),printed(label,.64),0,0,.033);
    disc.material.roughness=.21;disc.material.metalness=.33;
    ring(inside,.216,.007,silver,0,0,.041);
    ring(inside,.19,.013,cradle,0,0,.039);
    ring(inside,.879,.005,cradle,0,0,.035);
    for(let i=0;i<4;i++){
      const stripe=block(inside,.22,.022,.029,cradle,(i%2?-.73:.73),i<2?1.11:-1.11,.011);
      stripe.rotation.z=(i%2?-1:1)*(i<2?-1:1)*.56;
    }
    const hub=mesh(inside,new T.CircleGeometry(.176,48),shell,0,0,.04);
    ring(inside,.164,.012,silver,0,0,.046);
    for(let i=0;i<12;i++){
      const a=tau*i/12;
      block(inside,.043,.081,.027,cradle,.097*Math.sin(a),.097*Math.cos(a),.047).rotation.z=-a;
    }
    const base=mesh(inside,new T.PlaneGeometry(1.944,2.952),lit('#251c13'),.027,0,-.041);
    base.receiveShadow=true;
    insertArt.userData.insert=true;hub.userData.center=true;
  }
  function apply(image,folds){
    if(scan&&!folds)return;
    // WebGL's immutable storage keeps the dimensions of the first upload.
    // Reallocate before switching between poster, high-res and full scans.
    item.map.dispose();binding.dispose();
    if(folds){
      const personal=!image.naturalWidth;
      scan=cuts(image,folds,personal||item.detailed);
      master=personal||item.detailed?null:{image,folds};
      item.map.image=scan.front;binding.image=scan.binding;
    }else{
      artwork=image;
      const c=sheet(item.detailed?710:324,item.detailed?1065:486);
      if(!item.detailed)c.scale(324/710,324/710);
      if(item.store&&image.naturalWidth>image.naturalHeight){
        c.fillStyle='#161312';c.fillRect(0,0,710,1065);
        printLogo(c,image,0,0,710,1065);
      }else crop(c,image,0,0,710,1065);
      item.map.image=c.canvas;binding.image=spine(item,c.canvas,number,warm);
    }
    for(const map of [item.map,binding]){map.needsUpdate=true;map.userData.poster=true;}
    if(reverseMap){reverseMap.dispose();reverseMap.image=scan?.back||reverse(item,landscape);reverseMap.needsUpdate=true;}
  }
  // Allocate details for a case only when it actually leaves the shelf.
  function pose(pull,opening,turn,x,lift){
    const lifted=pull>0||lift>0;
    pivot.rotation.y=-3.048*opening;
    // Keep both jackets on the shell at every angle, including the end
    // cases seen obliquely. Only the disc and insert are lazy.
    cap.visible=paper.visible=opening===0;
    if(opening>.001)fill();
    if(backing)backing.visible=inside.visible=opening>.001;
    if(foil){
      foil.rotation.z=x*1.2+pull;
      disc.rotation.z=(1-opening)*.42+x*.038;
    }
    if((lifted||item.index===0||item.detailed||scan)&&!reverseMap){
      reverseMap=texture(scan?.back||reverse(item,landscape));back.material.map=back.material.emissiveMap=reverseMap;
    }
    // The flexible binding folds in as the hinge opens. Keep its rear
    // seam fixed. This leaves a channel for the inside edge of the door.
    const fold=.353*T.MathUtils.smoothstep(opening,0,.19);
    bindingGroup.scale.z=1-fold;bindingGroup.position.z=-.178*fold;
  }
  function sharpen(){
    if(item.detailed)return;
    item.detailed=true;
    if(master&&item.map.userData.poster){
      const {image,folds}=master,a=(1-folds)/2;master=null;
      scan.back=leaf(image,0,a);scan.front=leaf(image,1-a,1);
      item.map.dispose();item.map.image=scan.front;item.map.needsUpdate=true;
      if(reverseMap){reverseMap.dispose();reverseMap.image=scan.back;reverseMap.needsUpdate=true;}
    }else if(artwork&&!scan)apply(artwork);
    else if(!scan&&!item.logoArt){
      binding.dispose();binding.image=spine(item,item.map.image,number,warm);binding.needsUpdate=true;
    }
  }
  function prime(renderer){
    if(disc)return false;
    fill();
    backing.visible=inside.visible=false;
    for(const root of [backing,inside])root.traverse(child=>{
      const map=child.material?.map;
      if(map&&map!==item.map)renderer.initTexture(map);
    });
    return true;
  }
  // The flat reader borrows the exact three print surfaces of this case.
  // No capture of the 3D scene, re-fetch or persistent copy is needed.
  function jacket(){
    sharpen();
    return [scan?.back||reverseMap?.image||reverse(item,landscape),
      binding.image,item.map.image];
  }
  return {g,apply,pose,prime,sharpen,jacket,spineMat,rearArt,logoArt,get scanned(){return !!scan;}};
}
