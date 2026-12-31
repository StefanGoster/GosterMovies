// Side B is a full instrument, rendered by the same camera and frame budget as Side A.
import * as T from './vendor/three.module.js';
import {tonearm,cue,placePortable} from './player-motion.js';
import { texture } from './studio-sets.js';
import { sheet, rng } from './set-art.js';

const tau=Math.PI*2;
function label(){
  const c=sheet(768,768),rand=rng(216);
  c.translate(384,384);
  c.fillStyle='#f65b29';c.fillRect(-384,-384,768,768);
  for(let i=0;i<28000;i++){
    c.fillStyle=rand()>.5?'#ffefdc21':'#2a0a031c';
    c.fillRect(rand()*768-384,rand()*768-384,rand()*3,rand()*3);
  }
  const ink='#291b23',white='#ffefd7';
  for(let i=0;i<4;i++){
    c.strokeStyle=white;c.lineWidth=4;
    c.beginPath();c.arc(0,0,336-i*12,-.65,3.8);c.stroke();
  }
  for(const radius of [372,365,63]){
    c.strokeStyle=ink;c.lineWidth=3;
    c.beginPath();c.arc(0,0,radius,0,tau);c.stroke();
  }
  return texture(c.canvas);
}

// Two grazing reflections stay in the room's frame while the printed
// label and the cutting irregularities rotate beneath them.
function lacquer(){
  return new T.ShaderMaterial({
    uniforms:{rotation:{value:0},lean:{value:0}},
    vertexShader:`
      varying vec2 local;
      void main(){
        local=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 local;uniform float rotation;uniform float lean;
      void main(){
        float r=length(local);
        float a=atan(local.y,local.x);
        float wobble=.07*sin(3.*(a+rotation)+r*30.);
        float t=a+.78+lean+wobble;
        // Analytically reduce groove contrast below the pixel footprint.
        // Binary rings used to shimmer on a rotating or tilted platter.
        float pixel=max(fwidth(r),.0001);
        float groove=sin(r*720.+.8*sin(a+rotation))*(1.-smoothstep(2.2,4.2,pixel*720.));
        float lead=smoothstep(.95-pixel,.95+pixel,r)+1.-smoothstep(.388-pixel,.388+pixel,r);
        float cuts=1.-smoothstep(.0004,.0017+pixel,abs(fract(7.*r+.75)-.5)/7.);
        float glint=pow(abs(cos(t)),16.)*.64+pow(abs(cos(t+.26)),46.)*.29;
        float warm=pow(abs(sin(t-.4)),24.)*.32;
        float band=.76+.18*groove-.52*cuts+.08*sin(104.*r);
        vec3 color=vec3(.007,.006,.006)+band*(vec3(.294,.219,.157)*glint+vec3(.217,.12,.065)*warm);
        color+=vec3(.026,.021,.018)*band*(.65+.3*sin(39.*r));
        color*=1.-.56*lead;
        color+=.12*(1.-smoothstep(.001,.002+pixel,min(abs(r-.989),abs(r-.354))));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function recordPlayer(view){
  function part(parent,geometry,material,x=0,y=0,z=0){
    const mesh=geometry?new T.Mesh(geometry,material):new T.Group();
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  const group=part(view);
  const alloy=(color,shininess=68)=>new T.MeshPhongMaterial({color,shininess,specular:'#a79e94'});
  const black=alloy('#13110f',34),aluminium=alloy('#cdc5b7',114),titanium=alloy('#665e51');
  const flat=color=>new T.MeshBasicMaterial({color});
  const orange=flat('#ff602f');
  const cylinder=(parent,r,d,m,x,y,z)=>{
    const piece=part(parent,new T.CylinderGeometry(r,r,d,r>1?144:36),m,x,y,z);
    piece.rotation.x=Math.PI/2;return piece;
  };
  const ring=(p,r,width,m,x,y,z)=>part(p,new T.TorusGeometry(r,width,8,r>1?144:48),m,x,y,z);
  const plane=(parent,r,m,z)=>part(parent,new T.CircleGeometry(r,160),m,0,0,z);
  // Rounded amplifier plinth and the stepped slip mat. Both the pivot
  // and the centre bearing have physical support behind the record.
  const coat=new T.MeshStandardMaterial({color:'#302c2c',roughness:.26,metalness:.45});
  function plinth(w,h,z,d,m){
    const s=new T.Shape(),r=.182,a=w/2,b=h/2;
    s.moveTo(-a+r,-b);
    for(const [x,y,u,v] of [[a-r,-b,a,-b+r],[a,b-r,a-r,b],[-a+r,b,-a,b-r],[-a,-b+r,-a+r,-b]]){
      s.lineTo(x,y);s.quadraticCurveTo(Math.sign(u)*a,Math.sign(v)*b,u,v);
    }
    part(group,new T.ExtrudeGeometry(s,{depth:d,curveSegments:8,bevelSize:.018,bevelThickness:.017,bevelSegments:3}),m,0,0,z);
  }
  plinth(4.695,4.391,-.49,.113,black);
  plinth(4.70,4.4,-.351,.024,aluminium);
  plinth(4.68,4.38,-.306,.037,coat);
  for(const x of [-2.007,2.007])for(const y of [-1.883,1.883])cylinder(group,.139,.069,black,x,y,-.516);
  for(const i of [0,1]){
    const x=-1.99+i*.308;
    cylinder(group,.125,.144,titanium,x,-1.847,-.192);
    cylinder(group,.107,.044,i?black:aluminium,x,-1.847,-.1);
    ring(group,.094,.006,i?aluminium:titanium,x,-1.847,-.073);
  }
  const pilot=flat('#ff9a49');cylinder(group,.039,.025,pilot,-1.995,-1.63,-.237);
  const platter=part(group,null,null,-.12,0,0);
  cylinder(platter,1.98,.22,black,0,0,-.152);
  cylinder(platter,2,.078,aluminium,0,0,-.036);
  ring(platter,1.968,.024,titanium,0,0,.011);
  cylinder(platter,1.943,.075,black,0,0,.039);
  const surface=lacquer();
  plane(platter,1.92,surface,.081);
  const paper=plane(platter,.622,new T.MeshBasicMaterial({map:label()}),.086);
  ring(platter,.663,.005,titanium,0,0,.089);
  cylinder(platter,.09,.03,black,0,0,.101);
  cylinder(platter,.048,.14,aluminium,0,0,.155);
  ring(platter,.05,.008,aluminium,0,0,.226);

  // Real pivot, counterweight, curved tube and cartridge. The stylus
  // moves from the lead-in toward the label with the session timeline.
  const pivot=part(group,null,null,tonearm.pivotX-.12,tonearm.pivotY,.065);
  cylinder(pivot,.24,.24,titanium,0,0,-.206);
  cylinder(pivot,.307,.18,black,0,0,0);
  cylinder(pivot,.27,.09,titanium,0,0,.105);
  ring(pivot,.261,.016,aluminium,0,0,.15);
  for(let i=0;i<24;i++){
    const spot=part(pivot,new T.BoxGeometry(.01,.039,.01),i%4?aluminium:orange,
      Math.sin(tau*i/24)*.226,Math.cos(tau*i/24)*.226,.154);
    spot.rotation.z=-tau*i/24;
  }
  const arm=part(pivot,null,null,0,0,.222);
  cylinder(arm,.16,.109,aluminium,0,0,.023);
  cylinder(arm,.12,.121,black,0,0,.03);
  cylinder(arm,.055,.135,titanium,0,0,.049);
  const path=new T.CatmullRomCurve3([new T.Vector3(0,.43,0),new T.Vector3(0,-.95,0),
    new T.Vector3(-.02,-1.44,-.017),new T.Vector3(-.16,-1.65,-.048),new T.Vector3(-.32,-1.84,-.083)]);
  part(arm,new T.TubeGeometry(path,32,.041,12),aluminium);
  for(const y of [.33,.51])part(arm,new T.CylinderGeometry(.145,.145,.155,32),y>.4?titanium:black,0,y);
  const cart=part(arm,null,null,-.34,-1.87,-.09);
  cart.rotation.z=-.55;
  part(cart,new T.BoxGeometry(.17,.349,.124),black);
  part(cart,new T.BoxGeometry(.18,.114,.13),orange,0,-.157);
  for(const dx of [-.044,.044])cylinder(cart,.017,.019,aluminium,dx,.056,.063);
  // Cartridge bottom .132, tip .081 with the arm down.
  const needle=part(cart,new T.ConeGeometry(.014,.056,12),aluminium,0,-.157,-.088);
  needle.rotation.x=-Math.PI/2;
  const tone={angle:tonearm.rest,raise:1,travelling:false};
  let spin=0,velocity=0,kick=0;
  const plain=paper.material.map.image;
  return {group,sleeve(art){
    const map=paper.material.map;
    if(!art)map.image=plain;
    else {
      const c=sheet(768,768);
      c.drawImage(plain,0,0);
      const w=art.naturalWidth||art.width,h=art.naturalHeight||art.height;
      const scale=715/Math.min(w,h);
      c.save();c.beginPath();c.arc(384,384,355,0,tau);c.clip();
      c.drawImage(art,384-w*scale/2,384-h*scale/2,w*scale,h*scale);c.restore();
      map.image=c.canvas;
    }
    map.needsUpdate=true;
  },cue(){kick=1;},tick({aspect,dt,still,x,y,playing,progress,time,wallpaper,height,at,narrow}){
    group.rotation.set(.035+.042*y,-.055+.064*x,-.064,'YXZ');
    placePortable(group,'vinyl',narrow?.636:wallpaper?.953:.822,at,height,aspect,narrow,wallpaper);
    pilot.color.set(playing?'#6affc1':'#ff8749');
    const step=still?1:1-Math.exp(-dt*3);
    velocity+=((playing?tau*5/9:0)-velocity)*step;
    if(!still)spin=(spin+dt*(velocity+kick*7))%tau;
    kick*=1-step;
    cue(tone,playing,progress,dt,still);
    arm.rotation.z=tone.angle;
    arm.position.z=.222+.071*tone.raise;
    paper.rotation.z=-spin;
    surface.uniforms.rotation.value=spin;
    surface.uniforms.lean.value=x*.24+y*.13+Math.sin(time*.41)*.055;
  }};
}
