// Sunset arcade. One off-axis lens lines up the arch, column lights, cover
// frames and their reflected geometry. A translated camera reveals the valley.
import * as T from './vendor/three.module.js';

function skyline() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  let seed = 475;
  const random = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296;
  const gradient = ctx.createLinearGradient(0,0,0,530);
  for (const [p,c] of [[0,'#2c2046'],[.33,'#7b659b'],[.52,'#dc9eab'],[.7,'#ffb786'],[1,'#ffe1a5']]) gradient.addColorStop(p,c);
  ctx.fillStyle = gradient; ctx.fillRect(0,0,2048,1024);
  for (let i=0;i<140;i++) {
    ctx.fillStyle = 'rgba(240,220,250,' + random()*.09 + ')';
    ctx.fillRect(random()*2048,110+random()*244,random()*350,random()*5);
  }
  const sun = ctx.createRadialGradient(997,345,54,997,345,395);
  sun.addColorStop(0,'#fffadfef'); sun.addColorStop(.26,'#ffb38592'); sun.addColorStop(1,'#ff926700');
  ctx.fillStyle = sun; ctx.fillRect(0,0,2048,1024);
  ctx.fillStyle = '#fffcdb';
  ctx.beginPath(); ctx.arc(997,345,57,0,Math.PI*2); ctx.fill();
  for (let k=0;k<6;k++) {
    const y = 340+k*31;
    ctx.beginPath();
    ctx.moveTo(0,768);
    let height = 0;
    for (let i=0;i<2048;i++) {
      height = height*.99 + (random()-.5)*5;
      const line = 46*Math.sin(i*.0081+2*k)+22*Math.cos(i*.021+k)+height;
      ctx.lineTo(i,y+line+56*Math.exp(-Math.pow((i-1010)/113,2)));
    }
    ctx.lineTo(2048,768);
    ctx.fillStyle = ['#d68783','#b66577','#994f72','#673763','#503056','#382249'][k];
    ctx.fill();
  }
  for (let i=0;i<9;i++) {
    const u=960-14*i, v=216+26*random();
    ctx.strokeStyle='#3a173979';ctx.lineWidth=1.7;
    ctx.beginPath();ctx.moveTo(u-6,v-3);ctx.quadraticCurveTo(u-3,v-3,u,v);ctx.quadraticCurveTo(u+2,v-4,u+6,v-4);ctx.stroke();
  }
  // The valley has a little more haze below the sill.
  ctx.save(); ctx.translate(0,1060);ctx.scale(1,-1);ctx.drawImage(canvas,0,0,2048,530,0,0,2048,530);ctx.restore();
  const film=ctx.getImageData(0,0,2048,1024);
  for (let p=0;p<film.data.length;p+=4) {
    const grain = (random()-.5)*10;
    for (let i=p;i<p+3;i++) film.data[i]+=grain;
  }
  ctx.putImageData(film,0,0);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

const flat = color => new T.MeshBasicMaterial({color});
function mesh(parent,geometry,material,x=0,y=0,z=0) {
  const m = new T.Mesh(geometry,material);
  parent.add(m);
  m.position.set(x,y,z);
  return m;
}

const floorY = -2.22;
function arch(parent, radius, material, trim) {
  const rect = new T.Shape();
  rect.moveTo(-18,floorY); rect.lineTo(-radius,floorY); rect.lineTo(-radius,0);
  rect.absarc(0,0,radius,Math.PI,0,true);
  rect.lineTo(radius,floorY);rect.lineTo(18,floorY);rect.lineTo(18,12);
  rect.lineTo(-18,12);rect.closePath();
  const rim = new T.ExtrudeGeometry(rect,{depth:.55,steps:1,bevelEnabled:false,curveSegments:54});
  mesh(parent,rim,material);
  const neon = new T.TorusGeometry(radius,.025,6,124,Math.PI);
  mesh(parent,neon,trim,0,0,.557);
  for (const side of [-1,1]) mesh(parent,new T.BoxGeometry(.051,-floorY,.04),trim,side*radius,floorY/2,.56);
}

export function createScene({scene,camera,items}) {
  const arcade = new T.Group();
  scene.add(arcade);
  // End both the sky and its reflected copy precisely at the floor.
  const vista = skyline();
  vista.repeat.y = (13.75-floorY)/27.5;
  vista.offset.y = 1-vista.repeat.y;
  const sky = mesh(arcade,new T.PlaneGeometry(55,13.75-floorY),new T.MeshBasicMaterial({map:vista}),0,(13.75+floorY)/2,-19);
  const brass = new T.MeshPhongMaterial({color:0x97695b,specular:0xffdeaf,shininess:13});
  const dark = new T.MeshPhongMaterial({color:0x251931,specular:0x745073,shininess:19});
  const peach = flat(0xffd695);
  const white = flat(0xffedd4);
  const key = new T.DirectionalLight(0xffb978,2.6);
  key.position.set(-4,6,-8);scene.add(key);
  const fill = new T.DirectionalLight(0xffeff4,1.25);
  fill.position.set(4,4,7);scene.add(fill);
  scene.add(new T.AmbientLight(0xffdfef,1.64));
  const vaults = [];
  for (let k=0;k<6;k++) {
    const arc = new T.Group();
    arch(arc,4.82, k%2 ? dark : new T.MeshPhongMaterial({color:0x3b2547,specular:0x704755}),k%2 ? brass : peach);
    arc.position.z = 2.1-3.15*k;
    vaults.push(arc);
    arcade.add(arc);
  }
  const frames=items.map(item=>{
    const print = new T.Group();
    print.userData.pick = item.index;
    arcade.add(print);
    // Feet and reveal sit below the glass, gilded rails catch the sunlight.
    mesh(print,new T.BoxGeometry(2.18,3.19,.16),brass,0,1.79,0);
    mesh(print,new T.BoxGeometry(2.12,3.13,.145),dark,0,1.79,.03);
    const face=mesh(print,new T.PlaneGeometry(2,3),new T.MeshBasicMaterial({map:item.map}),0,1.79,.111);
    for (const side of [-1,1]) mesh(print,new T.BoxGeometry(.022,3.26,.028),white,1.075*side,1.73,.09);
    mesh(print,new T.BoxGeometry(2.27,.13,.54),brass,0,.08,0);
    mesh(print,new T.BoxGeometry(2.24,.02,.02),peach,0,.073,.28);
    return {print,face};
  });
  // Mirror just the visible upper scene in a polished floor, sharing all
  // geometry and prints. The translucent tiled plane mutes it into the distance.
  const reflection=arcade.clone();
  reflection.position.y = floorY*2;
  reflection.scale.y = -1;
  for (const node of reflection.children) delete node.userData.pick;
  scene.add(reflection);
  const floor = mesh(scene,new T.PlaneGeometry(60,60),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec3 world; void main(){
      world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader:`varying vec3 world; void main(){
      vec2 st=world.xz/2.2;
      vec2 edge=abs(fract(st-.5)-.5)/max(fwidth(st),vec2(.0001));
      float line=1.-smoothstep(.12,1.2,min(edge.x,edge.y));
      float shaft=exp(-abs(world.x+.6)*.84);
      float grain=fract(sin(dot(floor(st*vec2(42.,205.)),vec2(41.231,73.64)))*431.25);
      vec3 slate=mix(vec3(.018,.009,.029),vec3(.21,.075,.089),shaft*(.75+grain*.23));
      gl_FragColor=vec4(slate+line*.042,.80+line*.12+grain*.045);
      #include <colorspace_fragment>
    }`
  }),0,floorY,0);
  floor.rotation.x=-Math.PI/2;
  const spots = [];
  for(let i=1;i<360;i++)spots.push(((i*.38297)%1-.5)*14,(i*.741885)%1*6-2, (i*.548272)%1*15-11);
  const dust = new T.BufferGeometry();
  dust.setAttribute('position',new T.Float32BufferAttribute(spots,3));
  scene.add(new T.Points(dust,new T.PointsMaterial({size:.019,opacity:.56,color:0xffe7bc,transparent:true,depthWrite:false})));

  return ({aspect,x,y,cursor,hover})=>{
    const compact = aspect < 1.9;
    const focus = compact ? .44 : .598;
    const swing = Math.sin(cursor*Math.PI*2);
    const stride = .5-.5*Math.cos(cursor*Math.PI*2);
    camera.setViewOffset(2000,2000/aspect,(.5-focus)*2000,0,2000,2000/aspect);
    camera.position.set(x*.64+swing*.28,y*.33,9-stride*.29);
    camera.lookAt(0,0,-5);
    sky.position.x=x*.24;
    const slots=compact ? [[.59,0],[.884,-6.2],[.11,-9.3],[.293,-4.5]]
      : [[.723,0],[.911,-5.2],[.43,-9.4],[.542,-4.7]];
    const n = items.length;
    for (const [i,{print,face}] of frames.entries()) {
      const d=(i-cursor%n+n)%n;
      const [start,end]=[slots[Math.floor(d)%n],slots[(Math.floor(d)+1)%n]];
      const f=d%1;
      const z=T.MathUtils.lerp(start[1],end[1],f)- (Math.floor(d)===1 ? Math.sin(Math.PI*f)*5:0);
      const pct=T.MathUtils.lerp(start[0],end[0],f);
      const scale=(compact ? Math.min(.93,aspect*.57) : 1.15);
      print.position.set((pct-focus)*6*aspect*(1-z/9),floorY,z);
      print.rotation.y = (focus-pct)*1.37 + .11*x;
      print.scale.setScalar(scale);
      face.material.color.setScalar(hover===i ? 1.13 : Math.max(.58,1+z*.046));
    }
    for (const [i,object] of arcade.children.entries()) {
      if (vaults.includes(object)) {
        object.position.z=2.1-3.15*(i-1)+1.02*stride;
        object.scale.x=compact ? 1.22 : 1.53;
      }
      const mirror = reflection.children[i];
      mirror.position.copy(object.position);
      mirror.quaternion.copy(object.quaternion);
      mirror.scale.copy(object.scale);
    }
  };
}
