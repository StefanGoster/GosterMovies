// Night Drive. Billboard pylons on a ribbon of neon between towers.
import * as T from './vendor/three.module.js';
const unit = T.MathUtils;
function city() {
  const c=document.createElement('canvas');
  c.width=384;c.height=768;
  const pen=c.getContext('2d');
  pen.fillStyle='#0b071e';pen.fillRect(0,0,384,768);
  for(let y=0;y<768;y+=16)for(let x=0;x<384;x+=12){
    const level=Math.abs(Math.sin(x*31.125+y*12.22));
    if(level<.72)continue;
    pen.fillStyle=level>.985 ? '#fbc3ae':level>.93?'#a8569a':'#45397f';
    pen.fillRect(x+2,y+1,8,6);
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return map;
}

export function environment({scene,camera}) {
  const uniforms={dir:{value:new T.Vector2()},aspect:{value:1},tick:{value:0},shade:{value:0}};
  const skyline=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,.999,1.);}`,
    fragmentShader:`varying vec2 v;
      uniform vec2 dir;
      uniform float aspect,tick,shade;
      float hash(float v){return fract(sin(v*432.4)*216.75);}
      void main(){
        float phone=1.-smoothstep(.65,1.,aspect);
        vec2 p=(v-vec2(.32+.18*phone,.43+.15*phone)-dir*.017)*vec2(aspect,1.);
        vec2 rel=p-vec2(0.,.11);
        float r=length(rel);
        vec3 ink=mix(vec3(.017,.003,.059),vec3(.14,.012,.115),exp(-abs(p.y)*4.));
        ink+=vec3(.62,.026,.082)*exp(-5.*r);
        if(r<.255 && (rel.y>.035 || fract((rel.y+.26)*44.)>.06-rel.y*2.9)){
          ink+=mix(vec3(.75,.005,.22),vec3(1.,.65,.16),smoothstep(-.12,.25,rel.y));
        }
        for(int i=0;i<3;i++){
          float f=float(i);
          vec2 q=(p+vec2(dir.x*f*.012+f,0.))*vec2(35.-f*10.,1.);
          float h=hash(floor(q.x));
          if(q.y<.16*h-f*.047){
            float l=step(.94,hash(floor(q.x*7.)+floor(q.y*140.)*31.));
            ink=mix(vec3(.018,.006,.04),vec3(.13,.016,.14),.32*(2.-f))+
             vec3(.25,.056,.12)*l*step(.41,fract(q.y*140.))*step(.38,fract(q.x*7.));
          }
        }
        if(p.y<-.1){
          vec2 q=vec2(p.x*.82,.72)/(-p.y-.077);
          q.y-=tick;vec2 line=abs(fract(q)-.5)/max(fwidth(q),vec2(.001));
          float grid=1.-smoothstep(.1,1.3,min(line.x,line.y));
          ink=mix(vec3(.012,.003,.035),vec3(.25,.025,.32),grid*smoothstep(.09,.39,-p.y)*.53);
        }
        ink*=(.87-.6*smoothstep(.40,.75,v.x))*(1.-.87*shade);
        gl_FragColor=vec4(ink,.92);
        #include <colorspace_fragment>
      }`
  }));
  skyline.frustumCulled=false;skyline.renderOrder=-1;
  scene.add(skyline);
  const towers=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({map:city(),color:0x977fbf}),26);
  const m=new T.Object3D();
  for(let i=0;i<26;i++) {
    const side=i%2?-1:1, n=Math.floor(i/2);
    const h=2.3+3.6*Math.abs(Math.sin(n*14.78+side));
    m.scale.set(1+n*.06,h,1.12);
    m.position.set(side*(4.75+.51*n),-4.3+h*.5,-n*1.38);
    m.updateMatrix();towers.setMatrixAt(i,m.matrix);
  }
  scene.add(towers);
  return ({x,y,aspect,time,scroll,reduced,shelf})=>{
    const t=reduced?0:time*.32+scroll*2;
    uniforms.aspect.value=aspect;
    uniforms.shade.value=shelf ? 1 : reduced ? .74 : unit.smoothstep(scroll,.08,.6);
    uniforms.dir.value.set(x,y);
    uniforms.tick.value=t;
    towers.scale.x=aspect/1.56;
    towers.position.set(-x*.28,.23*y+.24*Math.sin(t),.59*Math.sin(t*.41));
    camera.position.x=x*.21;
  };
}

function tube(path,radius,ink) {
  const pts=path.map(v=>new T.Vector3(...v));
  return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),Math.max(12,pts.length*3),radius,5),new T.MeshBasicMaterial({color:ink}));
}
function glow(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const p=c.getContext('2d'),g=p.createRadialGradient(64,64,0,64,64,64);
  for(const [v,s] of [[0,'#fff'],[.075,'#ffedd5'],[.29,'#ff42a670'],[1,'#48005300']])g.addColorStop(v,s);
  p.fillStyle=g;p.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}
export function createScene({scene,camera,items}){
  const route=new T.Group();scene.add(route);
  const flares=glow();
  const lamp=new T.SpriteMaterial({map:flares,blending:T.AdditiveBlending,transparent:true,depthWrite:false});
  const steel=new T.MeshPhongMaterial({color:0x181631,shininess:26});
  const light=new T.PointLight(0xff3995,46,15);
  scene.add(light,new T.HemisphereLight(0xffc4f4,0x989fff,1.7));
  const rail=[];
  for(let i=0;i<=36;i++){
    const a=(i-18)*.067;
    rail.push([4.2*Math.sin(a),-2.29+.91*(1-Math.cos(a)),4.78*(Math.cos(a)-1)]);
  }
  for(const [dy,thick,col] of [[0,.125,0x100b28],[.11,.025,0xff44a1],[-.12,.022,0x66f1ff]]) {
    const r=tube(rail,thick,col);r.position.y=dy;route.add(r);
  }
  const lamps=Array.from({length:10},()=>{
    const s=new T.Sprite(lamp);s.scale.setScalar(.37);route.add(s);return s;
  });
  const board=new T.BoxGeometry(2.49,3.75,.18);
  const posters=items.map(({map,index})=>{
    const g=new T.Group();route.add(g);
    const mount=new T.Mesh(board,steel);
    g.add(mount);
    const arm=new T.Mesh(new T.BoxGeometry(.13,.48,.12),steel);
    arm.position.y=-2.05;g.add(arm);
    const face=new T.Mesh(new T.PlaneGeometry(2.32,3.48),new T.MeshBasicMaterial({map}));
    face.position.z=.096;g.add(face);
    const led=new T.Mesh(new T.PlaneGeometry(2.42,3.63),new T.MeshBasicMaterial({color:index%2?0x71f8ff:0xff58a3}));
    led.position.z=.092;g.add(led);
    for(const side of [-1,1]){
      const s=new T.Sprite(lamp);s.scale.setScalar(.9);s.position.set(1.02*side,1.87,.16);g.add(s);
    }
    g.userData.pick=index;
    return {g,face};
  });
  return ({aspect,hover,x,y,time,cursor})=>{
    const compact=unit.clamp((1.76-aspect)/.72,0,1);
    route.scale.setScalar(1.04-.28*compact);
    route.rotation.set(-y*.056,.14*x,.034*x);
    route.position.y=.12+.08*Math.cos(time);
    light.position.set(x*5,4+y,3);
    camera.position.set(-x*.36,y*.28,9);
    lamps.forEach((s,i)=>{
      const a=unit.euclideanModulo((i/10+cursor*.23+time*.04),1)*2.36-1.18;
      s.position.set(4.2*Math.sin(a),-2.26+.91*(1-Math.cos(a)),4.78*(Math.cos(a)-1)+.13);
    });
    posters.forEach(({g,face},i)=>{
      const p=unit.euclideanModulo(i-cursor+2,4)-2;
      const focus=Math.abs(p);
      const a=unit.clamp(p,-1.35,1.35)*.822;
      const size=unit.clamp(1.08-.28*focus,.4,1.08)*unit.smoothstep(2-focus,0,.7);
      g.visible=size>.005;
      g.scale.setScalar(size);
      g.position.set(4.2*Math.sin(a),-2.29+.91*(1-Math.cos(a))+2.26*size,4.78*(Math.cos(a)-1));
      g.rotation.set(.03*y,-a*.79-.11+.16*x,.02*Math.sin(time*.77+i));
      face.material.color.setScalar(hover===i?1:unit.clamp(1.12-.29*focus,.44,1));
    });
  };
}
