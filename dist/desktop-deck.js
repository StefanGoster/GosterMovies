// A small, original two-spool field player. This scene is shared with
// the native and offline Windows wallpapers. It has no network or device APIs.
import * as T from './vendor/three.module.js';
import { environment, texture } from './studio-sets.js';
import { sheet, rng, tones, lightMap } from './set-art.js';
import {hardware,placePortable,leadPath,jacketTop} from './player-motion.js';
import { table,contactShadow } from './listening-room.js';
import { studioLight } from './studio-light.js';
import { classicPlayer } from './classic-player.js';
import { recordPlayer } from './record.js';
import { releases } from './release-scene.js';

function face(back=false,cover,title) {
  const c=sheet(1500,1860), rand=rng(1998);c.scale(1.5,1.5);
  const alloy=c.createLinearGradient(0,0,855,1210);
  for(const [a,col] of [[0,'#bdb5a9'],[.16,'#eef0ee'],[.38,'#a8a8ab'],[.55,'#f4ede2'],[.79,'#cbc7c0'],[1,'#999699']])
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
    if(cover&&Math.min(cover.naturalWidth,cover.naturalHeight)>=475){
      block(72,144,856,856,ink,22);
      c.save();
      c.beginPath();c.roundRect(87,159,826,826,14);c.clip();
      const size=Math.min(cover.naturalWidth,cover.naturalHeight);
      c.drawImage(cover,(cover.naturalWidth-size)*.5,(cover.naturalHeight-size)*.5,size,size,87,159,826,826);
      c.restore();
      c.fillStyle=ink;c.font='750 58px "Segoe UI",sans-serif';
      const line=Array.from(title||'');
      while(line.length&&c.measureText(line.join('')).width>810)line.pop();
      c.fillText(line.join('')+(line.length<Array.from(title||'').length?'…':''),72,1140,856);
      return c.canvas;
    }
    for(let i=0;i<9;i++){
      const x=359+i%3*135,y=495+Math.floor(i/3)*91;
      for(let j=0;j<5;j++)block(x+j*15,y,7,48,'#333131',4);
    }
    return c.canvas;
  }
  // Horizontal front transport inspired by the 1981 WM-2. The printed
  // guides align with the physical buttons and bearings, in case space.
  label('STEREO',69,131,52,770,ink,'Bahnschrift, sans-serif');
  label('CASSETTE PLAYER',74,165,20,540,ink,'Bahnschrift, sans-serif');
  block(69,194,862,2,'#ffffff');block(69,196,862,3,'#28211f');
  label('BATT',763,162,18,680);
  block(827,136,53,33,'#646261',12);block(830,139,47,27,ink,10);
  block(61,237,878,541,'#fffbe7',45);
  block(60,232,880,540,ink,45);block(65,238,870,526,'#736c61',41);
  block(71,243,858,514,'#262629',35);
  const transparent=c.createLinearGradient(0,289,840,765);
  transparent.addColorStop(0,'#14151a');transparent.addColorStop(.52,'#302c26');transparent.addColorStop(1,'#0c0b09');
  block(80,253,840,494,transparent,29);
  block(134,317,726,339,'#080706',25);block(147,329,703,319,'#1b1614',20);
  for(const [i,color] of ['#f3cc68','#ee9047','#dc582c'].entries())
    block(134,279+7*i,728,5,color);
  for(let i=0;i<27;i++)block(303+i*15,685,2,i%5?12:25,'#cdcab2');
  label('A',154,713,32,670,'#ebdfc8','Bahnschrift, sans-serif');
  label('90',806,714,36,710,'#ebdfc8','Bahnschrift, sans-serif');
  block(68,834,864,124,'#f9f8f5',13);block(68,828,864,126,'#191918',13);
  block(73,835,854,113,'#302d2a',9);
  block(68,1014,864,154,'#fff8e9',15);block(68,1009,864,150,'#171718',15);
  block(75,1017,850,134,'#090807',12);
  block(47,1189,891,2,'#1715156a');
  return c.canvas;
}
function reflection() {
  const c=sheet(512,256);
  const g=c.createLinearGradient(0,0,443,189);
  for(const [a,col] of [[0,'#ffe3c01f'],[.45,'#ffeaca44'],[.46,'#ffe9c214'],[.63,'#ffebcc00'],[.85,'#fde3c708'],[1,'#fff8ec34']])g.addColorStop(a,col);
  c.fillStyle=g;c.beginPath();c.roundRect(0,0,512,256,22);c.fill();
  return c.canvas;
}
const metal=(color,shininess=47,extra={})=>new T.MeshPhongMaterial({color,shininess,specular:'#8c857d',...extra});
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
// One swept tube, resampled in place. Carry the previous radial axis
// forward to avoid twisting the normals on the bends.
function headphoneLead(parent){
  const profile=hardware.classic;
  const n=104,sides=9;
  const points=leadPath(profile,new T.Matrix4()).map(p=>new T.Vector3(...p));
  const spline=new T.CatmullRomCurve3(points),geom=new T.TubeGeometry(spline,n,.03,sides);
  const {position,normal}=geom.attributes;
  for(const b of [position,normal])b.setUsage(T.DynamicDrawUsage);
  const lead=object(parent,geom,metal('#eee',34));
  lead.frustumCulled=false;
  const axis=new T.Vector3(),across=new T.Vector3(),up=new T.Vector3(),p=new T.Vector3(),delta=new T.Vector3();
  const curve=Array.from({length:n+1},()=>new T.Vector3());
  const circle=Array.from({length:sides+1},(_,i)=>{
    const a=i*Math.PI*2/sides;return [-Math.cos(a),Math.sin(a)];
  });
  return (type,device,inside)=>{
    lead.visible=!!hardware[type]?.jack&&!inside?.fixedCable;
    if(!lead.visible)return;
    const spec=hardware[type],r=spec.radius*device.scale.x;
    lead.material.color.set(type==='classic'?'#eeede7':'#1f2026');
    if(inside){
      const top=points[0].fromArray(spec.jack).applyMatrix4(device.matrixWorld);
      const scale=device.scale.x;
      for(let i=1;i<points.length;i++){
        const a=i/(points.length-1),b=Math.min(1,a*3.4);
        const elevation=(1-Math.cos(b*Math.PI))*.5;
        points[i].set(top.x+spec.side*scale*(.284*elevation+.48*a*a),
          top.y+scale*(.394*Math.sin(b*Math.PI)-4.4*a*a*a),
          top.z-scale*(.98*elevation+1.14*a*a));
      }
    }else leadPath(spec,device.matrixWorld).forEach((v,i)=>points[i].fromArray(v));
    for(let i=0;i<=n;i++)spline.getPoint(i/n,curve[i]);
    across.set(1,0,0);
    for(let i=0;i<=n;i++){
      axis.subVectors(curve[Math.min(n,i+1)],curve[Math.max(i-1,0)]).normalize();
      up.crossVectors(axis,across).normalize();across.crossVectors(up,axis);
      for(let j=0;j<=sides;j++){
        const k=i*(sides+1)+j;
        delta.copy(across).multiplyScalar(circle[j][0]).addScaledVector(up,circle[j][1]);
        p.copy(curve[i]).addScaledVector(delta,r);
        normal.setXYZ(k,delta.x,delta.y,delta.z);position.setXYZ(k,p.x,p.y,p.z);
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
  };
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
  const spools=[],rolls=[];
  const tape=metal('#4b3022',58,{specular:'#755243'});
  for(const sign of [-1,1]){
    const reel=object(shell,null,null,.675*sign,.34,.397);
    disc(reel,.446,.007,dark,0,0,.002);
    disc(reel,.427,.008,charcoal,0,0,.009);
    const roll=object(reel);rolls.push(roll);
    disc(roll,.414,.012,tape,0,0,.022);
    for(let ring=0;ring<5;ring++)
      object(roll,new T.TorusGeometry(.409-ring*.029,.006,6,76),ring%2?dark:tape,0,0,.03);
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
  const lcd=sheet(844,128),screen=texture(lcd.canvas);
  screen.anisotropy=4;
  panel(shell,2.63,.364,new T.MeshBasicMaterial({map:screen}),0,-1.492,.414);
  const control=metal('#36343a',36),white=new T.MeshBasicMaterial({color:'#eadfd3'});
  const keys=[];
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.677;
    const key=object(shell,null,null,x,-.862,.41);
    keys.push(key);
    slab(key,.629,.303,.086,.035,i===1?orange:control,0,0,0,.012);
    slab(key,.569,.009,.006,.003,i===1?copper:chrome,0,-.121,.056,.002);
    if(i===3)for(const x of [-.038,.038])slab(key,.038,.113,.006,.005,white,x,0,.057,.001);
    else{
      const color=i===1?dark:white;
      for(const dx of i===1?[0]:[-.061,.061]){
        const mark=new T.Shape();
        mark.moveTo(-.049,-.065);mark.lineTo(.062,0);mark.lineTo(-.049,.065);mark.closePath();
        object(key,new T.ShapeGeometry(mark),color,dx,0,.057).rotation.z=i===0?Math.PI:0;
      }
    }
  }
  const pilot=new T.MeshBasicMaterial({color:'#792618'});
  slab(shell,.093,.048,.012,.018,pilot,1.131,1.498,.407,.004);
  let printed='';
  function update(text,playing,progress,glint=0){
    // The tape changes sides as the playing position moves. A paused
    // player keeps both spools fixed even when light crosses the glass.
    rolls[0].scale.setScalar(Math.sqrt(1-progress*.57));
    rolls[1].scale.setScalar(Math.sqrt(.43+progress*.57));
    keys[1].position.z=playing?.39:.41;
    pilot.color.set(playing?'#ff4928':'#74261a');
    glass.opacity=.59+glint*.39;
    glass.map.offset.x=glint*.034;
    const key=text+':'+playing+':'+Math.floor(progress*26);
    if(printed===key)return;
    printed=key;
    lcd.fillStyle='#0c1114';lcd.fillRect(0,0,844,128);
    lcd.font='550 57px Bahnschrift, sans-serif';lcd.fillStyle='#ffdb9b';
    lcd.shadowColor='#ffaf49';lcd.shadowBlur=5;
    const chars=Array.from(text||'');
    while(chars.length&&lcd.measureText(chars.join('')).width>771)chars.pop();
    lcd.fillText(chars.join('')+(chars.length<Array.from(text).length?'…':''),15,68,812);
    lcd.shadowBlur=0;
    for(let i=0;i<26;i++){
      lcd.fillStyle=i<Math.floor(progress*26)?(i>21?'#ff7946':'#ffca63'):'#302519';
      lcd.fillRect(i*31+15,94,26,10);
    }
    screen.needsUpdate=true;
  }
  // Hold and tape selector on the long edge.
  for(const [i,y] of [1.27,.53].entries()){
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

  const blank=rear.material.map.image;
  function sleeve(image,title){
    rear.material.map.image=image?face(true,image,title):blank;
    rear.material.map.needsUpdate=true;
  }
  const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,0,1),-.459);
  function buttonAt(e,canvas,camera){
    const b=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX-b.left)*2/b.width-1,1-(e.clientY-b.top)*2/b.height),camera);
    const local=ray.ray.clone().applyMatrix4(shell.matrixWorld.clone().invert());
    if(local.direction.z>=-.01)return '';
    const point=local.intersectPlane(plane,new T.Vector3());
    if(!point||Math.abs(point.y+.862)>.21)return '';
    const index=Math.round(point.x/.677+1.5);
    return ['previous','play','next','pause'][index]||'';
  }
  return { shell,spools,knob,update,sleeve,buttonAt };
}

export function mount(canvas,{wallpaper=false,station,room='reading',failed=()=>{},onSide=()=>{},playerAction=()=>{},announce=()=>{}}={}) {
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:!!station,powerPreference:wallpaper?'high-performance':'low-power'});
  const gl=renderer.getContext();
  const samples=gl.getParameter(gl.SAMPLES);
  canvas.dataset.samples=String(samples);
  renderer.autoClear=false;
  renderer.info.autoReset=false;
  const camera=new T.PerspectiveCamera(36.87,1,.05,90);
  camera.position.z=9;
  const view=new T.Scene(),events=new AbortController(),{signal}=events;
  const rig=machine(view),lead=headphoneLead(view);
  // All three machines share one context. Allocate switches on demand.
  let instrument='deck',record,classic,touching=false,roomOnly=false;
  let albumArt,artist='',duration=0,releaseLighting;
  camera.updateMatrixWorld();
  const main=new T.DirectionalLight('#fff3de',1.74),rim=new T.DirectionalLight('#ffaf69',2.59);
  const edge=new T.DirectionalLight('#ffd7a9',1.29);
  rim.position.set(5,1.5,-1.4);edge.position.set(-5,1,-.8);
  view.add(main,rim,edge,new T.HemisphereLight('#fffaf6','#b8a797',1.36));
  const shadow=panel(view,4.36,5.45,contactShadow(1,1,.153,.077),0,0,jacketTop+.01);
  const dark=panel(view,4.6,5.62,contactShadow(1,1,.064,.062),0,0,jacketTop+.016);
  let gripTime=-1000,frame=0,timer=0,elapsed=0,touch=0,last=0,x=0,y=0,u=0,v=0,r=0,spin=0,drag;
  let width=0,height=0,screen='desk',back,renderRoom,paused=false,turns=0;
  let track='',musicState='',trackId='',playing=false,progress=0,visible=true,staticFrame=false,frameRate=60,due=0;
  // Count completed WebGL submissions, not just callbacks. Only numbers
  // from the last sample are retained. The main app does no sampling.
  const spans=new Float32Array(480);
  let count=0,started=0,cpu=0,latest={},quality=1,misses=0,resting=false;
  function sample(now,wallTime,rate){
    if(!started){started=now;return;}
    spans[count++]=now-last;cpu+=performance.now()-wallTime;
    if(now-started<2875&&count<spans.length)return;
    const sorted=spans.slice(0,count).sort();
    const fps=count*1000/(now-started);
    latest={rate:fps,p95:sorted[Math.floor(.95*(count-1))],max:sorted[count-1],frames:count,
      late:sorted.filter(ms=>ms>1550/rate).length,cpu:cpu/count,width:canvas.width,height:canvas.height,
      calls:renderer.info.render.calls,limit:rate,device:instrument,samples};
    if(rate>=60&&!station?.full){
      misses=fps<rate*.87?Math.max(misses,0)+1:fps>=rate*.98?Math.min(misses,0)-1:0;
      if(misses>=2&&quality>.57){quality=Math.max(.57,quality*.8);width=0;misses=0;}
    }
    started=now;count=cpu=0;
  }
  function resetClock(){
    started=count=cpu=last=due=0;
  }
  function schedule(){
    if(!frame&&!document.hidden&&!paused&&!signal.aborted)frame=requestAnimationFrame(frameAt);
  }
  function wake(){touch=performance.now();resting=false;if(!wallpaper)due=0;clearTimeout(timer);schedule();}
  station?.connect(canvas,wake,signal);
  function background(key){
    if(!tones[key])return;
    renderRoom?.dispose?.();releaseLighting?.();releases(back);back=new T.Scene();
    room=key;
    releaseLighting=studioLight(view,room);
    renderRoom=roomOnly?{tick:environment({scene:back,camera,refresh:wake},room,true)}:table(back,room,wake,wallpaper);
    renderRoom.sleeve?.(albumArt);
    canvas.dataset.pack=roomOnly?'room':'waiting';
    const selection=renderRoom;
    selection.ready?.then(ok=>{
      if(selection===renderRoom&&!signal.aborted){canvas.dataset.pack=ok?'studio':'built-in';wake();}
    });
    rim.color.set(tones[key][3]);edge.color.set(tones[key][2]);
    canvas.dataset.room=room;
    wake();
  }
  let carriage,unavailable=false,projection;
  function listeningPose(group){
    // Calibrated against the leather surface and the real plug exit.
    // The desk stays still. Input changes light and depresses the controls.
    group.position.set(-.15,-.585,.1998);
    group.rotation.set(0,0,.066);
    group.scale.setScalar(.7629);
  }
  listeningPose.fixedCable=true;
  function frameAt(now){
    frame=0;clearTimeout(timer);
    if(signal.aborted||paused||document.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
    if(due&&now<due-1.3){schedule();return;}
    const dt=last?Math.max(.001,Math.min(.066,(now-last)/1000)):1/Math.max(30,frameRate),still=motion.matches||staticFrame;
    const wallTime=performance.now();renderer.info.reset();
    if(!still)elapsed+=dt;
    const rate=still?1:1-Math.exp(-dt*8.9);
    if(!touching){x+=((still?0:u)-x)*rate;y+=((still?0:v)-y)*rate;}
    r+=(turns-r)*rate;
    if(width!==canvas.clientWidth||height!==canvas.clientHeight){
      width=canvas.clientWidth;height=canvas.clientHeight;
      renderer.setDrawingBufferSize(width,height,Math.min(devicePixelRatio,2,Math.sqrt((wallpaper?8294400*quality:3000000)/(width*height))));
      camera.aspect=width/height;camera.updateProjectionMatrix();
    }
    const aspect=camera.aspect,narrow=(!wallpaper&&width<740)||aspect<1;
    const t=elapsed,base=wallpaper?.915:screen==='music'?.839:.812;
    const showDesk=!station?.full;
    const hasCoach=window.gosterRide&&!unavailable;
    // A clean installation may have no local lighting pack yet. The
    // player must still composite over an independent user background.
    const ledge=!!(hasCoach&&narrow&&document.body.dataset.ledge==='yes');
    const ride=ledge||station&&(hasCoach||document.body.dataset.video)&&document.body.dataset.space==='passage';
    const needsRide=ride&&hasCoach&&(narrow||!projection);
    if(needsRide&&(!carriage||carriage.portrait!==narrow||carriage.ledge!==ledge)){
      carriage?.dispose();
      const next=carriage=window.gosterRide.passage(wake,narrow,ledge);
      next.ready.catch(error=>{
        // Switching views cancels assets belonging to the outgoing scene.
        // Only the scene that still owns the canvas can mark it as failed.
        if(signal.aborted||next!==carriage)return;
        canvas.dataset.loadError=error?.name||'load';
        console.error('Passage load failed',error?.message);
        unavailable=true;carriage.dispose();carriage=null;
        window.dispatchEvent(new Event('ride-failed'));wake();
      });
    }else if(!needsRide&&carriage){carriage.dispose();carriage=null;}
    if(needsRide&&!carriage.loaded)return;
    const interior=ride&&!ledge?listeningPose:showDesk&&station?.interior(renderer,view,{aspect,instrument,room,x,y,dt,still,time:t});
    if(showDesk&&(!ride||narrow)){
    if(!interior)renderRoom.tick(wallpaper?{time:0,x:0,y:0,aspect,instrument}: {time:t,x,y,aspect,instrument});
    const idle=!still&&wallpaper&&document.body.dataset.idle!=='off';
    const glint=idle?Math.pow(Math.max(0,Math.cos(t*Math.PI/5-.48)),7):0;
    const ray=idle?Math.pow(Math.max(0,Math.cos(t*Math.PI/30+1.26)),34):0;
    const scale=narrow?Math.min(wallpaper?.577:.508,aspect*.979):Math.min(base,.536*aspect);
    const at=narrow?0:1.21*aspect;
    const atY=narrow?(wallpaper?1.126:1.135):wallpaper?.109:.352;
    rig.shell.visible=instrument==='deck';
    shadow.visible=dark.visible=!interior&&instrument!=='room';
    if(classic){
      classic.group.visible=instrument==='classic';
      if(classic.group.visible)classic.tick({camera,canvas,still,x,y,dt,time:t,
        scale:narrow?(wallpaper?Math.min(.672,aspect*1.067):Math.min(.568,aspect*1.286)):Math.min(wallpaper?1.079:.916,aspect*.701),
        at,narrow,height:atY,turns:r,track:{title:track,id:trackId,artist,duration,playing,progress,status:musicState,poster:station?.coverFor},art:albumArt,room,interior});
    }
    if(record){
      record.group.visible=instrument==='vinyl';
      if(record.group.visible)record.tick({aspect,dt,still,x,y,playing,progress,time:t,wallpaper,height:atY,at,narrow});
    }
    const sway=wallpaper?0:1;
    rig.shell.rotation.set(.109+.059*y-sway*.069*Math.cos(t*.55),-.211+x*.215+r+sway*Math.sin(t*.54)*.104,-.102-.035*x+sway*Math.cos(t*.71)*.048,'YXZ');
    if(rig.shell.visible)placePortable(rig.shell,'deck',scale,at,atY,aspect,narrow,wallpaper);
    const device=classic?.group.visible?classic.group:record?.group.visible?record.group:rig.shell;
    if(interior&&instrument!=='classic')interior(device,r);
    device.updateMatrixWorld(true);
    lead(instrument,device,interior);
    const turn=instrument==='vinyl',skinny=instrument==='classic';
    const size=device.scale.x*(1-.61*Math.abs(Math.sin(r)));
    for(const m of [shadow,dark]){
      m.position.x=at*1.126+(m===shadow?.143:.031);m.position.y=atY*1.126-(m===shadow?.186:.049);
      m.rotation.z=device.rotation.z;
      m.scale.set(size*(skinny?.802:turn?1.45:1.12),device.scale.x*(turn?1.076:1.07),1);
      m.material.opacity=m===shadow?.75:.94;
    }
    main.intensity=interior?(document.body.dataset.lit==='off'&&!narrow?.27:1.19):1.74;rim.intensity=interior?1.99:2.59;
    if(ride){
      const phase=t*Math.PI*2/144;
      main.position.set(3.4+Math.sin(phase*4)*1.9+1.4*x,3.25-1.7*y,4.1);
      const light=carriage?.light??.75;
      main.intensity=1.11+.53*light;
      rim.intensity=1.24+.58*light;
    }else if(interior)main.position.set(-3.8,4.32,5.3);
    else main.position.set(-2.9+x*3,3.85-y*4,4);
    main.position.x+=glint*.83+ray*1.76;
    rim.intensity+=glint*.28+ray*.68;
    rig.knob.rotation.y=-.4;
    if(playing&&!still)spin+=dt*2.45;
    rig.spools[0].rotation.z=-spin;rig.spools[1].rotation.z=-spin*.85+.2;
    const time=new Date(),pad=n=>String(n).padStart(2,'0');
    if(rig.shell.visible)rig.update(track||(pad(time.getHours())+':'+pad(time.getMinutes())),playing,
      track?progress:(time.getMinutes()+time.getSeconds()/60)/60,glint);
    if(wallpaper&&rig.shell.visible&&window.wallDesk?.area&&(!canvas.dataset.grip||now-gripTime>110)){
      gripTime=now;
      const w=canvas.clientWidth,h=canvas.clientHeight,corners=[];
      for(const a of [-1,1])for(const b of [-1,1]){
        const p=new T.Vector3(a*1.63,b*2.01,.47).applyMatrix4(rig.shell.matrixWorld).project(camera);
        corners.push([(p.x+1)*w*.5,(1-p.y)*h*.5]);
      }
      const box=corners.reduce((v,[x,y])=>[Math.min(v[0],x),Math.min(v[1],y),Math.max(v[2],x),Math.max(v[3],y)],[w,h,0,0]);
      const rect=[Math.max(0,box[0]),Math.max(0,box[1]),Math.min(w,box[2]),Math.min(h,box[3])].map(Math.round);
      const grip=[rect[0],rect[1],rect[2]-rect[0],rect[3]-rect[1]].join(',');
      if(canvas.dataset.grip!==grip){canvas.dataset.grip=grip;window.wallDesk.area(grip);}
    }
    }
    try{
      if(station)renderer.setClearAlpha(ride&&narrow&&document.body.dataset.video==='seat'?0:1);
      renderer.clear();
      if(showDesk){
        if(projection)projection.draw(renderer,{aspect,time:t});
        if(needsRide)carriage.draw(renderer,{aspect,time:t,dt,still,width,height});
        else if(!projection&&!interior)renderer.render(back,camera);
        if(visible&&(!ride||narrow))renderer.render(view,camera);
      }
      if(visible&&(!ride||narrow))station?.draw(renderer,{dt,time:t,still,aspect,width,height,x,y});
      const rendered=visible?instrument:'wall';
      if(canvas.dataset.rendered!==rendered)canvas.dataset.rendered=rendered;
      if(wallpaper&&canvas.dataset.music!==musicState)canvas.dataset.music=musicState;
      if(wallpaper&&canvas.dataset.hold==='video')canvas.dispatchEvent(new Event('desk-drawn'));
    }catch{dispose();failed();return;}
    // Stay aligned with the monitor clock. A fresh timeout every frame
    // loses a refresh on fast panels. Sleep through long stationary gaps.
    if(still||!visible||projection&&!narrow&&!projection.animated){resetClock();return;}
    // A settled cabinet needs no background render loop. One low-frequency
    // refresh keeps the hardware clock accurate. Movement wakes immediately.
    const episode=(t+7)%60;
    const gesture=episode%10<(episode>=50?5.4:3.04)||episode%10>8.94;
    if(station&&!ledge&&document.body.dataset.space==='alcove'&&(!gesture||document.body.dataset.idle==='off')&&!playing&&!touching&&!drag&&!station.kinetic&&now-touch>3900){
      resetClock();resting=true;
      timer=setTimeout(()=>{if(!paused&&!document.hidden)elapsed+=.983;schedule();},1000);return;
    }
    resting=false;
    const moving=touching||drag||now-touch<1250;
    const cadence=wallpaper?frameRate:moving?Infinity:playing&&instrument!=='classic'?60:now-touch<4500?30:15;
    if(wallpaper)sample(now,wallTime,cadence);
    last=now;
    // Preserve a fractional deadline across callbacks. Reset the phase
    // after a stall, rather than missing the following refresh too.
    const period=1000/cadence;
    due=period?(due&&now-due<period?due:now)+period:0;
    if(period>35)timer=setTimeout(schedule,Math.max(0,due-performance.now()-14));
    else schedule();
  }
  function dispose(){
    if(signal.aborted)return;
    events.abort();station?.dispose();carriage?.dispose();projection?.dispose();size.disconnect();clearTimeout(timer);cancelAnimationFrame(frame);
    renderRoom?.dispose?.();releaseLighting?.();releases(view);releases(back);renderer.dispose();renderer.forceContextLoss();
  }
  const size=new ResizeObserver(wake);size.observe(canvas);
  const wheelAt=(e,outside=false)=>instrument==='classic'&&classic&&visible&&!paused?
    classic.locate(e,camera,canvas,outside):null;
  let screenPress;
  const movement=e=>{
    const b=canvas.getBoundingClientRect();
    u=T.MathUtils.clamp((e.clientX-b.left)*2/b.width-1,-1,1);
    v=T.MathUtils.clamp((e.clientY-b.top)*2/b.height-1,-1,1);
    if(station?.full)return;
    if(touching)classic.move(wheelAt(e,true),e.pointerId);
    else if(drag&&drag.pointer===e.pointerId)turns=drag.start+(e.clientX-drag.x)*.012;
    if(instrument==='classic')canvas.style.cursor=touching?'grabbing':wheelAt(e)?'pointer':'grab';
    if(visible&&(!wallpaper||touching||station&&document.body.dataset.space==='alcove'))wake();
  };
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||!visible||paused||station?.active)return;
    const point=wheelAt(e);
    if(wallpaper&&instrument==='classic'&&!point&&classic){
      const at=classic.displayPoint(e,camera,canvas);
      if(at){screenPress=at;wake();return;}
    }
    if(point){
      touching=true;classic.start(point,e.pointerId);
    }else if(wallpaper||instrument==='vinyl'){
      if(instrument==='vinyl')record?.cue();
      wake();return;
    }else drag={x:e.clientX,start:turns,pointer:e.pointerId};
    if(e.isTrusted)canvas.setPointerCapture(e.pointerId);wake();
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    if(screenPress){
      const from=screenPress;screenPress=null;
      const to=classic?.displayPoint(e,camera,canvas);
      if(to&&Math.hypot(to.x-from.x,to.y-from.y)<12){classic.face.press?.(to.x,to.y);wake();}
      return;
    }
    if(!touching)return;
    const point=wheelAt(e);
    touching=false;classic.end(point,e.pointerId);
  },{signal});
  const cancelDrag=()=>{
    screenPress=null;
    if(touching){touching=false;classic.cancel();}
    if(!drag)return;drag=null;
    turns=Math.round(turns/Math.PI)*Math.PI;onSide(Math.cos(turns)<0);wake();
  };
  for(const name of ['lostpointercapture','pointercancel'])canvas.addEventListener(name,cancelDrag,{signal});
  let scroll=0,lastNotch=0;
  canvas.addEventListener('wheel',e=>{
    if(instrument!=='classic'||!classic||paused||!visible||station?.active||!e.deltaY)return;
    const [gx,gy,gw,gh]=(canvas.dataset.grip||'').split(',').map(Number);
    const inside=e.clientX>=gx&&e.clientX<gx+gw&&e.clientY>=gy&&e.clientY<gy+gh;
    if(!wheelAt(e)&&!(wallpaper&&(classic.displayPoint(e,camera,canvas)||inside)))return;
    e.preventDefault();
    const now=performance.now();
    // One physical detent is one row even if Windows batches two events
    // in a frame. Pixel-mode trackpads accumulate to a full step.
    if(e.deltaMode===1){
      classic.turn(Math.sign(e.deltaY)*Math.max(1,Math.round(Math.abs(e.deltaY)/3)));scroll=0;
    }else{
      if(now-lastNotch>275||Math.sign(scroll)!==Math.sign(e.deltaY))scroll=0;
      lastNotch=now;scroll+=e.deltaY;
      if(Math.abs(scroll)>=44){classic.turn(Math.sign(scroll));scroll=0;}
    }
  },{signal,passive:false});
  window.addEventListener('pointermove',movement,{signal,passive:true});
  canvas.addEventListener('webglcontextlost',()=>{dispose();failed();},{signal});
  document.addEventListener('visibilitychange',()=>{resetClock();wake();},{signal});
  motion.addEventListener('change',wake,{signal});
  background(room);
  return {
    dispose,background,
    buttonAt(e){return instrument==='deck'&&visible&&!paused?rig.buttonAt(e,canvas,camera):'';},
    note(message){classic?.face.message(message);wake();},
    async loadProjection(url,plan,cancel){
      const result=await window.gosterProjection.projectLayers(renderer,url,plan,cancel);
      if(cancel.aborted||signal.aborted){result.dispose();return;}
      projection?.dispose();projection=result;wake();
    },
    releaseWide(){
      if(carriage&&!carriage.portrait){carriage.dispose();carriage=null;}
    },
    clearProjection(){
      if(projection){projection.dispose();projection=null;wake();}
    },
    instrument(key){
      if(!['deck','classic','vinyl','room'].includes(key))return;
      if(key==='vinyl'&&!record){record=recordPlayer(view);record.sleeve(albumArt);}
      if(key==='classic'&&!classic)classic=classicPlayer(view,{wallpaper,action:playerAction,announce,wake});
      if(instrument!==key){
        if(touching)classic?.cancel();
        if(wallpaper){window.wallDesk?.area?.('');delete canvas.dataset.grip;}
        screenPress=null;
        turns=r=0;drag=null;touching=false;instrument=key;onSide(false);canvas.style.cursor='';
        if(roomOnly!==(key==='room')){roomOnly=key==='room';background(room);}
      }
      wake();
    },
    wheel(which){
      if(instrument!=='classic'||!classic)return false;
      if(Math.cos(turns)<0){turns=r=0;onSide(false);}
      if(which==='back'){const done=classic.face.back();wake();return done;}
      if(typeof which==='number')classic.turn(which);else classic.click(which);
      return true;
    },
    metrics(){return {rate:0,...latest,resting,limit:frameRate,device:instrument};},
    fps(value){
      const target=Math.min(120,Math.max(1,Number(value)||60));
      if(frameRate===target)return;
      frameRate=target;resetClock();wake();
    },
    still(value){staticFrame=value;wake();},
    flip(){
      if(instrument==='vinyl')record?.cue();
      else {turns+=Math.PI;onSide(Math.cos(turns)<0);}
      wake();
    },
    sleeve(image,title){albumArt=image;rig.sleeve(image,title);renderRoom.sleeve?.(image);record?.sleeve(image);canvas.dataset.art=String(!!image);wake();},
    busy(flag){
      if(paused===!!flag)return;
      paused=!!flag;resetClock();
      if(paused){clearTimeout(timer);cancelAnimationFrame(frame);frame=0;cancelDrag();}
      else wake();
    },
    page(name){
      screen=name;visible=['desk','music'].includes(screen);wake();
    },
    sync(label,active,amount,by='',seconds=0,status='',id=''){
      const changed=track!==label||playing!==active||by!==artist||seconds!==duration||status!==musicState||id!==trackId;
      trackId=id;musicState=status;
      artist=by;duration=seconds;
      track=label;playing=active;progress=amount;
      if(visible&&changed)wake();
      else if(visible&&(motion.matches||staticFrame))schedule();
    },
  };
}
