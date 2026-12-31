// A sleeve is a single edition. A scan is split once at its real fold lines.
// When only a jacket exists the same key art is used on the binding, insert,
// reverse and disc, with local catalogue text. We never clone the front onto
// the back or present that treatment as a scanned retail copy.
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
function inkset(item) {
  // A tint sampled from the jacket is more distinctive at shelf distance
  // than a shelf full of the same numbered label.
  let n=7;
  for(const char of item.title)n=(n*37+char.codePointAt(0))>>>0;
  return n;
}
function printLogo(c,image,x,y,w,h) {
  const scale=Math.min(w/image.naturalWidth,h/image.naturalHeight);
  const a=image.naturalWidth*scale,b=image.naturalHeight*scale;
  c.drawImage(image,x+(w-a)*.5,y+(h-b)*.5,a,b);
}
function spine(item,image,index,warm,preview=false){
  // The temporary, typeset label needs only the on-shelf resolution.
  // Always use the full binding for a jacket, a scan or the reader.
  const c=preview?sheet(82,672):sheet(164,1344),n=inkset(item);
  if(preview)c.scale(.5,.5);
  const pale=!item.store&&n%7<2;
  const palettes=[
    ['#342116','#f2d7ac'],['#70171f','#fff4d7'],['#222a17','#cfe3df'],['#292022','#ffe9b4'],
    ['#4b3022','#f2eddd'],['#1c1413','#ff8650'],['#1a1721','#fff2d7'],['#18120b','#c9d48b'],
  ];
  const [base,ink]=pale?(warm?['#efe5d5','#25191a']:['#e4decb','#21170f']):palettes[n%palettes.length];
  crop(c,image,0,0,164,1344,.36);
  c.fillStyle=gradient(c,0,1290,base+'97',base+'ed',base+'ca',base+'fc',base+'75');
  c.fillRect(0,0,164,1344);
  c.textAlign='center';c.fillStyle=ink;
  const pc=item.store;
  if(pc){
    c.fillStyle=gradient(c,0,113,'#eeeeef','#c0b6a4','#e5e5e5');c.fillRect(0,0,164,116);
    c.font='1000 61px Arial';c.fillStyle='#241d14';c.fillText('PC',82,86);
    c.fillStyle='#160e05';c.fillRect(0,117,164,8);
  }else{
    crop(c,image,0,0,164,202,.08);
    c.fillStyle=gradient(c,104,212,'#01040900',base);c.fillRect(0,102,164,119);
  }
  c.fillStyle=ink;c.save();c.translate(82,pc?597:611);c.rotate(Math.PI/2);
  c.textBaseline='middle';c.textAlign='center';
  c.shadowColor=pale?'#e5dee3':'#0e0702';c.shadowBlur=9;
  const design=n%5;
  const face=['900 71px Impact','bold 69px Georgia','700 74px "Segoe UI"','italic 900 73px "Arial Black"','bold 70px "Times New Roman"'][design];
  c.font=face+', sans-serif';
  if(item.logoArt&&item.logoArt.naturalWidth/item.logoArt.naturalHeight>2.73){
    printLogo(c,item.logoArt,-403,-62,806,124);
  }else{
    const text=design===2?item.title:item.title.toUpperCase();
    if(c.measureText(text).width>1290){
      const words=text.split(' ');let line='';
      while(words.length>1&&line.length<text.length*.39)line+=(line?' ':'')+words.shift();
      c.font=face.replace(/\d+px/,'48px')+', sans-serif';
      c.fillText(line,0,-26,774);c.fillText(words.join(' '),0,28,774);
    }else c.fillText(text,0,0,pc?838:771);
  }
  c.restore();
  c.fillStyle=base;c.fillRect(0,1167,164,177);
  if(item.logoArt&&item.logoArt.naturalWidth/item.logoArt.naturalHeight<=2.73)printLogo(c,item.logoArt,8,1044,148,125);
  else crop(c,image,3,1024,158,156,.294);
  c.fillStyle=ink;c.textAlign='center';
  c.font='900 italic 44px Arial';c.fillText(pc?'GAME':'DVD',82,1240,117);
  c.fillRect(35,1251,94,2);
  c.font='bold 28px Consolas';c.fillText(pc?String(index).padStart(3,'0'):item.year||'GOSTER',82,1297,116);
  return c.canvas;
}
function reverse(item,image){
  const c=sheet(680,984);
  crop(c,image,0,0,680,984);
  if(item.store){
    c.fillStyle=gradient(c,0,956,'#1a10090d','#1a0a0500','#120905ee','#13121a');c.fillRect(0,0,680,984);
    if(item.logoArt)printLogo(c,item.logoArt,62,359,554,246);
    c.fillStyle='#fdf6ef';c.font='bold 47px "Segoe UI",sans-serif';c.fillText(item.title,41,724,593);
    c.fillStyle='#ddc093';c.fillRect(42,750,592,2);
    c.font='600 23px "Segoe UI",sans-serif';c.fillText('PC     /     '+item.store.toUpperCase(),41,800,580);
    c.fillStyle='#c9bca7';c.font='500 20px "Segoe UI",sans-serif';
    c.fillText('Installed on this PC',42,842);
    c.font='bold 20px Consolas';c.fillText('GOSTER     •     HOME',42,933);
    c.textAlign='right';c.fillText('GAME LIBRARY',633,933);
    return c.canvas;
  }
  c.fillStyle=gradient(c,101,892,'#080a1000','#1b0e05c9','#170c04f6','#090b11de');
  c.fillRect(0,0,680,984);
  c.font='bold 46px "Segoe UI",sans-serif';c.fillStyle='#fff2d3';
  c.fillText(item.title,41,446,599);
  c.fillStyle='#dfbd84';c.font='bold 21px Consolas';
  c.fillText([item.store||item.year,...(item.genres||[]).slice(0,3)].filter(Boolean).join('   /   ').toUpperCase(),42,489,600);
  c.fillRect(42,518,596,2);
  c.font='500 24px "Segoe UI",sans-serif';c.fillStyle='#fff';
  print(c,item.description||(item.store?'Installed on this PC':'') ,596,32,8,42,564);
  const cast=item.cast||item.actors||[];
  c.font='bold 19px "Segoe UI",sans-serif';
  if(Array.isArray(cast))c.fillText(cast.slice(0,4).map(a=>typeof a==='string'?a:a.name).filter(Boolean).join('    •    '),42,835,592);
  c.fillStyle='#ffedd2';c.fillRect(42,876,596,2);
  c.font='800 23px "Segoe UI",sans-serif';c.fillText(item.store?'GOSTER    /    PC':'GOSTER    /    CINEMA',42,927);
  c.font='18px Consolas';c.textAlign='right';c.fillText('HOUSE EDITION',634,927);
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
export function proof(item,index){
  const c=sheet(216,324),i=inkset(item)%4;
  const paper=['#b9b299','#8c4730','#b97944','#465038'][i];
  c.fillStyle=paper;c.fillRect(0,0,216,324);
  c.strokeStyle='#fff3d788';c.strokeRect(8,8,200,308);
  c.fillStyle='#ffefd1';c.font='bold 11px Consolas';
  c.fillText('G O S T E R   /   '+String(index).padStart(2,'0'),18,31);
  c.fillRect(18,49,180,1);c.fillRect(18,269,180,1);
  c.font='bold 23px Georgia';print(c,item.title,179,27,6,18,93);
  c.font='bold 13px Consolas';c.fillText(item.year||item.store||'CINEMA',18,298,179);
  return c.canvas;
}
function discPrint(item,image){
  const c=sheet(768,768);
  const metallic=c.createConicGradient(-.82,384,384);
  const colors=['#58493b','#adaeb1','#efe9d9','#605165','#847b73','#e7d7bb','#f6daa9','#888692','#58493b'];
  colors.forEach((a,i)=>metallic.addColorStop(i/8,a));
  c.fillStyle=metallic;c.fillRect(0,0,768,768);
  c.save();c.beginPath();c.arc(384,383,368,0,tau);c.clip();
  crop(c,image,1,-60,767,613,.33);
  c.fillStyle=gradient(c,68,558,'#0000079a','#03030b00','#11080566','#100905f7');c.fillRect(0,0,768,553);
  c.fillStyle='#080910';c.fillRect(0,552,768,7);
  c.fillStyle='#fff1c4';c.fillRect(0,558,768,3);
  c.textAlign='center';c.fillStyle='#fffaf3';c.font='bold italic 30px Arial';
  c.fillText(item.store?'PC':'DVD',384,116,90);
  c.font='bold 46px Georgia';c.fillStyle='#14131b';
  c.fillText(item.title.toUpperCase(),384,626,455);
  c.font='bold 18px Consolas';c.fillText(item.store?item.store.toUpperCase()+'   /   PC':'GOSTER    •    '+(item.year||'CINEMA'),384,662,311);
  c.restore();
  c.save();c.translate(384,384);c.font='bold 13px Consolas';c.fillStyle='#13121c';c.textAlign='center';
  const rim=['GOSTER',item.title,item.store||item.year||'MOVIE'].join('    •    ').toUpperCase()+'     /     ';
  for(let i=0;i<212;i++){c.fillText(rim[i%rim.length],0,-370);c.rotate(tau/212);}
  c.restore();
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
    if(disc){disc.material.map.image=discPrint(item,image);disc.material.map.needsUpdate=true;}
    if(reverseMap&&!scan){reverseMap.image=reverse(item,landscape);reverseMap.needsUpdate=true;}
  }
  function logoArt(image){
    if(scan)return;
    if(binding.image.width!==164)binding.dispose();
    item.logoArt=image;binding.image=spine(item,item.map.image,number,warm);binding.needsUpdate=true;
    if(reverseMap){reverseMap.image=reverse(item,landscape||artwork||item.map.image);reverseMap.needsUpdate=true;}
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
    const label=texture(discPrint(item,landscape||item.map.image));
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
    const badge=sheet(512,96);badge.fillStyle='#191b23';badge.fillRect(0,0,512,96);
    badge.strokeStyle='#897866';badge.strokeRect(1,1,510,94);
    badge.textAlign='center';badge.font='bold 32px Consolas';badge.fillStyle='#fff1d8';
    badge.fillText(item.store?'GOSTER    /    PC':'GOSTER    /    DVD',256,61);
    plane(inside,1.1,.206,ink(texture(badge.canvas)),0,1.211,.022);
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
        crop(c,image,0,0,710,1065);
        c.fillStyle=gradient(c,0,1065,'#29120944','#170e0877','#1c0d05ef');c.fillRect(0,0,710,1065);
        const h=710*image.naturalHeight/image.naturalWidth;
        c.drawImage(image,0,(1065-h)/2,710,h);
        c.fillStyle='#fff';c.textAlign='center';c.font='bold 42px "Segoe UI"';c.fillText(item.title,355,923,640);
      }else crop(c,image,0,0,710,1065);
      item.map.image=c.canvas;binding.image=spine(item,c.canvas,number,warm);
    }
    for(const map of [item.map,binding]){map.needsUpdate=true;map.userData.poster=true;}
    if(disc){disc.material.map.image=discPrint(item,item.map.image);disc.material.map.needsUpdate=true;}
    if(reverseMap){reverseMap.dispose();reverseMap.image=scan?.back||reverse(item,landscape||artwork||item.map.image);reverseMap.needsUpdate=true;}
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
      reverseMap=texture(scan?.back||reverse(item,landscape||artwork||item.map.image));back.material.map=back.material.emissiveMap=reverseMap;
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
    return [scan?.back||reverseMap?.image||reverse(item,landscape||artwork||item.map.image),
      binding.image,item.map.image];
  }
  return {g,apply,pose,prime,sharpen,jacket,spineMat,rearArt,logoArt,get scanned(){return !!scan;}};
}
