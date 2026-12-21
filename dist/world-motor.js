// MOTOR / a belt-drive optical jukebox, presented like a studio product photograph.
import * as T from './vendor/three.module.js';
const tau=Math.PI*2;
const mod=T.MathUtils.euclideanModulo;

function texture(w,h) {
  const c=document.createElement('canvas');
  c.width=w;
  c.height=h;
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function slab(w,h,d,r,paint) {
  const x=w/2,y=h/2;
  const p=new T.Shape();
  p.moveTo(-x+r,-y);
  p.lineTo(x-r,-y);p.quadraticCurveTo(x,-y,x,-y+r);
  p.lineTo(x,y-r);p.quadraticCurveTo(x,y,x-r,y);
  p.lineTo(-x+r,y);p.quadraticCurveTo(-x,y,-x,y-r);
  p.lineTo(-x,-y+r);p.quadraticCurveTo(-x,-y,-x+r,-y);
  const edge=Math.min(.034,r*.33,d*.4);
  const geo=new T.ExtrudeGeometry(p,{
    depth:d,bevelThickness:edge,bevelSize:edge,bevelSegments:3,curveSegments:6,
  }).translate(0,0,-d*.5);
  return new T.Mesh(geo,paint);
}

function put(parent,obj,x=0,y=0,z=0) {
  obj.position.set(x,y,z);
  parent.add(obj);
  return obj;
}
function disc(parent,r,x,y,z,material,thickness=.05) {
  const g=new T.CylinderGeometry(r,r,thickness,84);
  g.rotateX(Math.PI*.5);
  return put(parent,new T.Mesh(g,material),x,y,z);
}
function foil(r) {
  return new T.Mesh(new T.CircleGeometry(r,96),new T.ShaderMaterial({
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      void main(){
        vec2 p=2.*v-1.;
        float a=atan(p.x,p.y);
        float r=length(p);
        float shine=.38+.15*cos(6.*a)+.16*sin(3.*a)+.52*pow(abs(cos(a-.68)),10.);
        shine+=.024*sin(r*204.);
        gl_FragColor=vec4(vec3(.94,.93,.90)*shine,1.);
        #include <colorspace_fragment>
      }`
  }));
}

function chassis() {
  const t=texture(1120,800),c=t.image.getContext('2d');
  c.clearRect(0,0,1120,800);
  c.strokeStyle='#151619';
  c.lineWidth=3;
  c.beginPath();c.moveTo(744,0);c.lineTo(744,800);c.stroke();
  c.strokeStyle='#50535b';
  c.lineWidth=2;
  c.beginPath();c.moveTo(747,0);c.lineTo(747,800);c.stroke();
  c.fillStyle='#f0eee4';c.font='900 48px Arial';c.fillText('GOSTER',782,75,198);
  c.font='bold 21px Consolas,monospace';c.fillStyle='#ff7540';c.fillText('M • 04',1008,71,84);
  c.font='17px Consolas,monospace';c.fillStyle='#c6c6c5';
  c.fillText('MULTI-DISC  SYSTEM',787,115);
  c.font='bold 14px Consolas,monospace';
  c.fillText('VOLUME',902,402);
  c.fillText('PROGRAM    /    SELECT',788,647);
  c.fillText('OPTICAL',62,786);c.fillText('24 BIT  /  96 kHz',594,786);
  for(let i=0;i<11;i++) {
    c.fillStyle='#505159';c.fillRect(795,296+i*8,260,5);
    c.fillStyle='#080a0d';c.fillRect(795,295+i*8,260,5);
  }
  c.save();c.translate(930,517);
  for(let i=0;i<51;i++){
    c.save(); c.rotate((i-25)/25*2.52); c.fillStyle=i<30?'#ff5721':'#efe2db'; c.fillRect(-1,-105,2,i%5===0?13:5); c.restore();
  }
  c.restore();
  c.save();c.translate(372,400);
  for(let i=0;i<180;i++){
    c.fillStyle=i%10===0?'#ff642a':'#999997';
    c.fillRect(-1,-365,i%10===0?4:2,i%10===0?8:4);
    c.rotate(tau/180);
  }
  c.restore();
  return t;
}

function screenPrint(t,item) {
  const c=t.image.getContext('2d');
  c.fillStyle='#170f0c';c.fillRect(0,0,640,280);
  c.fillStyle='#f7612c'; c.shadowColor='#ff3700'; c.shadowBlur=10;
  c.font='900 86px Consolas, monospace';
  c.fillText('0'+(item.index+1),23,106);
  c.font='bold 34px Consolas, monospace';
  c.fillText('DVD',159,65);
  c.fillText(item.year,159,106,115);
  for(let i=0;i<16;i++) {
    const levels=2+Math.floor(7*Math.abs(Math.sin(i*4.8+item.index)*Math.cos(i*2)));
    for(let j=0;j<levels;j++) c.fillRect(293+20*i,104-10*j,14,7);
  }
  c.fillRect(24,137,591,4);
  c.font='bold 54px Consolas, monospace';
  c.fillText(item.title.toUpperCase(),22,228,590);
  c.shadowBlur=0;c.fillStyle='#10060444';
  for(let j=0;j<280;j+=7)c.fillRect(0,j,640,2);
  t.needsUpdate=true;
}

function imprint(t,item) {
  const c=t.image.getContext('2d');
  c.clearRect(0,0,1024,1024);
  c.save();c.translate(512,512);
  c.textAlign='center';c.fillStyle='#ff6020';
  c.beginPath();c.arc(0,0,448,0,tau); c.strokeStyle='#ff4d0b'; c.lineWidth=33; c.stroke();
  c.font='900 68px Arial,sans-serif';c.fillText('GM',-307,22);
  c.fillText('0'+(item.index+1),237,188);
  c.font='bold 30px Consolas,monospace';
  c.fillText('G O S T E R     / /     '+item.year,0,-282,491);
  c.shadowColor='#140300'; c.shadowBlur=24;
  c.font='900 85px Arial,sans-serif';c.fillStyle='#fff6e2';
  c.fillText(item.title.toUpperCase(),0,-183,682);
  c.fillStyle='#fff0db'; c.font='bold 34px Consolas,monospace'; c.fillText('STEREO   •   5.1',0,334);
  c.restore();
  t.needsUpdate=true;
}

export function createScene({scene,items}) {
  const light=new T.DirectionalLight(0xffead1,2.2);
  const rim=new T.DirectionalLight(0xff5b20,6);
  rim.position.set(2,2,-1);
  scene.add(light,rim,new T.HemisphereLight(0xfffbf8,0x564947,1.32));
  const paint=(color,shine=25,specular=0x333333)=>new T.MeshPhongMaterial({color,shininess:shine,specular});
  const matte=paint(0x2a292a,64,0x161817);
  const black=paint(0x09090b,26,0x0e1013);
  const metal=paint(0x807f7b,45,0xffffff);
  const warm=paint(0xf7480e,32,0x665544);
  const printed=map=>new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  const screen=texture(640,280),mark=texture(1024,1024);
  const deck=put(scene,new T.Group());
  put(deck,slab(6.4,4.62,.54,.26,black),0,0,-.41);
  put(deck,slab(6.38,4.6,.14,.25,warm),0,0,-.087);
  put(deck,slab(6.42,4.64,.26,.25,matte),0,0,.165);
  put(deck,new T.Mesh(new T.PlaneGeometry(6.2,4.43),printed(chassis())),0,0,.335);
  const bay=put(deck,new T.Group(),-1.03,0,.343);
  disc(bay,1.99,0,0,.04,black,.1);
  disc(bay,1.89,0,0,.085,metal,.04);
  disc(bay,1.84,0,0,.121,black,.05);
  const laser=put(bay,new T.Group(),0,0,.19);
  disc(laser,1.767,0,0,0,metal,.043);
  const plate=put(laser,new T.Mesh(new T.CircleGeometry(1.751,112),new T.ShaderMaterial({
    uniforms:{art:{value:items[0].map},stamp:{value:mark},light:{value:0}},
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D stamp,art;
      uniform float light;
      void main(){
        vec2 p=2.*v-1.;
        float r=length(p);
        float a=atan(p.y,p.x)+light;
        vec3 base=texture2D(art,.5+p*vec2(.31,.195)).rgb;
        vec4 label=texture2D(stamp,v);
        vec3 rgb=base*(.4+.4*smoothstep(.1,.7,-p.y));
        rgb=mix(rgb,label.rgb,label.a);
        if(r>.92)rgb=vec3(.25+.2*cos(a*3.));
        if(r>.964)rgb*=.4;
        float fan=pow(abs(sin(a+.67)),8.);
        rgb+=(.042+fan*vec3(.34,.22,.16))*(.38+.45*cos(a*11.+vec3(1.,3.,5.)));
        rgb+=.08*pow(abs(cos(a-.24)),19.);
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  })),0,0,.023);
  laser.userData.pick=0;
  disc(laser,.445,0,0,.06,black,.09);
  put(laser,foil(.384),0,0,.108);
  disc(laser,.122,0,0,.133,warm,.042);
  // Pivot with a brushed counterweight and an orange pickup over the rim.
  const arm=put(bay,new T.Group(),1.63,-1.55,.35);
  disc(arm,.235,0,0,0,black,.37);
  put(arm,slab(.115,1.42,.11,.04,metal),0,.69,.13);
  put(arm,slab(.055,1.38,.046,.02,black),0,.67,.197);
  put(arm,slab(.285,.44,.15,.05,warm),0,1.42,.138);
  put(arm,slab(.136,.17,.042,.03,black),0,1.48,.23);
  put(arm,foil(.19),0,0,.204);
  disc(arm,.057,0,0,.212,black,.04);
  const controls=put(deck,new T.Group(),2.05,0,.334);
  put(controls,slab(1.67,.8,.095,.075,black),0,1.055,.031);
  put(controls,new T.Mesh(new T.PlaneGeometry(1.55,.671),new T.MeshBasicMaterial({map:screen})),0,1.055,.116);
  const knob=put(controls,new T.Group(),0,-.65,.04);
  disc(knob,.46,0,0,.04,black,.122);
  disc(knob,.412,0,0,.172,metal,.22);
  put(knob,foil(.406),0,0,.285);
  put(knob,new T.Mesh(new T.BoxGeometry(.032,.193,.012),black),0,.293,.295);
  knob.userData.pick=1;
  const stamps=items.map(({index:i})=>{
    const key=put(controls,new T.Group(),(i-1.5)*.422,-1.707,.093);
    key.userData.pick=i;
    const body=put(key,slab(.351,.477,.14,.05,black));
    const paper=texture(112,148),c=paper.image.getContext('2d');
    c.fillStyle='#ffeedc';c.font='bold 70px Consolas,monospace';c.textAlign='center';c.fillText(String(i+1),56,100);
    put(key,new T.Mesh(new T.PlaneGeometry(.33,.448),printed(paper)),0,0,.098);
    return {key,body};
  });
  for(const x of [-2.96,2.96])for(const y of [-2.08,2.08]){
    disc(deck,.067,x,y,.36,black,.022);
    const slot=put(deck,new T.Mesh(new T.BoxGeometry(.08,.012,.012),metal),x,y,.375);
    slot.rotation.z=2.8*(x+y);
  }
  let stamped=-1;
  return ({aspect,x,y,cursor,active,hover,time=0,reduced})=>{
    if(reduced) { x=y=time=0; cursor=active; }
    const now=mod(Math.round(cursor),items.length);
    if(stamped!==now) {
      stamped=now;
      screenPrint(screen,items[now]);
      imprint(mark,items[now]);
      plate.material.uniforms.art.value=items[now].map;
      laser.userData.pick=now;
      knob.userData.pick=(now+1)%items.length;
    }
    const swing=Math.sin(Math.PI*cursor)**2;
    light.position.set(-3+2*x,4+y*2,3);
    const s=Math.min(.94,aspect*.786);
    deck.scale.setScalar(s);
    deck.rotation.set(-.26+.09*y+.034*Math.sin(time*.7),-.29+.205*x,-.042+.035*x);
    deck.position.set(-.15*s+x*.135,.045*Math.sin(time*.83)-.065+y*.12,-.22);
    laser.rotation.z=cursor*tau+.035*Math.sin(time*.92);
    laser.position.z=.19+.13*swing;
    plate.material.uniforms.light.value=laser.rotation.z+x*.34+.42;
    arm.rotation.z=.305-.381*swing+.042*Math.sin(time*.86);
    arm.position.z=.35+.14*swing;
    knob.rotation.z=.74-cursor*tau/items.length;
    stamps.forEach(({key,body},i)=>{
      key.position.z=i===now ? .043:.105;
      body.material=i===now?warm:i===hover?metal:black;
    });
  };
}

// A bank of luminous, graduated level meters behind the shelves.
export function environment({scene}) {
  const total=96;
  const markers=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({
    color:0xff6025,transparent:true,opacity:.24,depthWrite:false
  }),total);
  markers.frustumCulled=false;
  const backing=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({
    color:0xf7ad82,transparent:true,opacity:.063,depthWrite:false
  }),total);
  backing.frustumCulled=false;
  const layout=new T.Object3D();
  scene.add(markers,backing);
  return ({aspect,x,y,scroll=0,time=0,reduced})=>{
    if(reduced) time=scroll=x=y=0;
    for(let i=0;i<total;i++) {
      const a=i/total*Math.PI*1.6+.64*Math.PI+scroll*.064+.032*x;
      const r=3.61+.26*Math.cos(a*6.+time*.6);
      layout.rotation.set(0,0,a);
      const fine=i%8!==0;
      const l=(fine ? .082:.31)+.135*(.5+.5*Math.sin(a*15.+time*.67+scroll));
      layout.scale.set(l,.018,.021);
      layout.position.set(aspect*3.04+r*Math.cos(a)+.24*x,-.62+r*Math.sin(a)+y*.3,-1.28);
      layout.updateMatrix();
      markers.setMatrixAt(i,layout.matrix);
      layout.scale.set(1.16+1.12*Math.abs(Math.cos(a*33.)),.009,.015);
      layout.position.set(-aspect*3.23+4.44*Math.cos(a+Math.PI)+.21*x,1.21+4.44*Math.sin(a+Math.PI)+y*.4,-2.2);
      layout.updateMatrix();
      backing.setMatrixAt(i,layout.matrix);
    }
    markers.instanceMatrix.needsUpdate=backing.instanceMatrix.needsUpdate=true;
  };
}
