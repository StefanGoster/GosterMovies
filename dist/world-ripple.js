// Waterborne prints stitched into ripstop silk. The CPU updates the wind mesh
// so the Three raycaster can follow the actual warp and curled edges.
import * as T from './vendor/three.module.js';
const tau=Math.PI*2;
const mix=T.MathUtils.lerp;

function sail(scene,item) {
  const tint=new T.Color([0x68fbea,0xb9daff,0x94f8cc,0x82daff][item.index%4]);
  const geometry=new T.PlaneGeometry(1,1,28,32);
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{tint:{value:tint},art:{value:item.map},shine:{value:0},level:{value:1}},
    vertexShader:`
      varying vec2 v;
      varying vec3 P;
      void main(){
        v=uv;
        vec4 p=modelViewMatrix*vec4(position,1.);
        P=p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 v;
      varying vec3 P;
      uniform vec3 tint;
      uniform sampler2D art;
      uniform float shine,level;
      void main(){
        vec2 q=min(v,1.-v)*vec2(1.,1.5);
        float edge=min(q.x,q.y);
        vec3 n=normalize(cross(dFdx(P),dFdy(P)));
        vec3 eye=normalize(-P);
        vec3 reflected=reflect(-eye,n);
        float rim=pow(1.-abs(dot(n,eye)),3.);
        float ridge=reflected.x+.24*reflected.y+.25*shine;
        float glint=pow(max(0.,dot(reflected,normalize(vec3(.65,.26,.84)))),10.);
        vec3 ink=texture2D(art,(v-.5)*1.035+.5).rgb;
        vec3 rgb=ink*(.85+.15*n.y+.16*n.z);
        rgb+=tint*(.035+.036*glint)*(.5+.5*sin(4.*ridge+shine));
        rgb+=tint*.33*rim+vec3(.064,.105,.10)*glint;
        // Wide hem with a fine woven seam and a translucent roll at the cut.
        float thread=sin(v.x*1800.)*sin(v.y*2700.);
        rgb*=1.+.049*thread*(1.-smoothstep(.002,.005,fwidth(v.y)));
        float l=1.-smoothstep(.003,.016,edge);
        rgb=mix(rgb,vec3(.035,.29,.27)*(.38+.7*n.z)+.26*tint*glint,l);
        float stitch=step(.35,fract((v.x+1.5*v.y)*50.));
        rgb+=.6*tint*stitch*exp(-abs(edge-.014)*490.);
        rgb+=tint*(.82+.27*glint)*exp(-edge*470.);
        rgb+=.065*exp(-abs(edge-.021)*320.);
        rgb+=.15*tint*exp(-abs(ridge-.28)*13.);
        gl_FragColor=vec4(rgb*level,1.);
        #include <colorspace_fragment>
      }`
  });
  const sheet=new T.Mesh(geometry,material);
  sheet.userData.pick=item.index;
  scene.add(sheet);
  const p=geometry.attributes.position,uv=geometry.attributes.uv;
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),3.7);
  return {sheet, billow(time,pressure,light,level) {
    material.uniforms.shine.value=light;
    material.uniforms.level.value=level;
    for(let i=0;i<p.count;i++){
      const u=uv.getX(i)-.5,v=uv.getY(i)-.5;
      const wave=3.65*v-5.28*u+time;
      const crest=Math.sin(wave)*Math.cos(2.1*u);
      const roll=Math.sin(9.2*u-3.4*v+time*.63);
      const twist=.5-v;
      const dx=twist*(.34*Math.sin(6.1*v+time)+pressure*.57+.21);
      const dy=-.33*u+.18*Math.sin(u*4.-1.9*v+time)-.17*twist*crest;
      const dz=crest*(.34+.15*twist)+.09*roll+.68*pressure*u-.5*u*u;
      p.setXYZ(i,3.03*u+dx,4.48*v+dy,dz);
    }
    p.needsUpdate=true;
  }};
}

// Veils of translucent silk extending beyond the jackets, lit by wave crests.
function ribbon(scene,layer) {
  const phase={value:0};
  const w={value:1};
  const fabric=new T.Mesh(new T.PlaneGeometry(1,1,80,8),new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{phase,w,layer:{value:layer}},
    vertexShader:`
      uniform float phase,w,layer;
      varying vec2 v;
      varying float sheen;
      void main(){
        v=uv;
        float u=uv.x*2.-1.,h=uv.y-.5;
        float t=phase+4.5*u+layer*3.;
        float wave=sin(t+.74*h);
        vec3 p=vec3(u*w*3.9,(layer>.5?-1.94:1.52)+.49*wave+.7*h*cos(t)+.54*u,0.);
        p.z=-1.8+1.14*cos(t)+h*.92;
        sheen=wave;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      varying float sheen;
      void main(){
        float a=min(v.y,1.-v.y);
        float alpha=(.08+.12*sheen*sheen+.66*exp(-a*65.)+.043*sin(v.y*190.));
        vec3 water=mix(vec3(.005,.34,.59),vec3(.31,1.,.74),.5+.5*sheen);
        gl_FragColor=vec4(water,alpha*smoothstep(0.,.2,min(v.x,1.-v.x)));
        #include <colorspace_fragment>
      }`
  }));
  fabric.frustumCulled=false;
  scene.add(fabric);
  return (aspect,t)=>{ w.value=aspect; phase.value=t; };
}

// Highlights and the displaced image of the waterline inside each drop.
function bubbles(scene,count,far) {
  const geometry=new T.SphereGeometry(1,22,14);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{gain:{value:far ? .42:.97}},
    vertexShader:`
      varying vec3 N,D;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        N=normalMatrix*normal;
        D=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform float gain;
      varying vec3 N,D;
      void main(){
        vec3 n=normalize(N);
        float edge=1.-max(0.,dot(n,normalize(D)));
        float band=sin(n.y*5.+n.x*n.x);
        float key=pow(max(0.,dot(n,normalize(vec3(-.42,.67,.58)))),45.);
        float glint=pow(max(0.,dot(n,normalize(vec3(.52,-.72,.32)))),15.);
        float glass=.17+.19*band+.43*edge;
        vec3 rgb=mix(vec3(.006,.053,.12),vec3(.5,1.,.9),glass)+key+glint;
        gl_FragColor=vec4(rgb,gain*min(1.,.36+.72*edge+key+.4*glint));
        #include <colorspace_fragment>
      }`
  });
  const beads=Array.from({length:count},()=>{
    const b=new T.Mesh(geometry,material);
    scene.add(b);
    return b;
  });
  return (aspect,t,x,y)=>{
    beads.forEach((b,i)=>{
      const side=i%2===0?1:-1;
      const d=far?1.4+.23*Math.sin(i*1.1):.94+.22*Math.cos(i*2.28);
      const r=(i%5===0 ? .21:.075)+.055*Math.sin(i*21.);
      const px=side*(.64+.21*Math.cos(1.1*i+t*.27))+.04*x;
      const py=2.19*Math.sin(5.7*i+1.07+t*.32)+.15*y;
      b.position.set(px*3*aspect*d,py*d,9*(1-d));
      b.scale.setScalar(r*d*(far?1.7:1));
    });
  };
}

export function createScene({scene,items}) {
  const flags=items.map(item=>sail(scene,item));
  const up=ribbon(scene,0),down=ribbon(scene,1),drops=bubbles(scene,12,false);
  const stops=[[0,.02,.44,1,.21,-.06],[.64,.35,-3.6,.56,-.65,-.19],
    [.40,-.53,-7.3,.395,-.41,.23],[-.62,-.07,-3.45,.58,.76,.18]];
  return ({aspect,x,y,cursor,active,hover,reduced,time=0})=>{
    if(reduced) {x=y=time=0;cursor=active;}
    const compact=T.MathUtils.clamp((1.56-aspect)*2.5,0,1);
    const pressure=Math.sin(tau*cursor);
    const phase=.62*time+.72*x-.34*y+pressure*.35;
    up(aspect,phase);down(aspect,phase+.64);
    drops(aspect,time,x,y);
    flags.forEach(({sheet,billow},index)=>{
      const slot=T.MathUtils.euclideanModulo(index-cursor,flags.length);
      const start=Math.floor(slot);
      const t=slot-start;
      const from=stops[start],to=stops[(start+1)%flags.length];
      const f=k=>mix(from[k],to[k],t);
      const bow=Math.sin(t*Math.PI);
      const z=f(2)-bow*(start===2?3.28:0);
      const d=1-z/9;
      const near=f(3);
      const rise=.095*Math.sin(.7*time+index*1.14);
      const s=.938*near*(1-.07*compact);
      const px=f(0)*3*aspect-.16*x*s;
      const py=f(1)*3+rise+(start===2?-.44:.22)*bow+y*.09*s;
      sheet.scale.setScalar(s*d);
      sheet.position.set(px*d,py*d,z);
      sheet.rotation.set(.075-.22*y,f(4)+.23*x,f(5)+.035*Math.sin(time*.6+index)-.042*pressure);
      billow(phase+index*1.23,.52*pressure+x*.18,x+.22*y,hover===index?1.22:.31+.69*near);
    });
  };
}

export function environment({scene}) {
  const uniforms={gaze:{value:new T.Vector2()},aspect:{value:1},phase:{value:0}};
  const surface=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=vec4(position.xy,.9999,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform vec2 gaze;
      uniform float aspect,phase;
      void main(){
        vec2 q=(v-.5)*vec2(aspect,1.)+.046*gaze;
        float h=1.-v.y;
        float x=q.x/(.35+h);
        float ray=.5+.5*sin(9.*x+.3*phase+sin(24.*x+.13*phase));
        ray*=.48+.52*pow(abs(cos(25.*x+.31*phase)),5.);
        vec2 p=q*vec2(5.,14.)/(.32+h);
        vec2 b=p+1.35*sin(p.yx+phase*.53)+.75*cos(p*.88+phase*.23);
        float caustic=1.-abs(.55*sin(b.x-phase*.24)+.45*cos(b.y+phase*.32));
        float foam=pow(caustic,13.);
        float top=exp(-h*8.);
        float intensity=.12*ray*exp(-h*1.75)+top*(.045+.44*foam);
        vec3 rgb=mix(vec3(.01,.28,.59),vec3(.18,.97,.85),caustic);
        gl_FragColor=vec4(rgb,intensity);
        #include <colorspace_fragment>
      }`
  }));
  surface.frustumCulled=false;
  surface.renderOrder=-100;
  scene.add(surface);
  const deep=bubbles(scene,14,true);
  return ({aspect,x,y,time=0,scroll=0,reduced})=>{
    if(reduced) time=scroll=x=y=0;
    const phase=time*.81+scroll*1.3;
    uniforms.gaze.value.set(x,y);
    uniforms.phase.value=phase;
    uniforms.aspect.value=aspect;
    deep(aspect,phase,-x,-y);
  };
}
