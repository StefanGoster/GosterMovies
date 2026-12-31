// A shelf at eye level. Distances here are in tenths of a metre. The shelf
// lip is at z=0, the wall at -2.5 and the view out of the window beyond it.
import * as T from './vendor/three.module.js';
import {tones, plate, sunset, sheet, rng, lightMap} from './set-art.js';
import {studioLight,mill,surfaces,resident} from './studio-light.js';
import {pane,skyline,windowParts} from './room-layout.js';
import {system,cameraProp} from './hifi.js';
import {joinSolids} from './rigid-parts.js';
import {details} from './room-details.js';
import {texture} from './studio-sets.js';

const tau=Math.PI*2;
const paint=(color,extra={})=>new T.MeshPhongMaterial({color,specular:0x34231c,shininess:27,...extra});
const plain=(color,map=null,extra={})=>new T.MeshBasicMaterial({color,map,...extra});
function put(parent,obj,x=0,y=0,z=0){obj.position.set(x,y,z);parent.add(obj);return obj;}
const group=(p,...xyz)=>put(p,new T.Group(),...xyz);
function solid(p,geo,mat,...xyz){
  const m=put(p,new T.Mesh(geo,mat),...xyz);m.castShadow=m.receiveShadow=true;return m;
}
function board(p,w,h,d,m,...pos){
  const obj=solid(p,new T.BoxGeometry(w,h,d),m,...pos);
  return m.userData.mill?mill(obj,pos[0]*.193+pos[1]*.773+pos[2]*.17):obj;
}
const face=(p,w,h,m,...pos)=>put(p,new T.Mesh(new T.PlaneGeometry(w,h),m),...pos);
const cylinder=(p,r,d,m,...pos)=>solid(p,new T.CylinderGeometry(r,r,d,48),m,...pos);
const ring=(p,r,t,m,...pos)=>solid(p,new T.TorusGeometry(r,t,8,64),m,...pos);
function batch(p,n,geometry,m,pose){
  const inst=put(p,new T.InstancedMesh(geometry,m,n));
  const dummy=new T.Object3D();
  for(let i=0;i<n;i++){
    const tint=pose(i,dummy);
    dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);
    if(tint)inst.setColorAt(i,new T.Color(tint));
  }
  inst.castShadow=inst.receiveShadow=true;
  return inst;
}
function oak(){
  const c=sheet(1536,256),random=rng(780),p=c.createImageData(1536,256);
  for(let x=0;x<1536;x++){
    const wave=4.2*Math.sin(x*.011)+2.6*Math.sin(x*.003);
    for(let y=0;y<256;y++){
      const i=(y*1536+x)*4;
      const v=y+.12*wave+Math.sin(y*.05+x*.004)*2.4+Math.sin(x*.0022+y*.08)*6;
      const streak=7*Math.sin(v*.19)+3.1*Math.cos(v*1.21)+6*Math.sin(v*3.11)+3*Math.sin(v*4.67+x*.04);
      const vein=14*Math.pow(Math.max(0,Math.cos(v*.67)),6);
      const l=streak-vein+random()*13;
      p.data[i]=131+l;p.data[i+1]=73+l*.74;p.data[i+2]=44+l*.55;p.data[i+3]=255;
    }
  }
  c.putImageData(p,0,0);
  for(let i=0;i<910;i++){
    c.fillStyle=random()>.35?'#17060618':'#ffc79912';
    c.fillRect(random()*1670-140,random()*256,random()*174,random()*1.5);
  }
  return texture(c.canvas);
}
function tint(c,w,h,colors,vertical=false){
  const g=c.createLinearGradient(0,0,vertical?0:w,vertical?h:0);
  for(const [t,color] of colors)g.addColorStop(t,color);
  c.fillStyle=g;c.fillRect(0,0,w,h);
}
function falloff(){
  const c=sheet(512,512);
  const edge=[[0,'#000000dc'],[.035,'#00000077'],[.16,'#00000012'],[.5,'#0000'],[.92,'#00000036'],[1,'#000000ba']];
  tint(c,512,512,edge);tint(c,512,512,edge,true);return texture(c.canvas);
}
function dial(){
  const c=sheet(400,400);
  c.translate(200,200);c.fillStyle='#ffe9c9';c.fillRect(-200,-200,400,400);
  for(let i=0;i<60;i++){
    c.fillStyle=i%5?'#544736':'#332417';
    c.fillRect(i%5?-1:-3,-179,i%5?2:6,i%5?9:24);c.rotate(tau/60);
  }
  c.font='bold 18px Georgia';c.fillStyle='#352314';c.textAlign='center';c.fillText('GOSTER',0,-87);
  return texture(c.canvas);
}

export function cabinet(scene,name,refresh){
  const root=group(scene),random=rng(597);
  const [base,,accent,trim]=tones[name],warm=['reading','dossier'].includes(name);
  const environment=studioLight(scene,name);
  const wood=new T.MeshStandardMaterial({color:warm?'#bf8461':name==='north'?'#a18767':'#a76147',
    map:resident('walnut.jpg')?null:oak(),roughness:.72});
  wood.userData.mill=true;
  const brass=new T.MeshStandardMaterial({color:'#d4a568',metalness:.87,roughness:.291});
  const iron=new T.MeshStandardMaterial({color:'#29231c',metalness:.39,roughness:.34});
  const dark=paint('#3c2216');
  const glow=texture(lightMap(warm?'#ffad50':accent));
  const occlusion=plain('#ffffff',falloff(),{transparent:true,depthWrite:false});
  const edge=warm?'#ffdc91':accent;
  const wall=new T.MeshStandardMaterial({color:warm?'#bd8964':tones[name][1],roughness:.99});
  const blind=paint(warm?'#91543c':'#523e2f');
  const mid=-.34,left=-3.47,divider=2.81,right=6.55;
  // Actual opening in the room. Distant scenery, a separate sash, sill,
  // brass catches and fine glazing bars parallax at different depths.
  const outside=texture(resident(name+'.png')||(name==='reading'?sunset():plate(name)));
  // Keep unbroken sky outside the entire viewing cone. The exposure crop
  // is offset inside the plane, never by moving its edge into the opening.
  outside.offset.y=name==='reading'?.008:name==='kowloon'?.039:0;
  const view=face(root,skyline.w,skyline.h,plain('#ffffff',outside),skyline.x,skyline.y,skyline.z);
  const unload=surfaces(name,wood,wall,view,refresh);
  // All woodwork references the same opening. Mullions stop against the
  // sill, with no free ends visible below it or light leaking round the sash.
  const {x:wx,y:wy,w:ww,h:wh}=pane,low=wy-wh/2,high=wy+wh/2;
  const wallPanel=(x1,y1,x2,y2,mat)=>{
    const panel=board(root,x2-x1,y2-y1,.21,mat,(x1+x2)/2,(y1+y2)/2,-2.66);
    const {position,uv}=panel.geometry.attributes;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(panel.position.x+position.getX(i))/7,(panel.position.y+position.getY(i))/7);
  };
  wallPanel(-48,-22,wx-ww/2,22,wall);wallPanel(wx+ww/2,-22,48,22,wall);
  wallPanel(wx-ww/2,high,wx+ww/2,22,wall);wallPanel(wx-ww/2,-22,wx+ww/2,low,wall);
  const sash=paint(warm?'#432616':'#312119');
  const trimSet={wood,brass,iron,sash,dark,blind};
  for(const {kind,finish,width,height,depth,cx,cy,cz,tilt} of windowParts()){
    const frame=board(root,width,height,depth,trimSet[finish],cx,cy,cz);
    frame.rotation.x=tilt;
    frame.name='window.'+kind;
  }
  // Long curtain on the room side, in front of the projecting sill.
  for(const x of [-8.05,-7.79,-7.52,-7.27,-7.06]){
    const fold=cylinder(root,.19,8.5,paint(warm?'#563322':base),x,.114,-1.641+(x%1)*.1);
    fold.scale.z=.64;fold.rotation.z=.029;
  }
  // Cove and dado. The front crosspieces are stepped, with end-grain,
  // inset banding and a polished strip which catches the lamp.
  const lower=-1.585,upper=2.399;
  function ledge(y,crown){
    board(root,10.16,.18,2.49,wood,1.55,y,-1.11);
    board(root,10.24,.074,.146,wood,1.55,y+.052,.119);
    board(root,10.29,.037,.186,wood,1.55,y+.092,.127);
    board(root,10.16,.013,.038,brass,1.55,y-.013,.153);
    board(root,10.17,.047,.079,dark,1.55,y-.116,.119);
    if(crown){
      board(root,10.42,.084,2.52,wood,1.55,y+.155,-1.065);
      board(root,10.52,.048,2.62,wood,1.55,y+.206,-1.064);
    }
  }
  ledge(lower,false);ledge(upper,true);
  board(root,10,10,.12,wood,1.53,-2.46,-2.37);
  // Vertical slats cast independent shadows on the lining.
  batch(root,79,new T.BoxGeometry(.096,3.77,.071),wood,(i,o)=>{
    o.position.set(-3.32+i*.123,.39,-2.26);
    return i%4===2?'#ccab99':'#e3cbb9';
  });
  for(const x of [left,divider,right]){
    const post=board(root,9.06,.151,2.47,wood,x,-2.244,-1.122);
    post.rotation.z=Math.PI/2;
    board(root,.109,8.99,.05,wood,x,-2.25,.128);
    board(root,.015,8.9,.016,brass,x-.033,-2.26,.161);
  }
  for(const [x,w] of [[mid,6.11],[4.69,3.63]]){
    face(root,w,3.76,occlusion,x,.39,-2.219);
    face(root,w,2.38,occlusion,x,lower+.097,-1.066).rotation.x=-Math.PI/2;
  }
  ledge(-3.417,false);
  system(root,wood,brass,warm?'#e49e48':accent);
  // Framed jacket on a swivel in the neighbouring bay. It always follows
  // the selected case and shares its image instead of decoding a second copy.
  const frame=group(root,5.021,.04,-.741);
  frame.userData.joint=true;frame.rotation.y=-.35;
  const frameMat=plain('#e0d5c4');
  board(frame,1.969,2.903,.13,iron,0,0,0);
  board(frame,1.918,2.837,.05,brass,0,0,.077);
  board(frame,1.87,2.79,.053,iron,0,0,.094);
  face(frame,1.8,2.70,frameMat,0,0,.127);
  board(frame,2.01,.116,.7,wood,0,-1.477,0);
  cameraProp(root);
  // A small living clock on the crown. Hands are updated on render only.
  const clock=group(root,3.412,3.078,-.113);clock.rotation.y=-.19;
  cylinder(clock,.444,.17,dark,0,0,0).rotation.x=Math.PI/2;
  ring(clock,.407,.042,brass,0,0,.099);
  put(clock,new T.Mesh(new T.CircleGeometry(.399,64),plain('#fff',dial())),0,0,.112);
  const hour=group(clock,0,0,.13),minute=group(clock,0,0,.137);
  board(hour,.035,.23,.015,iron,0,.102,0);board(minute,.02,.311,.014,iron,0,.14,0);
  cylinder(clock,.032,.03,brass,0,0,.153).rotation.x=Math.PI/2;
  const adorn=details(root,scene,name);
  for(const [x,w] of [[-.292,5.971],[4.612,3.42]]){
    board(root,w,.019,.043,plain(edge),x,2.278,-.113);
    face(root,w+.095,.291,plain('#ffffff',glow,{transparent:true,opacity:.532,blending:T.AdditiveBlending,depthWrite:false}),x,2.265,.203);
    const light=put(root,new T.PointLight(warm?'#ffa64f':accent,x<0?1.64:1.12,3.981,1.9),x,2.136,-1.637);
    light.castShadow=false;
  }
  const ambient=put(scene,new T.HemisphereLight(warm?'#fff1d4':'#ffebc9','#66422b',1.07));
  const windowLight=put(scene,new T.DirectionalLight(warm?'#ffe1a1':accent,.77),-6,2,2);
  const key=put(scene,new T.SpotLight(warm?'#ffe1b1':accent,99,14,.95,.64,2),-2.41,3.77,4.68);
  key.target=put(scene,new T.Object3D(),-.28,-.43,-.28);
  key.castShadow=true;key.shadow.mapSize.set(1536,1536);key.shadow.camera.near=.4;key.shadow.camera.far=12;
  key.shadow.bias=-.00029;key.shadow.normalBias=.018;key.shadow.radius=4.4;
  const lamp=put(root,new T.PointLight(warm?'#ffc485':trim,3.4,5.2,1.8),4.61,2.11,.28);
  const top=put(root,new T.PointLight(warm?'#ffd391':accent,18,6),.65,3.65,-.43);
  const pool=face(root,6.34,3.94,plain('#fff',glow,{transparent:true,opacity:.49,blending:T.AdditiveBlending,depthWrite:false}),.55,3.94,-2.526);

  hour.userData.joint=minute.userData.joint=true;
  joinSolids(root);
  const geo=new T.BufferGeometry(),coords=[];
  for(let i=0;i<140;i++)coords.push(random()*12-6,random()*7-3.5,random()*3+.3);
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  const motes=put(scene,new T.Points(geo,new T.PointsMaterial({size:.022,color:edge,transparent:true,opacity:.42,depthWrite:false,map:glow,blending:T.AdditiveBlending})));
  const framed=mat=>{
    if(frameMat.map!==mat){frameMat.map=mat;frameMat.needsUpdate=true;}
  };
  return {root,frame,framed,ready:unload.ready,dispose(){unload.dispose();environment();key.shadow.dispose();},tick(t,x,y,open){
    const date=new Date(),min=date.getMinutes()+date.getSeconds()/60;
    hour.rotation.z=-tau*(date.getHours()+min/60)/12;
    minute.rotation.z=-tau*min/60;
    adorn(t);frame.rotation.y=-.469+x*.08;
    motes.position.set(.08*Math.sin(t*.55),.11*Math.sin(t*.63),.17*Math.cos(t*.48));
    ambient.intensity=.819+open*.61;
    key.intensity=(warm?92:78)*(1-open*.75);
    lamp.intensity=3.51+Math.sin(t*.53)*.08;
    top.intensity=8.7+Math.sin(t*.67)*.08;pool.material.opacity=.42-.32*open;
    windowLight.intensity=.792+open*.29;
  }};
}
