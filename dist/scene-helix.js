// Helix. A curled photographic proof rides up a spiral of liquid chrome.
// Only the four print surfaces (including their margins) accept input.
import * as T from './vendor/three.module.js';

const tau = Math.PI * 2;
const { clamp, euclideanModulo } = T.MathUtils;
const vertex = `
  varying vec3 n, view;
  varying vec2 coord;
  void main() {
    n = normalMatrix*normal;
    view = (modelViewMatrix*vec4(position,1.)).xyz;
    coord = uv;
    gl_Position = projectionMatrix*vec4(view,1.);
  }`;

// An analytic studio reflected in a mirror finish. Two ceiling panels,
// a long slot light, a black flag and a streak of colour from the floor.
function silver() {
  return new T.ShaderMaterial({
    vertexShader:vertex,
    fragmentShader:`
      varying vec3 n, view;
      float panel(vec3 r, vec3 face, float width, float blur) {
        float d = 1.-dot(r,normalize(face));
        return 1.-smoothstep(width,width+blur,d);
      }
      void main() {
        vec3 normal=normalize(n), eye=normalize(view), r=reflect(eye,normal);
        float horizon=r.y-.11*r.x;
        vec3 metal=mix(vec3(.055,.095,.19),vec3(.87,.94,.99),
          smoothstep(-.73,.04,horizon));
        metal=mix(metal,vec3(.034,.11,.44),smoothstep(.00,.026,horizon));
        metal=mix(metal,vec3(.76,.89,1.),smoothstep(.02,.76,horizon));
        metal+=vec3(.13,.26,.63)*smoothstep(.44,.91,-horizon);
        metal*=1.-.77*exp(-pow(abs(horizon+.12)*18.,2.));
        metal+=vec3(.28,.4,.77)*exp(-abs(r.x+r.y*.55-.41)*28.);
        metal+=vec3(.74,.73,.65)*panel(r,vec3(-.65,.72,.27),.22,.045);
        metal+=vec3(.82,.86,.93)*panel(r,vec3(.93,-.29,.42),.07,.009);
        metal+=vec3(.97,.98,1.)*panel(r,vec3(-.1,.32,.90),.016,.009);
        metal=mix(metal,vec3(.88,.99,.19),.89*exp(-abs(horizon+.59)*32.));
        float rim=pow(1.-abs(dot(normal,eye)),5.);
        gl_FragColor=vec4(mix(metal,vec3(.87,.94,1.),rim),1.);
      }`,
  });
}

function sculpture(scene) {
  const group = new T.Group(), chrome = silver();
  const lime = new T.MeshBasicMaterial({color:0xefff6b});
  scene.add(group);

  // Build the coil along a tapered axis. Inflate sections around the
  // tight turns, leaving slimmer wire on the far side of the sculpture.
  const points=[], trace=[];
  for(let i=0;i<=188;i++){
    const f=i/94-1, a=tau*f-.58;
    const x=2.34*Math.sin(a), y=f*2.64, z=-2.5+2*Math.cos(a);
    points.push(new T.Vector3(x,y,z));
    trace.push(new T.Vector3(x*1.14,y-.07,z+.31*Math.cos(a)));
  }
  const path=new T.CatmullRomCurve3(points);
  const coil=new T.TubeGeometry(path,224,1,24,false);
  const { position, normal, uv }=coil.attributes;
  const center=new T.Vector3(), axis=new T.Vector3();
  const radius = u => .17+.142*Math.pow(Math.sin(14*u+.27),2)+.094*Math.cos(5*u+.32);
  for(let j=0;j<=224;j++){
    path.getPointAt(j/224,center);
    for(let k=0;k<=24;k++){
      const i=j*25+k;
      axis.fromBufferAttribute(normal,i);
      const scale=radius(j/224)*(1+.065*Math.cos(10*j/224+tau*uv.getY(i)*3));
      position.setXYZ(i,center.x+scale*axis.x,center.y+scale*axis.y,center.z+scale*axis.z);
    }
  }
  coil.computeVertexNormals();
  const thread = new T.TubeGeometry(new T.CatmullRomCurve3(trace),200,.016,7,false);
  group.add(new T.Mesh(coil,chrome),new T.Mesh(thread,lime));
  const sphere = new T.SphereGeometry(1,40,28);
  function bead(p,r,material) {
    const b=new T.Mesh(sphere,material);
    b.position.copy(p);
    b.scale.setScalar(r);
    group.add(b);
    return b;
  }
  for (const end of [0,1]) {
    bead(points[end*188],radius(end)*1.09,chrome);
    bead(trace[end*188],.055,lime);
  }
  const floating=[
    bead(new T.Vector3(-2.27,1.51,.1),.357,chrome),
    bead(new T.Vector3(-1.91,1.94,-.1),.085,lime),
    bead(new T.Vector3(2.06,-1.73,.29),.46,chrome),
    bead(new T.Vector3(2.67,-1.12,-.06),.137,chrome),
    bead(new T.Vector3(1.54,-2.11,.0),.112,lime)
  ].map(b=>[b,b.position.clone()]);
  group.traverse(object=>{object.raycast=()=>{};});
  return (x,y,phase,span) => {
    group.scale.set(span,1,1);
    group.rotation.set(.049*y,.14*x+.16*Math.sin(phase),.17+.042*x);
    floating.forEach(([b,p],i) => {
      b.position.set(p.x+.14*Math.sin(phase+i),p.y+.115*Math.cos(phase+i),p.z+.24*x);
    });
  };
}

function label(item) {
  const canvas=document.createElement('canvas');
  canvas.width=768; canvas.height=60;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#efff6b'; ctx.fillRect(0,0,768,60);
  ctx.fillStyle='#071340'; ctx.font='900 44px Arial';
  ctx.fillText('0'+(item.index+1),18,46);
  ctx.font='bold 32px monospace';
  ctx.fillText('GOSTER   /   '+item.year,98,41);
  for(let i=540;i<750;i+=5) ctx.fillRect(i,11,1+((i*17)%7)*.55,38);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

function print(scene,item) {
  const geometry=new T.PlaneGeometry(2,3,22,32);
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{cover:{value:item.map},serial:{value:label(item)},focus:{value:1}},
    vertexShader:vertex,
    fragmentShader:`
      varying vec2 coord;
      varying vec3 n, view;
      uniform sampler2D cover, serial;
      uniform float focus;
      void main(){
        vec2 uv=(coord-vec2(.018,.069))/vec2(.964,.918);
        vec3 art=linearToOutputTexel(texture2D(cover,uv)).rgb;
        vec3 title=linearToOutputTexel(texture2D(serial,coord*vec2(1.,18.))).rgb;
        vec3 paper=vec3(.995,.985,.945);
        if (max(abs(uv.x-.5),abs(uv.y-.5))<.5) paper=art;
        if (coord.y<1./18.) paper=title;
        vec3 normal=normalize(n);
        vec3 light=normalize(vec3(-.54,.84,.9));
        float diffuse=dot(normal,light);
        vec3 reflected=reflect(normalize(view),normal);
        float highlight=pow(max(0.,dot(reflected,light)),22.);
        float line=exp(-abs(reflected.x+.43*reflected.y-.32)*30.);
        vec3 color=paper*(.79+.28*diffuse);
        color+=vec3(.92,.97,1.)*(.19*highlight+.095*line);
        color=mix(vec3(.008,.033,.135),color,focus);
        gl_FragColor=vec4(color,1.);
      }`,
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.userData.pick=item.index;
  scene.add(mesh);

  // Update actual vertices so ray tests follow the warped outer edges.
  const {uv,position}=geometry.attributes;
  return (d,x,y,hover,span,slots) => {
    const i=Math.floor(d), t=d-i;
    const start=slots[i], end=slots[(i+1)%slots.length];
    const leg=k=>T.MathUtils.lerp(start[k],end[k],t);
    const lift=Math.sin(t*Math.PI);
    const rise=i===0 ? 1 : i===slots.length-1 ? -1 : 0;
    const foldAway=i===slots.length-2 && slots.length>2 ? lift : 0;
    const near=leg(6);
    const compact=Math.min(1,span);
    // With two prints the return leg shares both endpoints. Separate
    // the arcs in all three axes so one print passes under the other.
    const pass=slots.length===2 ? rise*lift : 0;
    mesh.position.set((leg(0)+.12*rise*lift-.71*pass)*span+.045*x,
      leg(1)+.05*y+.04*lift+.47*pass-.13*Math.abs(pass),leg(2)+.28*rise*lift-.42*foldAway+.32*pass);
    mesh.rotation.set(.045-.082*y-.06*rise*lift,leg(4)+.094*x,
      leg(5)+.05*x+.08*lift);
    mesh.scale.setScalar(leg(3)*(1-.48*foldAway-.09*lift)*compact);
    material.uniforms.focus.value=hover===item.index ? 1 : .88+.12*near;
    for(let j=0;j<uv.count;j++){
      const a=uv.getX(j)*2-1,b=uv.getY(j)*2-1;
      const fold=a+.34*b;
      const curl=-.29*fold*fold+.28*b*b+.23*a*b+.185*lift*b;
      position.setXYZ(j,1.025*a,1.62*b+.155*a*a,curl+.12*x*a*b);
    }
    position.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  };
}

export function createScene({scene,items}) {
  const coil=sculpture(scene);
  const shadow=new T.Mesh(new T.PlaneGeometry(6.7,.85),new T.ShaderMaterial({
    vertexShader:vertex,transparent:true,depthWrite:false,
    fragmentShader:`
      varying vec2 coord;
      void main() {
        vec2 v=(coord-.5)*2.;
        gl_FragColor=vec4(.015,.022,.24,.78*exp(-5.*dot(v,v)));
      }`,
  }));
  shadow.raycast=()=>{};
  scene.add(shadow);
  const prints=items.map(item=>print(scene,item));
  // Positions on the helix in order, with a low return leg:
  // x, y, z, size, yaw, roll, light.
  const slots=[[-.072,-.19,2.08,.809,.14,.16,1]];
  if(items.length>1) slots.push([1.92,.855,1.08,.619,-.53,-.21,0]);
  if(items.length>3) slots.push([-.29,1.84,.78,.36,-.24,-.16,0]);
  if(items.length>2) slots.push([-1.925,-.795,1.09,.609,.52,.33,0]);
  return function pose({aspect,x,y,cursor,active,hover,reduced}){
    if(reduced){cursor=active;x=y=0;}
    const span=clamp(aspect/1.18,.83,1.23);
    const n=items.length;
    const phase=n>1 ? cursor*tau/n : 0;
    coil(x,y,phase,span);
    shadow.position.set(-.13*x,-2.72,-.56);
    shadow.scale.x=span;
    prints.forEach((set,i)=>{
      const d=n>1 ? euclideanModulo(i-cursor,n) : 0;
      set(d,x,y,hover,span,slots);
    });
  };
}
