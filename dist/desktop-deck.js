// A small, original two-spool field player. This scene is shared with
// the optional offline Windows wallpaper. It has no network or device APIs.
import * as T from './vendor/three.module.js';
import { environment, texture } from './studio-sets.js';
import { sheet, rng, tones, lightMap } from './set-art.js';
import { releases } from './release-scene.js';

function face(back=false,cover,title) {
  const c=sheet(1000,1240), rand=rng(1998);
  const alloy=c.createLinearGradient(0,0,855,1210);
  for(const [a,col] of [[0,'#adb3bc'],[.16,'#eef0ee'],[.38,'#a8a8ab'],[.55,'#f4ede2'],[.79,'#cbc7c0'],[1,'#999699']])
    alloy.addColorStop(a,col);
  c.fillStyle=alloy;c.fillRect(0,0,1000,1240);
  for(let i=0;i<4600;i++){
    c.fillStyle=rand()<.4?'#110c160a':'#fffefb18';
    c.fillRect(rand()*1300-430,rand()*1240,rand()*880,.86);
  }
  const ink='#1b1c23',accent='#e6421c';
  function block(x,y,w,h,color,r=0){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
  }
  function label(s,x,y,size,weight=660,col=ink,family='"Segoe UI",sans-serif'){
    c.fillStyle=col;c.font=weight+' '+size+'px '+family;c.fillText(s,x,y);
  }
  if(back){
    if(cover){
      label('GOSTER    /    SIDE B',75,101,42,850);
      label('STEREO',765,98,34,720,accent);
      block(72,144,856,856,ink,22);
      c.save();
      c.beginPath();c.roundRect(87,159,826,826,14);c.clip();
      const size=Math.min(cover.naturalWidth,cover.naturalHeight);
      c.drawImage(cover,(cover.naturalWidth-size)*.5,(cover.naturalHeight-size)*.5,size,size,87,159,826,826);
      c.restore();
      label('ON TAPE     •     01',77,1064,32,680,accent,'Consolas');
      c.fillStyle=ink;c.font='750 58px "Segoe UI",sans-serif';
      const line=Array.from(title);
      while(line.length&&c.measureText(line.join('')).width>810)line.pop();
      c.fillText(line.join('')+(line.length<Array.from(title).length?'…':''),72,1140,856);
      return c.canvas;
    }
    label('GOSTER',60,142,82,900);
    label('HOME    /    PORTABLE SYSTEM',64,193,29);
    block(65,248,870,3,ink);
    for(let i=0;i<27;i++)block(66+33*i,271,15,rand()*280+100,i%3===0?accent:ink,6);
    label('G–01',46,887,308,850);
    label('DESIGN SERIES      •      TWO CHANNEL',69,962,35);
    label('01     02     03     04     05     06',69,1140,38,700,ink,'Consolas');
    return c.canvas;
  }
  label('GOSTER',56,124,75,880);
  label('G–01',767,119,59,760);
  label('STEREO  /  HOME EDITION',61,174,28);
  block(60,217,880,3,ink);
  block(57,248,887,535,'#fff8e4',59);
  block(57,246,887,531,ink,59);
  block(62,252,877,520,'#555662',54);
  block(69,258,863,506,'#14141d',48);
  block(86,275,828,469,'#090c11',36);
  label('A',127,363,45,800,'#edebe1');
  block(187,337,455,6,'#f5ede4');
  block(650,337,95,6,'#ff9b21');block(752,337,95,6,'#ff4e2e');
  label('HI–FI',743,701,34,700,'#fff7ed');
  label('01',133,701,31,700,'#fff7ed','Consolas');
  for(let i=0;i<31;i++)block(225+i*15,662,2,i%5?12:24,'#9798a0');
  for(let i=0;i<4;i++)block(0,834+i*11,1000,6,['#faac14','#fb791c','#f53d19','#bb2525'][i]);
  label('AUTO REVERSE',58,952,34,800);
  label('2 × 45',754,952,36,700,ink,'Consolas');
  block(58,988,596,155,'#f7f3e7',18);
  block(58,982,596,155,'#12131b',18);
  for(let i=0;i<15;i++)for(let j=0;j<10;j++){
    const x=703+i*16,y=993+j*15;
    block(x,y+1.7,10,11,'#ede7de',6);block(x,y,10,10,'#363232',6);
  }
  return c.canvas;
}
function reflection() {
  const c=sheet(512,256);
  const g=c.createLinearGradient(0,0,443,189);
  for(const [a,col] of [[0,'#a8cfff1f'],[.45,'#bed5ff44'],[.46,'#bdd8ff14'],[.63,'#aaaaff00'],[.85,'#fde3c708'],[1,'#fff8ec34']])g.addColorStop(a,col);
  c.fillStyle=g;c.beginPath();c.roundRect(0,0,512,256,22);c.fill();
  return c.canvas;
}
const metal=(color,shininess=47,extra={})=>new T.MeshPhongMaterial({color,shininess,specular:'#80828c',...extra});
function object(parent,geo,mat,x=0,y=0,z=0) {
  const m=geo?new T.Mesh(geo,mat):new T.Group();
  m.position.set(x,y,z);parent.add(m);return m;
}
function slab(parent,w,h,d,r,m,x,y,z,b=.018){
  const s=new T.Shape(),x1=-w/2,x2=w/2,y1=-h/2,y2=h/2;
  s.moveTo(x1+r,y1);s.lineTo(x2-r,y1);s.quadraticCurveTo(x2,y1,x2,y1+r);
  s.lineTo(x2,y2-r);s.quadraticCurveTo(x2,y2,x2-r,y2);
  s.lineTo(x1+r,y2);s.quadraticCurveTo(x1,y2,x1,y2-r);
  s.lineTo(x1,y1+r);s.quadraticCurveTo(x1,y1,x1+r,y1);
  const geometry=new T.ExtrudeGeometry(s,{depth:d,curveSegments:6,bevelThickness:b,bevelSize:b,bevelSegments:3});
  return object(parent,geometry,m,x,y,z-d/2);
}
const panel=(p,w,h,m,...pos)=>object(p,new T.PlaneGeometry(w,h),m,...pos);
function disc(p,r,d,m,...pos){
  const mesh=object(p,new T.CylinderGeometry(r,r,d,48),m,...pos);
  mesh.rotation.x=Math.PI/2;return mesh;
}
function cord(parent,points,r,material){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  return object(parent,new T.TubeGeometry(curve,145,r,10),material);
}
function machine(view) {
  const shell=object(view);
  const charcoal=metal('#1b1c22',23),dark=metal('#080910'),silver=metal('#dbd8cf',67);
  const chrome=metal('#727579',113),copper=metal('#ca9c68',89),orange=metal('#fa4818',26);
  const warm=new T.MeshBasicMaterial({color:'#ff6234'});
  // Seamed back, floating mid-frame, gasket, hinged brushed front plate.
  slab(shell,3.25,4.02,.25,.18,charcoal,0,0,-.26,.043);
  slab(shell,3.28,4.04,.035,.17,chrome,0,0,-.109);
  slab(shell,3.25,4.01,.21,.17,dark,0,0,.031);
  slab(shell,3.29,4.07,.19,.16,silver,0,0,.259,.034);
  const front=panel(shell,3.21,3.98,metal('#fff',62,{map:texture(face()),specular:'#5e5f60'}),0,0,.394);
  front.material.map.anisotropy=6;
  const rear=panel(shell,3.06,3.81,metal('#fff',45,{map:texture(face(true))}),0,0,-.435);
  rear.rotation.y=Math.PI;
  const spools=[];
  for(const sign of [-1,1]){
    const reel=object(shell,null,null,.675*sign,.34,.397);
    disc(reel,.43,.007,dark,0,0,0);
    disc(reel,.402,.014,chrome,0,0,.008);
    disc(reel,.378,.014,charcoal,0,0,.016);
    for(let ring=0;ring<4;ring++)
      object(reel,new T.TorusGeometry(.353-ring*.019,.004,4,52),ring%2?dark:chrome,0,0,.025);
    disc(reel,.264,.015,silver,0,0,.032);
    disc(reel,.201,.017,dark,0,0,.039);
    const spin=object(reel,null,null,0,0,.055);
    spools.push(spin);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      object(spin,new T.BoxGeometry(.088,.082,.028),silver,.168*Math.cos(a),.168*Math.sin(a),0).rotation.z=a;
    }
    disc(spin,.083,.032,chrome,0,0,-.008);
    disc(spin,.056,.022,copper,0,0,.006);
    disc(spin,.026,.02,dark,0,0,.012);
    disc(spin,.018,.01,warm,0,.23,.002);
    for(const y of [-1.9,1.9]){
      const x=1.482*sign;
      disc(shell,.047,.012,charcoal,x,y,.396);
      disc(shell,.037,.012,chrome,x,y,.402);
      object(shell,new T.BoxGeometry(.056,.012,.009),dark,x,y,.408).rotation.z=y*sign*.49;
    }
  }
  const glass=new T.MeshBasicMaterial({transparent:true,map:texture(reflection()),depthWrite:false});
  panel(shell,2.71,1.535,glass,0,.355,.48);
  const lcd=sheet(644,128),screen=texture(lcd.canvas);
  panel(shell,1.785,.365,new T.MeshBasicMaterial({map:screen}),-.461,-1.408,.405);
  let printed='';
  function update(text,playing,progress){
    const key=text+':'+playing+':'+Math.floor(progress*26);
    if(printed===key)return;
    printed=key;
    lcd.fillStyle='#0c1114';lcd.fillRect(0,0,644,128);
    lcd.font='bold 55px Consolas, monospace';lcd.fillStyle='#b1ffe0';
    lcd.shadowColor='#74ffac';lcd.shadowBlur=5;
    const chars=Array.from(text||'GOSTER');
    lcd.fillText(chars.length>18?chars.slice(0,17).join('')+'…':text,5,69,630);
    lcd.shadowBlur=0;
    for(let i=0;i<26;i++){
      lcd.fillStyle=i<Math.floor(progress*26)?(i>21?'#ff7946':'#6adfb7'):'#273431';
      lcd.fillRect(i*24+7,94,19,11);
    }
    screen.needsUpdate=true;
  }
  slab(shell,.074,.074,.017,.024,warm,1.034,1.474,.404,.005);
  // Play key and lock sliders on the long edge.
  for(const [i,y] of [1.27,.53,-.067,-.693].entries()){
    slab(shell,.124,i===0?.68:.46,.33,.045,dark,1.677,y,-.077);
    slab(shell,.122,i===0?.606:.384,.293,.048,i===0?orange:chrome,1.735,y,-.077);
    for(let j=0;j<5;j++)object(shell,new T.BoxGeometry(.024,.011,.24),i===0?copper:silver,1.811,y+j*.053-.1,-.077);
  }
  const knob=object(shell,null,null,1.14,2.138,-.043);
  object(knob,new T.CylinderGeometry(.254,.255,.201,48),chrome);
  object(knob,new T.CylinderGeometry(.218,.228,.21,48),charcoal);
  for(let j=0;j<32;j++){
    const a=j*Math.PI/16;
    object(knob,new T.BoxGeometry(.033,.14,.021),silver,.252*Math.sin(a),0,.252*Math.cos(a)).rotation.y=a;
  }
  object(knob,new T.BoxGeometry(.022,.012,.135),warm,0,.109,.137);
  object(shell,new T.CylinderGeometry(.126,.126,.188,32),copper,-.94,2.053,-.08);
  object(shell,new T.CylinderGeometry(.138,.137,.326,32),dark,-.94,2.28,-.08);
  for(let j=0;j<5;j++)object(shell,new T.CylinderGeometry(.098,.109,.046,32),charcoal,-.94,2.47+j*.053,-.08);
  cord(shell,[[-.94,2.57,-.08],[-.958,2.96,-.15],[-1.2,3.32,-.2],[-1.73,3.43,-.28],
    [-2.23,3.01,-.45],[-2.29,1.67,-.87],[-2.1,-.9,-1.2],[-1.6,-2.3,-1.67],[.44,-3.42,-1.8],[2.1,-4.9,-2.4],[3,-8,-2.7],[4,-24,-3.2]],.052,charcoal);
  const blank=rear.material.map.image;
  function sleeve(image,title){
    rear.material.map.image=image?face(true,image,title):blank;
    rear.material.map.needsUpdate=true;
  }
  return { shell,spools,knob,update,sleeve };
}

export function mount(canvas,{wallpaper=false,room='kowloon',failed=()=>{},onSide=()=>{}}={}) {
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.autoClear=false;
  const camera=new T.PerspectiveCamera(36.87,1,.05,90);
  camera.position.z=9;
  const view=new T.Scene(),events=new AbortController(),{signal}=events;
  const rig=machine(view);
  const main=new T.DirectionalLight('#fff3de',1.74),rim=new T.DirectionalLight('#f78d7b',2.59);
  const edge=new T.DirectionalLight('#cceeff',1.29);
  rim.position.set(5,1.5,-1.4);edge.position.set(-5,1,-.8);
  view.add(main,rim,edge,new T.HemisphereLight('#fffaf6','#a8a4bd',1.36));
  const shadow=panel(view,5,6.9,new T.MeshBasicMaterial({map:texture(lightMap('#030412',true)),transparent:true,
    opacity:.67,depthWrite:false}),0,0,-1.2);
  let frame=0,timer=0,elapsed=0,touch=0,last=0,x=0,y=0,u=0,v=0,r=0,spin=0,drag;
  let width=0,height=0,screen='desk',back,renderRoom,paused=false,turns=0;
  let track='',playing=false,progress=0,visible=true,staticFrame=false,frameRate=20;
  function schedule(){
    if(!frame&&!document.hidden&&!paused&&!signal.aborted)frame=requestAnimationFrame(frameAt);
  }
  function wake(){touch=performance.now();clearTimeout(timer);schedule();}
  function background(key){
    if(!tones[key])return;
    releases(back);back=new T.Scene();
    room=key;
    renderRoom=environment({scene:back,camera},room,true);
    rim.color.set(tones[key][3]);edge.color.set(tones[key][2]);
    canvas.dataset.room=room;
    wake();
  }
  function frameAt(now){
    frame=0;clearTimeout(timer);
    if(signal.aborted||paused||document.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
    const dt=Math.max(.001,Math.min(.12,(now-last)/1000)),still=motion.matches||staticFrame;
    last=now;
    if(!still)elapsed+=dt;
    const rate=still?1:1-Math.exp(-dt*8.9);
    x+=((still?0:u)-x)*rate;y+=((still?0:v)-y)*rate;
    r+=(turns-r)*rate;
    if(width!==canvas.clientWidth||height!==canvas.clientHeight){
      width=canvas.clientWidth;height=canvas.clientHeight;
      renderer.setDrawingBufferSize(width,height,Math.min(devicePixelRatio,2,Math.sqrt((wallpaper?2050000:3000000)/(width*height))));
      camera.aspect=width/height;camera.updateProjectionMatrix();
    }
    const aspect=camera.aspect,narrow=(!wallpaper&&width<740)||aspect<1;
    const t=elapsed,base=wallpaper?.89:screen==='music'?.975:.86;
    renderRoom({time:t,x,y,aspect});
    const scale=narrow?Math.min(.43,aspect*.81):Math.min(base,.536*aspect);
    const at=narrow?.49*aspect:1.21*aspect;
    rig.shell.position.set(at,narrow?1.06:.15+Math.sin(t*.7)*.054,0);
    rig.shell.scale.setScalar(scale);
    rig.shell.rotation.set(.16+.085*y-.069*Math.cos(t*.55),-.31+x*.31+r+Math.sin(t*.54)*.104,-.13-.055*x+Math.cos(t*.71)*.048,'YXZ');
    shadow.position.x=at+.1;shadow.position.y=rig.shell.position.y-.35;shadow.scale.setScalar(scale*1.16);
    main.position.set(-2.9+x*3,3.85-y*4,4);
    rig.knob.rotation.y=progress*5;
    if(playing&&!still)spin+=dt*2.45;
    rig.spools[0].rotation.z=-spin;rig.spools[1].rotation.z=-spin*.85+.2;
    const time=new Date(),pad=n=>String(n).padStart(2,'0');
    rig.update(track||('SIDE A  •  '+pad(time.getHours())+':'+pad(time.getMinutes())),playing,
      track?progress:(time.getMinutes()+time.getSeconds()/60)/60);
    try{
      renderer.clear();renderer.render(back,camera);
      if(visible){renderer.clearDepth();renderer.render(view,camera);}
      canvas.dataset.rendered=visible?'deck':'wall';
    }catch{dispose();failed();return;}
    // Once the dock settles, spend very little GPU time in the background.
    if(still||!visible)return;
    timer=setTimeout(schedule,wallpaper?1000/frameRate:now-touch<800?10:playing?27:61);
  }
  function dispose(){
    if(signal.aborted)return;
    events.abort();size.disconnect();clearTimeout(timer);cancelAnimationFrame(frame);
    releases(view);releases(back);renderer.dispose();renderer.forceContextLoss();
  }
  const size=new ResizeObserver(wake);size.observe(canvas);
  const movement=e=>{
    const b=canvas.getBoundingClientRect();
    u=(e.clientX-b.left)*2/b.width-1;v=(e.clientY-b.top)*2/b.height-1;
    if(drag&&drag.pointer===e.pointerId)turns=drag.start+(e.clientX-drag.x)*.012;
    if(visible)wake();
  };
  if(!wallpaper)canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    drag={x:e.clientX,start:turns,pointer:e.pointerId};canvas.setPointerCapture(e.pointerId);wake();
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>{
    if(!drag)return;drag=null;turns=Math.round(turns/Math.PI)*Math.PI;onSide(Math.cos(turns)<0);wake();
  },{signal});
  window.addEventListener('pointermove',movement,{signal,passive:true});
  canvas.addEventListener('webglcontextlost',()=>{dispose();failed();},{signal});
  document.addEventListener('visibilitychange',wake,{signal});
  motion.addEventListener('change',wake,{signal});
  background(room);
  return {
    dispose,background,
    fps(value){frameRate=Math.min(30,Math.max(1,Number(value)||20));},
    still(value){staticFrame=value;wake();},
    flip(){turns+=Math.PI;onSide(Math.cos(turns)<0);wake();},
    sleeve(image,title){rig.sleeve(image,title);canvas.dataset.art=String(!!image);wake();},
    busy(flag){paused=flag;if(!flag)wake();},
    page(name){
      screen=name;visible=['desk','music'].includes(screen);wake();
    },
    sync(label,active,amount){
      const changed=track!==label||playing!==active;
      track=label;playing=active;progress=amount;
      if(visible&&(changed||motion.matches||staticFrame))schedule();
    },
  };
}
