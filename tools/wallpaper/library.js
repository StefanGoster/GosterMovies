// Single-context desktop library. The PC supplies every title and print.
// The scene supplies only physical things: case shells, hardware and light.
import * as T from './vendor/three.module.js';
import {sheet} from './set-art.js';
import {releases} from './release-scene.js';
import {casePosition,caseTravel,railSelection,viewportPoint,clamp,smooth} from './placement.js';
import {studioImage} from './studio-light.js';

const $=id=>document.getElementById(id);
const jump=[...document.querySelectorAll('[data-jump]')];
const keys=jump.map(b=>b.dataset.jump);
const lerp=T.MathUtils.lerp;
const charcoal=new T.Color('#4f3628');
function place(parent,geo,mat,x=0,y=0,z=0){
  const object=geo?new T.Mesh(geo,mat):new T.Group();
  object.position.set(x,y,z);parent.add(object);return object;
}
function picture(canvas){
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=12;return t;
}
function stillLife(image,width,height,crop=[0,1]){
  const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
  const from=crop[0]*w,sw=(crop[1]-crop[0])*w,scale=Math.min(width/sw,height/h);
  const c=sheet(width,height);c.fillStyle='#14100e';c.fillRect(0,0,width,height);
  c.imageSmoothingQuality='high';
  const dw=sw*scale,dh=h*scale;
  c.drawImage(image,from,0,sw,h,(width-dw)/2,(height-dh)/2,dw,dh);
  return picture(c.canvas);
}
const material=(hex,spec=0x726d61,gloss=42)=>new T.MeshPhongMaterial({color:hex,specular:spec,shininess:gloss});
const flat=options=>new T.MeshBasicMaterial(options);
function shadow(){
  const c=sheet(256,256);
  c.shadowColor='#000';c.shadowBlur=19;c.shadowOffsetX=400;
  c.fillStyle='#000';c.beginPath();c.roundRect(-362,33,180,188,14);c.fill();
  return picture(c.canvas);
}
function hardware(){
  // One chamfered mould for the tray and one clear lid. A hairline
  // between them reads even as the case catches the grazing light.
  const base=new T.Shape(),r=.027,w=.347,h=.5;
  base.moveTo(-w+r,-h);base.lineTo(w-r,-h);base.quadraticCurveTo(w,-h,w,-h+r);
  base.lineTo(w,h-r);base.quadraticCurveTo(w,h,w-r,h);
  base.lineTo(-w+r,h);base.quadraticCurveTo(-w,h,-w,h-r);
  base.lineTo(-w,-h+r);base.quadraticCurveTo(-w,-h,-w+r,-h);
  const mould=new T.ExtrudeGeometry(base,{depth:.030,bevelEnabled:true,bevelThickness:.004,bevelSize:.005,bevelSegments:2,curveSegments:4});
  const shine=sheet(128,256),g=shine.createLinearGradient(0,0,82,266);
  g.addColorStop(0,'#fff6de5c');g.addColorStop(.3,'#fff1db16');g.addColorStop(.36,'#fff1db05');g.addColorStop(1,'#fff0');
  shine.fillStyle=g;shine.fillRect(0,0,128,256);
  return {mould,plane:new T.PlaneGeometry(1,1),edge:material('#26221e',0xd7c1a6,69),
    hinge:material('#151210'),trim:material('#655642',0xc6af8d,62),
    spine:new T.BoxGeometry(.014,.992,.064),glow:picture(shine.canvas),shade:shadow()};
}
function cover(parent,shape){
  const node=place(parent);
  const floor=place(node,shape.plane,flat({map:shape.shade,transparent:true,depthWrite:false}),.018,-.03,-.07);
  floor.scale.set(1.12,1.49,1);
  const shell=place(node);
  place(shell,shape.mould,shape.edge,0,0,-.037);
  place(shell,shape.mould,shape.edge,0,0,.006);
  place(shell,shape.spine,shape.hinge,-.348,0,0);
  const face=place(shell,shape.plane,flat({color:0xffffff}),0,0,.041);
  face.scale.set(.672,.982,1);
  const back=place(shell,shape.plane,flat({color:0xffffff}),0,0,-.042);
  back.scale.copy(face.scale);back.rotation.y=Math.PI;
  const binding=place(shell,shape.plane,flat({}),-.356,0,0);
  binding.scale.set(.078,.982,1);binding.rotation.y=-Math.PI/2;
  const glare=place(shell,shape.plane,flat({map:shape.glow,transparent:true,opacity:.52,depthWrite:false}),0,0,.042);
  glare.scale.set(.675,.986,1);
  const reflected=place(node,shape.plane,new T.ShaderMaterial({
    uniforms:{art:{value:null},alpha:{value:0},cut:{value:0}},
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 p;varying vec2 screen;
      void main(){p=uv;vec4 pt=projectionMatrix*modelViewMatrix*vec4(position,1.);
        screen=pt.yw;gl_Position=pt;}`,
    fragmentShader:`
      varying vec2 p;varying vec2 screen;
      uniform sampler2D art;uniform float alpha,cut;
      void main(){
        float gap=1.-p.y;
        float k=exp(-gap*15.)*smoothstep(cut,cut+.014,screen.x/screen.y);
        vec3 c=texture2D(art,vec2(p.x,gap),2.1+gap*13.).rgb;
        gl_FragColor=vec4(c*vec3(.64,.47,.32),alpha*k);
        #include <colorspace_fragment>
      }`
  }),0,-.991,.042);
  reflected.scale.set(.67,.98,1);reflected.renderOrder=-3;reflected.visible=false;
  let assigned;
  const set=(mesh,map)=>{
    mesh.visible=!!map;
    if(mesh.material.map!==map){
      mesh.material.map=map;mesh.material.needsUpdate=true;
    }
  };
  node.visible=false;
  return {node,shell,face,back,floor,shine:glare,reflect(map,power,cut){
    reflected.visible=power>0&&!!map;
    const u=reflected.material.uniforms;
    u.art.value=map||null;u.alpha.value=power;u.cut.value=cut;
  },show(item){
    if(!item?.front){node.visible=false;return;}
    node.visible=true;
    if(assigned!==item.front){assigned=item.front;set(face,item.front);}
    set(back,item.back);set(binding,item.binding);
  }};
}
function vinyl(parent){
  const node=place(parent);
  const disc=place(node,new T.CylinderGeometry(.493,.493,.026,96),material('#181511'),0,0,-.012);
  disc.rotation.x=Math.PI/2;
  const c=sheet(512,512);c.translate(256,256);
  const g=c.createConicGradient(.36,0,0);
  const stops=['#15110e','#403833','#121110','#443d36','#1a1411','#6b594a','#1d1813','#3c3430','#15110e'];
  stops.forEach((s,i)=>g.addColorStop(i/8,s));c.fillStyle=g;c.fillRect(-256,-256,512,512);
  for(let i=94;i<250;i+=2){
    c.strokeStyle=i%24?'#ffedda31':'#0b0807ba';c.beginPath();c.arc(0,0,i,0,Math.PI*2);c.stroke();
  }
  const ring=place(node,new T.CircleGeometry(.487,96),flat({map:picture(c.canvas)}),0,0,.002);
  const label=place(node,new T.CircleGeometry(.171,64),flat({color:'#c86130'}),0,0,.003);
  place(node,new T.CircleGeometry(.019,24),material('#140e0c'),0,0,.007);
  return {node,ring,art(img){
    const m=label.material;
    m.map?.dispose();m.map=img?stillLife(img,264,264):null;
    m.color.set(img?'#ffffff':'#d66535');m.needsUpdate=true;
  }};
}
// A soft pool of light above a satin wood shelf. Its hue comes from the
// actual focused cover. There is no extra GPU pass or scene-sized blur.
function room(scene,wake){
  const wood=new T.DataTexture(new Uint8Array([141,92,62,255]),1,1);
  wood.colorSpace=T.SRGBColorSpace;wood.needsUpdate=true;
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,
    uniforms:{fade:{value:0},tone:{value:charcoal.clone()},ratio:{value:1},horizon:{value:.34},wood:{value:wood}},
    vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform vec3 tone;
      uniform float fade,ratio,horizon;
      uniform sampler2D wood;
      varying vec2 p;
      float noise(vec2 q){return fract(52.982 * fract(dot(q,vec2(.06711,.005837))));}
      void main(){
        vec2 d=p-vec2(.5,.57);d.x*=mix(.82,1.33,smoothstep(.6,1.9,ratio));
        float light=exp(-dot(d,d)*9.);
        vec2 q=(p*2.-1.)*vec2(ratio,1.);
        float floorY=2.*horizon-1.;
        float rim=floorY*1.426;
        float beam=cos((q.x-.12)*8.6);
        float above=smoothstep(-.37,1.38,q.y);
        float shafts=pow(.5+.5*beam,2.62+above*5.);
        vec3 v=vec3(.012,.007,.004)+(.072+light)*mix(vec3(.18,.074,.031),tone,.46);
        v*=.68+above*shafts*.53;
        float rib=.43+.57*smoothstep(-.98,-.57,cos(q.x*135.));
        v*=mix(1.,rib,smoothstep(.85,1.62,abs(q.x))*.44);
        float farEdge=floorY*.486;
        vec3 brass=vec3(.86,.46,.168);
        if(q.y<farEdge&&q.y>rim){
          float z=3.-3.*floorY/q.y;
          vec3 c=texture2D(wood,vec2(q.x*floorY/q.y,z)*.344).rgb;
          float strength=.067+.31*smoothstep(-2.94,.19,z);
          float reflection=exp(-dot(vec2(d.x*2.42,z*.66),vec2(d.x*2.42,z*.66)));
          v=c*vec3(.69,.5,.36)*strength+brass*.046*reflection;
          v+=vec3(.049,.03,.014)*smoothstep(.43,.99,z);
          v+=brass*.163*exp(-abs(q.y-rim)*244.);
        }else if(q.y<=rim){
          float drop=rim-q.y;
          vec3 c=texture2D(wood,vec2(q.x,drop)*.546).rgb;
          v=c*vec3(.32,.255,.146)*(.32+exp(-drop*14.));
          v+=brass*.127*exp(-abs(drop-.024)*363.);
          v+=brass*.027*exp(-abs(drop-.029)*312.);
          v*=.78-.29*smoothstep(.024,.09,drop);
        }
        v*=.96-.48*smoothstep(.37,.86,length(d));
        v+=.0017*(noise(gl_FragCoord.xy)-.5);
        gl_FragColor=vec4(v,fade);
        #include <colorspace_fragment>
      }`
  });
  const wall=place(scene,new T.PlaneGeometry(2,2),m);
  let live=true;
  m.addEventListener('dispose',()=>live=false);
  studioImage('walnut.jpg').then(image=>{
    if(!live||!image)return;
    const tex=new T.Texture(image);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=12;
    tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;m.uniforms.wood.value=tex;wood.dispose();wake();
  });
  wall.renderOrder=-50;wall.frustumCulled=false;
  return m.uniforms;
}
function tint(image){
  const s=sheet(1,1);s.drawImage(image,0,0,1,1);
  const [r,g,b]=s.getImageData(0,0,1,1).data;
  return new T.Color().setRGB(Math.min(.36,.07+r/550),.023+g/990,.013+Math.min(g,b)/1450);
}

// Artwork queues are bounded, shared by the desktop and the shelf, and
// discarded as the viewer moves. No empty boxes or synthetic fallback art.
function prints(link,wake){
  const entries=new Map(),requests=[],bad=new Set();
  let active=0,stopped=false;
  function forget(value){
    value.front?.dispose();value.back?.dispose();value.binding?.dispose();
  }
  async function image(data){
    if(!/^data:image\/(jpeg|png|webp);base64,/.test(data))throw Error('No print');
    const img=new Image();img.src=data;await img.decode();
    if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>14000000)throw Error('Bad dimensions');
    return img;
  }
  function start(){
    while(!stopped&&active<3&&requests.length){
      const item=requests.shift();
      if(!entries.has(item.id))continue;
      active++;
      link.request({op:'art',id:item.id,section:item.section})
        .then(x=>image(x.image)).then(img=>{
          if(stopped||entries.get(item.id)!==item)return;
          const height=Math.min(900,Math.max(220,img.naturalHeight));
          item.front=stillLife(img,Math.round(height*.686),height);
          item.tone=tint(img);wake();
        }).catch(()=>{
          if(entries.get(item.id)===item){bad.add(item.id);entries.delete(item.id);wake();}
        }).finally(()=>{active--;start();});
    }
  }
  function request(entry,section){
    if(!entry||bad.has(entry.id))return;
    let item=entries.get(entry.id);
    if(item){entries.delete(entry.id);entries.set(entry.id,item);return item;}
    item={id:entry.id,section};entries.set(entry.id,item);
    while(entries.size>23){
      const old=entries.values().next().value;
      entries.delete(old.id);forget(old);
    }
    requests.push(item);start();return item;
  }
  async function reverse(item){
    if(!item||item.inspected)return;
    item.inspected=true;
    try{
      const {image:data,wrap}=await link.request({op:'reverse',section:item.section,id:item.id});
      if(!data)return;
      const img=await image(data);
      if(stopped||entries.get(item.id)!==item)return;
      item.back=stillLife(img,740,1080,wrap?[0,.4745]:[0,1]);
      if(wrap){
        item.binding=stillLife(img,86,1080,[.4745,.5255]);
        item.front.dispose();item.front=stillLife(img,740,1080,[.5255,1]);
      }
      wake();
    }catch{/* A missing back is not a reason to invent one. */}
  }
  return {request,bad,reverse,peek:id=>entries.get(id),get size(){return entries.size;},
    dispose(){stopped=true;for(const p of entries.values())forget(p);entries.clear();requests.length=0;}};
}

export function libraryStation(link,notify){
  const scene=new T.Scene(),stage=new T.Scene(),wall=room(stage,()=>wake?.());
  const camera=new T.PerspectiveCamera(2*Math.atan(1/3)*180/Math.PI,16/9,.03,24);
  camera.position.set(0,0,3);
  const shapes=hardware(),ray=new T.Raycaster(),pointer=new T.Vector2();
  const key=new T.DirectionalLight('#fff5dc',2.86);key.position.set(-2,3,4);
  const fill=new T.DirectionalLight('#fbcda8',1.46);fill.position.set(5,1,-2);
  scene.add(key,fill,new T.HemisphereLight('#ffecd7','#875336',1.33));
  const hero=Array.from({length:11},()=>cover(scene,shapes));
  const doors=[cover(scene,shapes),cover(scene,shapes),vinyl(scene)];
  const stepper=$('seek'),handle=stepper.querySelector('i'),preview=stepper.querySelector('span');
  const buttons=Array.from(document.querySelectorAll('[data-library]'));
  const moves=[0,0,0],positions={movies:0,games:0,music:0};
  let list={movies:[],games:[],music:[]},section='',from='',canvas,wake,art,spots=[],hover=-1;
  let haveList=false,loading,located=false,selectedPeer,peerBlock='',focus=-1,position=0;
  let amount=0,turn=0,flip=0,drag,slide,frameW=0,frameH=0,spin=0;
  let lastPrint='',errorTimer,reverseTimer,visible=[],opening=false,objects;
  const on=(id,event,fn,signal)=>$(id).addEventListener(event,fn,{signal});
  const current=()=>list[section]?.[positions[section]];
  const active=()=>!!section;
  const portrait=()=>innerHeight>innerWidth;
  const sectionName=()=>section==='movies'?'Movie details':section==='games'?'Game options':'Open Music';
  const note=message=>{
    $('statusNote').hidden=false;$('statusNote').textContent=message;
    clearTimeout(errorTimer);errorTimer=setTimeout(()=>$('statusNote').hidden=true,2500);
  };
  function layout(){
    located=false;
    if(document.body.dataset.space!=='alcove')objects?.hide();
    if(document.body.dataset.side==='room'){
      if(active())back();
      amount=0;hover=-1;moves.fill(0);document.body.classList.remove('returning');
    }else if(document.body.dataset.space!=='passage'&&wake){
      if(!objects)objects=window.gosterObjects?.tabletop(wake);
      if(!haveList)refresh();
    }
    if(!active())wake?.();
  }
  function measure(){
    const h=canvas.clientHeight,w=canvas.clientWidth;
    if(!h||!w)return;
    spots=jump.map((b,i)=>{
      const rect=b.querySelector('i').getBoundingClientRect();
      const pos=viewportPoint(rect,w,h);
      if(!pos.height)return {x:0,y:0,height:.032};
      if(i===2)pos.height*=.84;
      return pos;
    });
    frameW=w;frameH=h;located=true;
  }
  function refresh(){
    if(loading)return loading;
    loading=link.request({op:'list'}).then(result=>{
      const compare=new Intl.Collator(undefined,{sensitivity:'base',numeric:true});
      for(const key of ['movies','games']){
        const focus=list[key][positions[key]]?.id;
        list[key]=result[key].slice().sort((a,b)=>compare.compare(a.title,b.title));
        let idx=list[key].findIndex(x=>x.id===focus);
        if(idx<0&&list[key].length){
          // Vary the two real covers daily. Opening either always lands
          // on that exact title and keeps the last choice on this desk.
          const day=Math.floor(Date.now()/86400000);
          idx=(day*37+(key==='movies'?101:7))%list[key].length;
        }
        positions[key]=Math.max(0,idx);
      }
      haveList=true;lastPrint='';wake();
    }).catch(()=>{if(!haveList)note('The library is unavailable. Select a shelf to retry.');})
      .finally(()=>{loading=null;});
    return loading;
  }
  function changeTitle(index){
    const k=railSelection(index,list[section]?.length||0);
    if(k===positions[section])return;
    positions[section]=k;
    flip=turn=0;lastPrint='';
    if(Math.abs(position-k)>4)position=k+Math.sign(position-k)*.32;
    update();
    wake();
  }
  function update(){
    const entry=current(),isAudio=section==='music',peer=!!selectedPeer;
    const length=list[section]?.length||0,index=positions[section]||0;
    $('browser').hidden=!active();
    if(active()&&!amount)$('browser').style.opacity='0';
    document.body.classList.toggle('returning',!active()&&amount>0);
    document.body.classList.toggle('inside',active()&&!peer);
    document.body.classList.toggle('peer',peer);
    if(!active()){notify();return;}
    const stamp=[section,entry?.id,index,length,entry?.title,entry?.by,peer].join('|');
    if(lastPrint===stamp)return;
    lastPrint=stamp;
    $('back').lastElementChild.textContent=peer?'Dismiss':'Back';
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.library===section));
    $('title').textContent=entry?.title||(isAudio?'Music':!haveList?'Loading…':section==='games'?'No installed games with artwork':'No saved covers yet');
    $('facts').textContent=isAudio?(entry?.by||'YouTube Music or audio on this PC'):
      entry?[entry.kind,entry.year].filter(Boolean).join('   ·   '):'';
    $('open').textContent=sectionName();$('open').hidden=!entry&&!isAudio;
    $('turn').hidden=true;
    const skip=peer||length<2||isAudio;
    for(const id of ['left','right','count','seek'])$(id).hidden=skip;
    $('count').textContent=(index+1).toLocaleString()+'  /  '+length.toLocaleString();
    $('left').disabled=index<=0;$('right').disabled=index>=length-1;
    stepper.setAttribute('aria-valuenow',index+1);stepper.setAttribute('aria-valuemax',length);
    handle.style.left=(100*index/Math.max(1,length-1))+'%';
    clearTimeout(reverseTimer);
    if(entry&&!isAudio)reverseTimer=setTimeout(()=>{
      if(current()?.id===entry.id)art.reverse(art.peek(entry.id));
    },360);
    if(!peer)notify();
  }
  function enter(value,peer){
    if(!keys.includes(value))return;
    if(!haveList&&value!=='music')refresh().then(()=>{if(active()){position=positions[section];update();}});
    if(!selectedPeer&&!peer&&value===section)return;
    if(!peer){peerBlock='';selectedPeer=undefined;}else selectedPeer=peer;
    const switching=active()&&value!==section;
    section=value;from=value;position=positions[section];
    if(switching){amount=.84;position+=.32;}
    flip=turn=0;lastPrint='';drag=null;
    update();wake();
  }
  function back(){
    if(!active())return;
    if(selectedPeer)peerBlock=selectedPeer.id;
    selectedPeer=null;from=section;section='';
    flip=turn=0;lastPrint='';hover=-1;drag=slide=null;
    clearTimeout(reverseTimer);update();wake();
  }
  async function open(){
    if(opening||!active())return;
    const entry=current();
    if(!entry&&section!=='music')return;
    opening=true;
    try{
      await link.request({op:'open',section,...(section==='music'?{}:{id:entry.id})});
    }catch{note('Couldn’t open this item. Give it a moment and try again.');}
    finally{opening=false;}
  }
  function peer(data){
    if(document.body.dataset.space==='passage'||document.body.dataset.side==='room')return;
    if(!data){
      peerBlock='';
      if(selectedPeer){back();peerBlock='';}
      return;
    }
    if(!haveList||!$('settings').hidden||(section&&!selectedPeer)||data.id===peerBlock||selectedPeer?.id===data.id)return;
    const i=list[data.section]?.findIndex(x=>x.id===data.id);
    if(!(i>=0))return;
    positions[data.section]=i;enter(data.section,data);
  }
  function select(event){
    pointer.set(event.clientX/frameW*2-1,1-event.clientY/frameH*2);
    ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObjects(visible,false)[0];
    return hit?hit.object.userData.slot:undefined;
  }
  function start(e){
    if(!active()||!e.isPrimary||e.button!==0)return;
    e.stopImmediatePropagation();
    if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,slot:select(e),start:positions[section],moved:false};
  }
  function move(e){
    if(!active())return;
    if(!drag){focus=select(e);wake();return;}
    if(selectedPeer||section==='music')return;
    const travelled=drag.x-e.clientX;
    if(Math.abs(travelled)>.013*frameW)drag.moved=true;
    if(!drag.moved)return;
    const length=list[section].length;
    const at=clamp(drag.start+travelled/(frameH*(portrait()?.22:.27)),0,Math.max(0,length-1));
    changeTitle(at);position=at;wake();
  }
  function end(e){
    if(!drag)return;
    const press=drag;drag=null;
    const target=select(e);
    if(!press.moved&&target!==undefined&&press.slot===target&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<frameH*.03){
      if(target!==positions[section]&&!selectedPeer)changeTitle(target);
      else if(section!=='music'&&$('turn').hidden===false)toggle();
      else open();
    }
    wake();
  }
  function toggle(){
    if($('turn').hidden)return;
    flip=flip?0:Math.PI;
    $('turn').textContent=flip?'Show front':'Turn over';
    wake();
  }
  function scrub(e){
    if(!active()||stepper.hidden)return;
    const rect=stepper.getBoundingClientRect();
    const pct=clamp((e.clientX-rect.left)/rect.width,0,1),items=list[section];
    const k=railSelection(pct*(items.length-1),items.length);
    preview.textContent=items[k]?.title?.[0]?.toUpperCase()||'';
    preview.style.left=100*pct+'%';preview.hidden=false;
    if(slide){changeTitle(k);position=k;}
  }
  function connect(el,drawNext,signal){
    canvas=el;wake=drawNext;art=prints(link,wake);
    for(const [i,b] of jump.entries()){
      const set=()=>{hover=i;wake();};
      b.addEventListener('click',()=>enter(keys[i]),{signal});
      b.addEventListener('pointerenter',set,{signal});
      b.addEventListener('pointermove',set,{signal});
      b.addEventListener('pointerleave',()=>{hover=-1;wake();},{signal});
    }
    for(const b of buttons)b.addEventListener('click',()=>enter(b.dataset.library),{signal});
    on('back','click',back,signal);on('turn','click',toggle,signal);on('open','click',open,signal);
    on('left','click',()=>changeTitle(positions[section]-1),signal);
    on('right','click',()=>changeTitle(positions[section]+1),signal);
    on('seek','pointerdown',e=>{slide=true;if(e.isTrusted)stepper.setPointerCapture(e.pointerId);scrub(e);},signal);
    on('seek','pointermove',scrub,signal);
    for(const name of ['pointerup','pointercancel','pointerleave'])on('seek',name,()=>{slide=false;preview.hidden=true;},signal);
    canvas.addEventListener('wheel',e=>{
      if(!active()||selectedPeer||section==='music'||!e.deltaY)return;
      e.stopImmediatePropagation();e.preventDefault();
      changeTitle(positions[section]+(e.deltaMode===1?Math.round(e.deltaY/3):Math.sign(e.deltaY)));wake();
    },{signal,passive:false,capture:true});
    canvas.addEventListener('pointerdown',start,{signal,capture:true});
    canvas.addEventListener('pointermove',move,{signal});
    canvas.addEventListener('pointerup',end,{signal});
    canvas.addEventListener('pointerleave',()=>{focus=-1;hover=-1;wake();},{signal});
    canvas.addEventListener('pointercancel',()=>{drag=null;focus=-1;wake();},{signal});
    window.addEventListener('pointermove',e=>{
      if(!e.target.closest?.('[data-jump]')&&hover!==-1){hover=-1;wake();}
    },{signal});
    window.addEventListener('keydown',e=>{
      if(!active()||selectedPeer||e.target?.closest('button'))return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight')changeTitle(positions[section]+(e.key==='ArrowLeft'?-1:1));
      if(e.key==='Enter')open();if(e.key===' ')toggle();
    },{signal});
    if(portrait()||document.body.dataset.space!=='passage')refresh();
  }
  let album=null;
  function media(title,by,image){
    const last=list.music[0];
    if((last?.title||'')===title&&(last?.by||'')===by&&album===image)return;
    list.music=title?[{title,by}]:[];
    if(image!==album){album=image;doors[2].art(image);}
    if(section==='music')update();
    wake();
  }
  function valid(s){
    const selected=positions[s];
    if(!list[s][selected]||!art.bad.has(list[s][selected].id))return;
    list[s]=list[s].filter(row=>!art.bad.has(row.id));
    positions[s]=railSelection(selected,list[s].length);
    if(s===section){position=positions[s];lastPrint='';update();}
  }
  function draw(renderer,{dt,still,aspect,width,height,x,y,time}){
    if(!located||frameW!==width||frameH!==height)measure();
    if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
    for(const k of ['movies','games'])valid(k);
    const show=active(),s=section||from;
    const target=show?1:0;
    amount=still?target:clamp(amount+(show?1:-1)*dt*(show?1.43:1.71),0,1);
    const q=smooth(amount),speed=still?1:1-Math.exp(-dt*12.4);
    if(show){
      const opacity=smooth(clamp((q-.868)/.132,0,1));
      if($('browser').style.opacity!==String(opacity))$('browser').style.opacity=opacity;
    }else if(amount===0)document.body.classList.remove('returning');
    if(!drag&&s)position=lerp(position,positions[s],speed);
    turn=lerp(turn,flip,still?1:1-Math.exp(-dt*8.4));
    const chosen=keys.indexOf(s);
    const at=spots[chosen]||{x:0,y:0,height:.1};
    const index=positions[s]||0;
    const reader=selectedPeer?1.02:1;
    const keyPose=casePosition(0,aspect);
    const centre=keyPose.y;
    // Keep the virtual lens aligned with the opening of the display.
    const drift=Math.sin(q*Math.PI);
    camera.updateMatrixWorld();
    if(!show&&amount===0&&$('portals').hidden)return;
    visible.length=0;
    const quietDesk=document.body.dataset.space==='passage';
    const models=!quietDesk&&objects?.ready&&document.body.dataset.objects!=='cases';
    if(models&&q<.61&&document.body.dataset.space!=='alcove')objects.draw(renderer,camera,{time,aspect,spots,moves,hover,chosen,q,dt,still,device:document.body.dataset.side!=='room'});
    for(let i=0;i<3;i++){
      const d=doors[i],spot=spots[i],category=keys[i];
      const flying=chosen===i;
      const item=list[category][positions[category]];
      const load=category!=='music'&&art.request(item,category);
      moves[i]=lerp(moves[i],i===hover&&!show?1:0,speed);
      const lift=moves[i];
      if(quietDesk&&!(category==='music'&&flying)){d.node.visible=false;continue;}
      if(models&&!(category==='music'&&flying&&q>.45)){d.node.visible=false;continue;}
      if(i!==2){
        d.show(load);d.floor.material.opacity=.81-lift*.19;
        if(flying&&amount>0)d.node.visible=false;
      }else d.node.visible=true;
      if((!flying&&q>.62)||(!show&&amount===0&&$('portals').hidden))d.node.visible=false;
      if(!d.node.visible)continue;
      const music=flying&&i===2?q:0;
      const small=spot.height*(1+.102*lift)*(flying?1:1-smooth(clamp(q*1.62,0,1)));
      const size=lerp(small,Math.min(.88,aspect*1.23),music)*(models?smooth(clamp((q-.45)*2.6,0,1)):1);
      d.node.scale.setScalar(size);
      d.node.position.set(lerp(spot.x,0,music),lerp(spot.y+lift*.028,centre,music)+drift*.16,0);
      d.node.rotation.set(-.135+lift*.09,-.206+lift*.21+x*.055,(i===0?.083:-.071)*(1-music)+lift*.032);
      if(i===2){
        spin+=still?0:dt*(.056+.76*lift+.31*music);
        d.ring.rotation.z=-spin;
        if(music){d.ring.userData.slot=0;visible.push(d.ring);}
      }
    }
    for(const model of hero)model.node.visible=false;
    if(amount>0){
      const entry=list[s]?.[index];
      const activePrint=art.peek(entry?.id);
      wall.fade.value=smooth(clamp((q-.114)*1.956,0,1));wall.ratio.value=aspect;wall.horizon.value=(keyPose.y-keyPose.height*.5+1)*.5;
      wall.tone.value.lerp(activePrint?.tone||charcoal,speed*.6);
      renderer.clearDepth();renderer.render(stage,camera);
      if(s!=='music'){
        const half=selectedPeer?0:Math.min(5,Math.ceil(aspect/.56));
        const source=railSelection(position,list[s].length);
        // Prioritize centre and immediate neighbours over offscreen art.
        for(let n=0;n<=half*2;n++){
          const slot=source+(n%2?(n+1)/2:-n/2),record=list[s][slot];
          if(!record)continue;
          const value=art.request(record,s),model=hero[n];model.show(value);
          if(!model.node.visible)continue;
          const offset=slot-position,centreItem=slot===index;
          const path=caseTravel(offset,aspect,q,centreItem,reader);
          if(path.opacity===0){model.node.visible=false;continue;}
          const last=model.node.userData;
          if(last.slot!==slot){last.lift=0;last.slot=slot;}
          last.lift=lerp(last.lift,slot===focus&&!drag?1:0,speed);
          const tilt=last.lift;
          model.node.scale.setScalar(path.height);
          model.node.position.set(path.x,path.y+tilt*.042,path.z+tilt*.113);
          model.node.rotation.set(path.lean+y*.096*tilt,
            path.angle+clamp(x*aspect-path.x,-.36,.36)*.32*tilt,path.bank,'YXZ');
          model.shell.rotation.y=centreItem?turn:0;
          model.shine.material.opacity=.27+tilt*.24+Math.abs(Math.sin(model.shell.rotation.y))*.43;
          model.floor.position.set(.005,-.499-tilt*.026,0);
          model.floor.scale.set(1.065,.405,1);
          model.floor.material.opacity=path.opacity*(.96-tilt*.21);
          model.floor.rotation.x=-Math.PI/2;
          const side=centreItem&&turn>Math.PI/2?value.back:value.front;
          model.reflect(side,.51*path.opacity*(1-.87*tilt)*Math.pow(Math.cos(model.shell.rotation.y),4),
            (keyPose.y-keyPose.height*.5)*1.426);
          const hit=centreItem&&turn>Math.PI/2?model.back:model.face;
          hit.userData.slot=slot;visible.push(hit);
        }
        if(activePrint?.back&&$('turn').hidden){
          $('turn').hidden=false;$('turn').textContent=flip?'Show front':'Turn over';
        }
      }
    }
    renderer.clearDepth();renderer.render(scene,camera);
    const view=selectedPeer?'peer':section||'desk';
    if(canvas.dataset.view!==view)canvas.dataset.view=view;
    if(show){
      const state=section==='music'||art.peek(current()?.id)?.front?'ready':'waiting';
      if(canvas.dataset.print!==state)canvas.dataset.print=state;
    }else if(canvas.dataset.print)delete canvas.dataset.print;
  }
  return {layout,connect,draw,media,enter,back,peer,
    coverFor(kind){
      const entry=list[kind]?.[positions[kind]];
      if(!entry||!art)return;
      const item=art.peek(entry.id)||art.request(entry,kind);
      return item?.front?.image;
    },
    interior(renderer,view,state){
      return objects?.room(renderer,view,{...state,moves,hover,chosen:keys.indexOf(section||from),
        q:smooth(amount),show:!$('portals').hidden,models:objects.ready&&document.body.dataset.objects!=='cases'});
    },
    get full(){return amount===1&&active();},
    get kinetic(){return hover>=0&&!active()&&objects?.ready||active()&&section==='music';},
    get active(){return active();},
    get view(){return selectedPeer?'peer':section||'desk';},
    get textures(){return art?.size||0;},
    get objects(){return objects?.ready?3:0;},
    selected(){
      if(document.body.dataset.space!=='passage'&&section&&section!=='music'&&!selectedPeer&&current())return {section,id:current().id};
    },
    dispose(){
      clearTimeout(errorTimer);clearTimeout(reverseTimer);art?.dispose();objects?.dispose();
      releases(scene);releases(stage);
    }};
}
