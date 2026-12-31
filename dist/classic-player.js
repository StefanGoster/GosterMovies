import * as T from './vendor/three.module.js';
import {sheet,rng} from './set-art.js';
import {texture} from './studio-sets.js';
import {placePortable} from './player-motion.js';
import {classicFace} from './classic-face.js';

const TAU=Math.PI*2;
const alloy=(color,roughness=.28,metalness=.62,props={})=>new T.MeshStandardMaterial({color,roughness,metalness,...props});
function place(p,g,m,x=0,y=0,z=0){
  const o=g?new T.Mesh(g,m):new T.Group();
  p.add(o);o.position.set(x,y,z);return o;
}
function panel(p,w,h,d,r,b,m,x,y,z){
  const path=new T.Shape(),a=w*.5,c=h*.5;
  path.moveTo(-a+r,-c);
  for(const [i,j,u,v] of [[a-r,-c,a,-c+r],[a,c-r,a-r,c],[-a+r,c,-a,c-r],[-a,-c+r,-a+r,-c]]){
    path.lineTo(i,j);path.quadraticCurveTo(Math.sign(u)*a,Math.sign(v)*c,u,v);
  }
  const geom=new T.ExtrudeGeometry(path,{depth:d,bevelSize:b,bevelThickness:b,bevelSegments:7,curveSegments:14});
  geom.translate(0,0,-d*.5);
  const {position,uv}=geom.attributes;
  for(let i=0;i<uv.count;i++)uv.setXY(i,.5+position.getX(i)/(w+2*b),.5+position.getY(i)/(h+2*b));
  return place(p,geom,m,x,y,z);
}
function circle(p,r,d,m,...pos){
  const a=place(p,new T.CylinderGeometry(r,r,d,128),m,...pos);
  a.rotation.x=Math.PI/2;return a;
}
const edge=(p,r,t,m,...pos)=>place(p,new T.TorusGeometry(r,t,10,128),m,...pos);
function brush(){
  const c=sheet(1024,1750),r=rng(2009);
  const g=c.createLinearGradient(0,0,1140,1750);
  ['#f8fafc','#c4c4c7','#d0d0d1','#e2e1e4','#b9b9be'].forEach((s,i)=>g.addColorStop(i/4,s));
  c.fillStyle=g;c.fillRect(0,0,1024,1750);
  for(let i=0;i<13000;i++){
    c.fillStyle=r()<.6?'#3239470b':'#ffffff23';
    c.fillRect(r()*1350-450,r()*1750,r()*710,r()*.83);
  }
  return texture(c.canvas);
}
function controls(black){
  const c=sheet(960,960),r=rng(731),ink=black?'#f8fafb':'#828589';
  const g=c.createRadialGradient(360,270,33,460,421,684);
  g.addColorStop(0,black?'#36373a':'#fafbfa');g.addColorStop(1,black?'#141416':'#dfdfe0');
  c.fillStyle=g;c.fillRect(0,0,960,960);
  for(let i=0;i<74000;i++){c.fillStyle=r()>.5?'#37373a0a':'#fff2';c.fillRect(r()*960,r()*960,1,1);}
  c.fillStyle=ink;c.textAlign='center';c.font='bold 53px Arial,sans-serif';
  c.fillText('MENU',480,139);
  function triangle(x,y,l){
    c.beginPath();c.moveTo(x,y-26);c.lineTo(x+l,y);c.lineTo(x,y+26);c.fill();
  }
  triangle(796,480,41);triangle(838,480,41);c.fillRect(880,454,10,52);
  triangle(164,480,-41);triangle(122,480,-41);c.fillRect(70,454,10,52);
  triangle(442,846,43);c.fillRect(492,821,11,50);c.fillRect(512,821,11,50);
  return c.canvas;
}
function engraving(){
  const c=sheet(612,996);c.fillStyle='#20262bc2';c.textAlign='center';
  // The reverse is unbranded brushed steel.
  c.strokeStyle='#2825234d';c.lineWidth=1;
  for(let i=0;i<3;i++){c.beginPath();c.arc(306,847,13+i*7,0,Math.PI*2);c.stroke();}
  return texture(c.canvas);
}
function connector(body){
  const white=alloy('#f0efeb',.42,.036),boot=alloy('#c5c6c6',.51,.07),dark=alloy('#222429',.5,.21);
  const plug=place(body,null,null,.804,2.133,-.04);
  place(plug,new T.CylinderGeometry(.096,.096,.286,36),white,0,.052);
  place(plug,new T.CylinderGeometry(.057,.076,.243,32),boot,0,.306);
  place(plug,new T.CylinderGeometry(.084,.086,.017,32),dark,0,-.086);
  return plug;

}

export function classicPlayer(scene,{wallpaper,action,announce,wake}){
  const group=place(scene),body=place(group),face=classicFace({wallpaper,action,announce,wake});
  const chrome=alloy('#e9ebed',.162,.969),rim=alloy('#5c5f63',.19,.78);
  const gasket=alloy('#101217',.28,.18);
  const satin=alloy('#ffffff',.485,.37,{map:brush(),envMapIntensity:1.6});
  const rear=panel(body,2.124,3.787,.062,.168,.138,chrome,0,0,-.081);
  rear.material.envMapIntensity=1.92;
  panel(body,2.34,3.994,.035,.24,.044,rim,0,0,.030);
  panel(body,2.339,3.982,.046,.239,.041,chrome,0,0,.060);
  panel(body,2.268,3.916,.044,.177,.073,satin,0,0,.111);
  // The screen, gasket and optical cover are separate so that the reflection
  // moves naturally across the black border without bleaching the LCD.
  panel(body,2.136,1.621,.008,.047,.012,gasket,0,.945,.206);
  const lcd=texture(face.canvas);
  const screen=place(body,new T.PlaneGeometry(2.05,1.5375),
    new T.MeshBasicMaterial({map:lcd}),0,.945,.225);
  const glass=alloy('#0a0c0d',.086,.32,{transparent:true,opacity:.126,depthWrite:false,envMapIntensity:1.85});
  panel(body,2.123,1.604,.004,.036,.009,glass,0,.945,.24);
  const hub=place(body,null,null,0,-.956,.209);
  hub.scale.set(.892,.892,1);
  circle(hub,.953,.007,rim,0,0,.002);
  edge(hub,.954,.009,chrome,0,0,.007);
  const label=texture(controls(false)),plastic=alloy('#ffffff',.593,.009,{map:label,emissive:'#ffffff',emissiveMap:label,emissiveIntensity:.297});
  const wheel=place(hub,new T.CircleGeometry(.937,144),plastic,0,0,.014);
  edge(hub,.938,.005,plastic,0,0,.012);
  circle(hub,.344,.01,gasket,0,0,.022);
  edge(hub,.337,.009,rim,0,0,.031);
  circle(hub,.324,.023,chrome,0,0,.022);
  const centerMat=alloy('#edeff1',.495,.358,{map:satin.map,envMapIntensity:1.56});
  place(hub,new T.CircleGeometry(.319,96),centerMat,0,0,.036);
  const contact=place(hub,new T.RingGeometry(.88,.902,96),
    new T.MeshBasicMaterial({color:'#f4ffff',opacity:0,transparent:true,depthWrite:false}),0,0,.042);
  const rearText=place(body,new T.PlaneGeometry(2.015,3.28),new T.MeshBasicMaterial({transparent:true,map:engraving(),depthWrite:false}),0,0,-.259);
  rearText.rotation.y=Math.PI;
  const jack=place(body,null,null,-.73,2.026,0);
  place(jack,new T.BoxGeometry(.509,.017,.098),rim);
  place(jack,new T.BoxGeometry(.097,.018,.077),alloy('#f95420'),-.17,.008);
  place(jack,new T.BoxGeometry(.314,.046,.088),satin,.074,.012);
  const plug=connector(body);
  // The leather scene has a physically rendered contact shadow. For an
  // independent backdrop, anchor the device with a tight penumbra under
  // its rim and a broader directional shadow under the curved shell.
  let shade;
  function contactShadow(){
    const c=sheet(384,576);
    for(const [dx,dy,blur,alpha] of [[-12,19,23,.39],[-3,7,7,.51]]){
      c.beginPath();c.roundRect(48+dx,44+dy,288,488,33);
      c.filter='blur('+blur+'px)';c.fillStyle='rgba(19,8,4,'+alpha+')';c.fill();
    }
    const plane=place(body,new T.PlaneGeometry(3.2,4.8),
      new T.MeshBasicMaterial({map:texture(c.canvas),transparent:true,depthWrite:false}),0,0,-.277);
    plane.renderOrder=-2;
    return plane;
  }
  const ray=new T.Raycaster(),pointer=new T.Vector2();
  let finish='silver',drag,glow=0;
  // Convert a world-space pick back into the plane of the actual wheel.
  // Orthographic screen distance is wrong on both an angled and a tall display.
  function locate(e,camera,canvas,allowOutside=false){
    const b=canvas.getBoundingClientRect();
    pointer.set((e.clientX-b.left)*2/b.width-1,1-(e.clientY-b.top)*2/b.height);
    ray.setFromCamera(pointer,camera);
    const local=ray.ray.clone().applyMatrix4(new T.Matrix4().copy(wheel.matrixWorld).invert());
    if(local.direction.z>-.001)return null;
    const point=local.intersectPlane(new T.Plane(new T.Vector3(0,0,1),0),new T.Vector3());
    if(!point)return null;
    const {x,y}=point,r=Math.hypot(x,y);
    if(r>1&&!allowOutside)return null;
    return {angle:Math.atan2(x,y),r,key:r<.345?'center':Math.abs(x)>Math.abs(y)?x>0?'next':'previous':y>0?'menu':'play'};
  }
  // Use the real screen plane as a second input. Buttons and the scroll
  // wheel keep their hardware positions when the player tilts.
  function displayPoint(e,camera,canvas){
    const b=canvas.getBoundingClientRect();
    pointer.set((e.clientX-b.left)*2/b.width-1,1-(e.clientY-b.top)*2/b.height);
    ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObject(screen,false)[0];
    return hit?{x:hit.uv.x*320,y:(1-hit.uv.y)*240}:null;
  }
  let grip='',postedAt=-1000;
  const corners=[[-1,-1],[-1,1],[1,1],[1,-1]],point=new T.Vector3();
  function inputArea(canvas,camera){
    if(!wallpaper||!window.wallDesk?.area||performance.now()-postedAt<117)return;
    postedAt=performance.now();
    const w=canvas.clientWidth,h=canvas.clientHeight;
    let a=w,b=h,c=0,d=0;
    for(const [sx,sy] of corners){
      point.set(sx*1.21,sy*2.02,.23).applyMatrix4(body.matrixWorld).project(camera);
      const x=w*(point.x+1)*.5,y=h*(1-point.y)*.5;
      a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y);
    }
    const x=Math.max(0,Math.floor(a)),y=Math.max(0,Math.floor(b));
    const value=[x,y,Math.min(w,Math.ceil(c))-x,Math.min(h,Math.ceil(d))-y].join(',');
    if(grip!==value||!canvas.dataset.grip){canvas.dataset.grip=grip=value;window.wallDesk.area(value);}
  }
  function click(key){face.tap(key);glow=1;wake();}
  function turn(n){if(!n)return;face.turn(n);glow=.68;wake();}
  return {group,face,locate,click,turn,displayPoint,
    start(hit,pointerId){drag={...hit,pointerId,turn:0,travel:0};glow=.93;wake();},
    move(hit,pointerId){
      if(!drag||drag.pointerId!==pointerId||!hit)return;
      if(hit.r>1.55){drag.key='';return;}
      const arc=hit.angle-drag.angle;
      drag.angle=hit.angle;
      if(drag.r<.345||hit.r<.295)return;
      const delta=Math.atan2(Math.sin(arc),Math.cos(arc));
      drag.turn+=delta;drag.travel+=Math.abs(delta);
      const n=Math.trunc(drag.turn/.339);
      if(n){drag.turn-=n*.339;turn(n);}
    },
    end(hit,pointerId){
      if(!drag||pointerId!==drag.pointerId)return;
      const {key,travel}=drag;drag=null;
      if(hit&&travel<.255&&hit.key===key)click(key);
      wake();
    },
    cancel(){drag=null;glow=0;wake();},
    tick({camera,canvas,still,x,y,dt,time,scale,at,height,turns,track,art,room,narrow,interior}){
      const dx=drag?0:.013*Math.sin(time*.47);
      group.rotation.set(.072+.071*y+dx,-.21+.12*x+turns,-.115+.02*x,'YXZ');
      placePortable(group,'classic',scale,at,height,camera.aspect,narrow,wallpaper);
      interior?.(group,turns);
      const docked=wallpaper&&document.body.dataset.ledge==='yes';
      plug.visible=!wallpaper||document.body.dataset.video!=='seat'&&!docked;
      if(!docked&&!plug.visible&&!shade)shade=contactShadow();
      if(shade)shade.visible=!docked&&!plug.visible;
      face.update(track,art,room);
      if(face.finish!==finish){
        finish=face.finish;
        const black=finish==='black';
        satin.color.set(black?'#383a3e':'#ffffff');centerMat.color.copy(satin.color);
        label.image=controls(black);label.needsUpdate=true;
      }
      if(face.paint(performance.now(),still,dt))lcd.needsUpdate=true;
      contact.material.opacity=glow*.21;glow=still?0:glow*Math.exp(-dt*7);
      group.updateMatrixWorld(true);
      inputArea(canvas,camera);
      const center=new T.Vector3().applyMatrix4(wheel.matrixWorld).project(camera);
      const edge=new T.Vector3(.929,0,0).applyMatrix4(wheel.matrixWorld).project(camera);
      const centerX=Math.round(canvas.clientWidth*(center.x+1)/2),centerY=Math.round(canvas.clientHeight*(1-center.y)/2);
      const radius=Math.round(canvas.clientWidth*Math.abs(edge.x-center.x)/2);
      const info=[centerX,centerY,radius].join(',');
      if(canvas.dataset.wheel!==info)canvas.dataset.wheel=info;
      if(canvas.dataset.classic!==face.page)canvas.dataset.classic=face.page;
      if(canvas.dataset.option!==face.label())canvas.dataset.option=face.label();
    }
  };
}
