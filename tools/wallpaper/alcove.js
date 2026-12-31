// The screen is the open face of a cabinet. Use the same camera, depth
// buffer and unit scale as the playable hardware. Only the contents move.
import * as T from './vendor/three.module.js';
import {RoundedBoxGeometry} from './rounded.js';
import {studioImage} from './studio-light.js';
import {sheet,tones} from './set-art.js';
import {releases} from './release-scene.js';
import {activity,joinery,objectPose,playerPose,dockedPose,floor,ceiling,back,lip} from './recess.js';
const {PI,cos,sin}=Math;
const mark=(p,geo,mat,x,y,z)=>{
  const obj=new T.Mesh(geo,mat);
  p.add(obj);obj.position.set(x,y,z);
  return obj;
};
const block=(p,w,h,d,m,x,y,z,r=0)=>mark(p,r?
  new RoundedBoxGeometry(w,h,d,2,Math.min(r,h/2,d/2,w/2)):new T.BoxGeometry(w,h,d),m,x,y,z);
const basic=color=>new T.MeshBasicMaterial({color});
const alloy=(color,roughness=.32,metalness=.74)=>new T.MeshStandardMaterial({color,roughness,metalness});
const plane=(p,w,h,m,x,y,z)=>mark(p,new T.PlaneGeometry(w,h),m,x,y,z);
function repeat(p,geo,m,n,step){
  const o=new T.InstancedMesh(geo,m,n);
  const part=new T.Object3D();
  for(let i=0;i<n;i++){
    step(part,i);part.updateMatrix();
    o.setMatrixAt(i,part.matrix);
  }
  p.add(o);o.computeBoundingSphere();return o;
}
function softness(g,intensity=.85){
  const c=sheet(192,192);
  const brush=c.createRadialGradient(96,96,8,96,96,96);
  for(const [t,v] of [[0,1],[.4,.71],[.64,.29],[.82,.092],[1,0]])brush.addColorStop(t,'rgba(26,7,1,'+v+')');
  c.fillStyle=brush;c.fillRect(0,0,192,192);
  const map=new T.CanvasTexture(c.canvas);map.colorSpace=T.SRGBColorSpace;
  const o=plane(g,1,1,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:intensity}),0,floor+.002,0);
  o.rotation.x=-PI*.5;o.renderOrder=-2;
  return o;
}
function shade(parent,x,y,z,r,tint){
  const p=new T.Group();parent.add(p);p.position.set(x,ceiling,z);
  const support=new T.Group();p.add(support);support.position.set(-x,-ceiling,-z);
  const cord=p;
  return fixture(support,x,y,z,r,tint,cord);
}
function fixture(p,x,y,z,r,tint,cord){
  const stem=alloy('#694121',.3,.64),brass=alloy('#f8c378'),glass=basic(tint);
  const thread=ceiling-y;
  mark(p,new T.CylinderGeometry(.003,.003,thread,12),stem,x,y+thread*.5,z);
  mark(p,new T.CylinderGeometry(.052,.048,.027,56),brass,x,ceiling-.011,z);
  mark(p,new T.CylinderGeometry(r*.29,r*.38,.062,64),stem,x,y+.019,z);
  mark(p,new T.CylinderGeometry(r*.379,r*.379,.009,64),brass,x,y-.01,z);
  // Pleated linen over a translucent diffuser, rounded rolled edges.
  const n=144,verts=[],colors=[],index=[];
  for(const [radius,height,lum] of [[.33,0,.36],[.69,-.17,.69],[.93,-.46,.92],[1,-.79,1],[1,-.89,.69],[.99,-.91,.46]]){
    const k=verts.length/3;
    for(let i=0;i<=n;i++){
      const t=2*PI*i/n,delta=i%2?.013:-.015;
      const shade=lum*(.84+delta*7.6+.084*cos(t-1));
      verts.push(r*(radius+delta)*cos(t),height*r,r*(radius+delta)*sin(t));
      colors.push(shade*1.2,shade*.766,shade*.392);
      if(k&&i){
        const a=k+i,b=a-n-1;
        index.push(a,b,b-1,a,b-1,a-1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(index);
  const linen=mark(p,geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),x,y-.01,z);
  mark(p,new T.CylinderGeometry(r*.955,r*.951,.007,96),glass,x,y-.91*r-.012,z);
  const bulb=mark(p,new T.SphereGeometry(r*.419,42,28),basic('#fff9cf'),x,y-.854*r,z);
  bulb.scale.y=.62;
  const c=sheet(320,320),glow=c.createRadialGradient(160,160,7,160,160,159);
  for(const [s,a] of [[0,.84],[.17,.36],[.3,.164],[.54,.047],[1,0]])glow.addColorStop(s,'rgba(255,167,74,'+a+')');
  c.fillStyle=glow;c.fillRect(0,0,320,320);
  const map=new T.CanvasTexture(c.canvas);map.colorSpace=T.SRGBColorSpace;
  const flare=plane(p,r*5,r*5,new T.MeshBasicMaterial({map,transparent:true,opacity:.73,depthWrite:false,
    blending:T.AdditiveBlending}),x,y-.79*r,z+r+.001);
  const on=new T.Color('#fff9cf'),off=new T.Color('#70553f');
  return (angle,power)=>{
    cord.rotation.z=angle;
    linen.material.color.setScalar(.135+.865*power);
    bulb.material.color.lerpColors(off,on,power);
    glass.color.copy(bulb.material.color);flare.material.opacity=.78*power;
  };
}
// Soft light falloff from a continuous strip, contact shading in the
// joinery and a small window reflection integrated into the wood finish.
// Filter the finest detail by the projected footprint on the panel.
function surface(type,aspect,room,wood,grit){
  const frame=joinery(aspect);
  return new T.ShaderMaterial({
    uniforms:{wood:{value:wood},finish:{value:grit},power:{value:1},accent:{value:new T.Color(tones[room][2])},
      extent:{value:new T.Vector2(frame.width,frame.tall?1:0)},tint:{value:new T.Color(tones[room][1])}},
    defines:{MODE:type},
    vertexShader:`
      varying vec3 q,n;
      void main(){
        vec4 p=vec4(position,1.0);
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
        #endif
        vec4 w=modelMatrix*p;
        q=w.xyz/3.;
        n=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      uniform sampler2D wood,finish;
      uniform vec3 accent,tint;
      uniform vec2 extent;
      uniform float power;
      varying vec3 q,n;
      float sq(float z){return z*z;}
      void main(){
        float dx=max(.0,extent.x-abs(q.x));
        float dy=max(.0,q.y+.786);
        float dz=max(.0,q.z+1.23);
        float roof=max(.0,.885-q.y);
        float face=1.-smoothstep(-.785,.305,q.z);
        vec3 N=normalize(n);
        vec3 v=normalize(vec3(0.,0.,3.)-q);
        vec3 light=normalize(vec3(-.62,.92,.19)-q*.2);
        vec2 grainUV=abs(N.x)>.54?q.zy:abs(N.y)>.54?q.xz:q.xy;
        #if MODE == 1 || MODE == 4
          grainUV=grainUV.yx;
        #endif
        grainUV=grainUV*.31+vec2(.34,.81);
        vec3 b=texture2D(wood,grainUV).rgb;
        float grain=texture2D(finish,grainUV).r;
        b=mix(b,vec3(dot(b,vec3(.42,.43,.15))),.22);
        b=mix(b,b*(tint+vec3(.21,.22,.22))*3.,.36);
        b*=vec3(.48,.343,.281);
        vec3 outColor=vec3(0.);
        float recess=.4+.6*smoothstep(0.,.104,dz);
        float edge=.36+.64*smoothstep(0.,.112,dx);
        float corner=.28+.72*smoothstep(0.,.16,min(roof,dy));
        float spot=power*exp(-sq((q.x+extent.x*.748)*2.26)-sq((q.y-.235)*1.85));
        float sheen=pow(1.-max(0.,dot(v,N)),4.);
        float beam=q.x+q.y*.276+q.z*.698;
        float sun=smoothstep(-.353,.02,beam)*(1.-smoothstep(1.04,1.62,beam));
        #if MODE == 0
          // Listening shelf, broad low reflection and a warm afternoon key.
          float dovetail=pow(max(.0,sin(beam*33.1+.3)),12.);
          float falloff=exp(-max(0.,dz)*1.95);
          float warmth=(1.-.72*dovetail)*sun;
          outColor=b*vec3(1.,.92,.80)*(.48+falloff*.19+warmth*1.76+spot*.35);
          outColor+=(.21*accent+.038)*exp(-sq((q.x-.894)*2.4))*(.36+grain)*(.22+sheen*2.3);
          outColor+=power*accent*.06*exp(-sq((q.x+extent.x*.696)*4.2))*(.21+grain);
          outColor=(outColor+.003*accent)*recess*edge;
        #elif MODE == 1
          // Real turned cheeks and the interior of the side walls.
          float pool=exp(-sq((q.z+.64)*1.9));
          outColor=b*(.109+.36*pool+.98*spot+sun*.24)*recess*(.23+.77*corner)*(.06+.75*face);
          outColor+=accent*(.008*pool+.084*spot)*recess*corner;
          float rake=exp(-sq((q.z+.874+.116*q.y)*5.1));
          outColor+=b*(.07+sun)*rake*corner;
        #elif MODE == 2
          outColor=b*(.167+.19*spot+sun*.26)*edge*recess*(.28+.72*face);
        #elif MODE == 3
          // The recessed linen baffle is matte, the edge is softly lit.
          vec2 weave=vec2(q.x*220.,q.y*178.);
          vec2 contrast=1.-smoothstep(vec2(.15),vec2(.54),fwidth(weave));
          float pattern=dot(cos(weave*6.283),contrast)*.061;
          vec3 base=.007+vec3(.116,.094,.09)*tint;
          outColor=base*(vec3(.54,.51,.46)+spot*accent*3.06+(1.+pattern)*grain*.233);
          outColor+=accent*.099*exp(-sq((q.y-.79)*5.4));
          outColor*=corner*edge*(.53+.52*pattern+.47*exp(-sq((q.x+.48)*1.8)));
        #elif MODE == 4
          float falloff=exp(-sq((roof-.1)*3.85));
          outColor=b*(.31+1.26*spot+falloff*1.87+sun*.43)*edge*corner;
          outColor*=.38+.62*max(N.z,.0);
        #else
          outColor=b*(.121+.16*sun+.18*spot);
        #endif
        outColor*=.87+.21*max(dot(N,light),0.);
        outColor+=accent*.026*pow(max(.0,dot(reflect(-v,N),light)),12.);
        outColor*=mix(.23+.59*smoothstep(-.65,.91,q.x),1.,power);
        gl_FragColor=vec4(outColor,1.);
        #include <colorspace_fragment>
      }`
  });
}
function shell(parent,aspect,room,instrument,wake){
  const g=new T.Group();parent.add(g);
  const {width:w,tall,opening,windowRight}=joinery(aspect);
  const trim=alloy('#8f6534',.26),champagne=alloy('#d4aa7e',.28,.81);
  const dark=alloy('#241c16',.59,.37),slot=basic('#1c1009'),warm=basic('#ffe4af');
  const length=lip-back,center=(lip+back)*.5,mid=(ceiling+floor)*.5,h=ceiling-floor;
  let active=true,pendant;
  function materialMap(name,base,col){
    const pixels=new Uint8Array([...base,255]);
    const texture=new T.DataTexture(pixels,1,1);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.needsUpdate=true;
    if(col)texture.colorSpace=T.SRGBColorSpace;
    studioImage(name).then(image=>{
      if(!active||!image)return;
      const t=new T.Texture(image);
      t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=12;
      if(col)t.colorSpace=T.SRGBColorSpace;
      t.needsUpdate=true;
      for(const m of boards)for(const v of Object.values(m.uniforms))if(v.value===texture)v.value=t;
      texture.dispose();wake();
    });
    return texture;
  }
  const wood=materialMap('walnut.jpg',[135,71,35],true),grit=materialMap('walnut-finish.jpg',[98,98,98]);
  const boards=Array.from({length:6},(_,i)=>surface(i,aspect,room,wood,grit));
  const [desk,sides,roof,fabric,ribs,front]=boards;
  block(g,2*w+.18,.185,length+.076,front,0,floor-.094,center-.022,.014);
  block(g,2*w+.005,.031,length,desk,0,floor-.016,center,.009);
  block(g,w*2,.008,.006,trim,0,floor-.032,lip+.018,.002);
  block(g,w*2,.005,.026,dark,0,floor-.046,lip+.012);
  block(g,2*w+.22,.15,length+.07,roof,0,ceiling+.075,center-.016,.012);
  block(g,2*w+.2,.021,.074,front,0,ceiling-.01,lip-.022,.007);
  for(const side of [-1,1]){
    block(g,.22,h+.31,length,sides,side*(w+.11),mid,center,.018);
    block(g,.011,h+.06,.032,dark,side*(w+.005),mid,lip-.002);
    block(g,.007,h+.027,.017,trim,side*(w+.003),mid,lip+.009);
    block(g,.023,h,.032,dark,side*(w-.015),mid,back+.073,.006);
    block(g,.012,.037,length-.08,dark,side*(w-.005),floor+.019,center-.038);
    block(g,.009,.007,length-.087,trim,side*(w-.009),floor+.035,center-.038);
  }
  // Window behind the equipment, with its own deep reveal, air gap,
  // bronze sash, real horizon photo and half-drawn mechanical blind.
  const x0=opening,x1=windowRight,rightWidth=x1-x0;
  const winBase=tall?.055:floor+.155,winTop=ceiling-.062;
  const mx=(x1+x0)/2,my=(winTop+winBase)/2;
  const span=winTop-winBase;
  const behind=back-.115;
  const photo=basic('#fff5df');
  plane(g,rightWidth+.06,span+.055,photo,mx,my,behind);
  studioImage(room+'.png').then(image=>{
    if(!active||!image)return;
    const tex=new T.Texture(image);tex.colorSpace=T.SRGBColorSpace;
    const f=rightWidth/span/(image.width/image.height);
    tex.repeat.set(Math.min(1,f),Math.min(1,1/f));
    tex.offset.set((1-tex.repeat.x)*.5,(1-tex.repeat.y)*.5);
    tex.anisotropy=8;tex.needsUpdate=true;photo.map=tex;photo.needsUpdate=true;wake();
  });
  block(g,2*w+.12,h+.08,.035,slot,0,mid,behind-.032);
  for(const x of [x0,x1]){
    block(g,.081,span+.082,.196,sides,x,my,back-.021,.008);
    block(g,.037,span,.058,trim,x,my,back+.088,.0025);
    block(g,.011,span,.061,dark,x+(x===x0?.046:-.046),my,back+.01);
  }
  for(const y of [winBase,winTop]){
    block(g,rightWidth+.1,.083,.18,front,mx,y,back-.014,.007);
    block(g,rightWidth+.055,.011,.051,trim,mx,y,back+.086,.003);
  }
  block(g,.026,span,.082,dark,mx+rightWidth*.116,my,back-.008,.003);
  block(g,.004,span,.056,champagne,mx+rightWidth*.116-.011,my,back+.011);
  block(g,rightWidth,.016,.046,dark,mx,winTop-span*.234,back-.067);
  if(!tall){
    block(g,.069,h,.17,sides,w-.058,mid,back-.023);
    const slatCount=Math.floor(span*.274/.055);
    repeat(g,new RoundedBoxGeometry(rightWidth-.078,.006,.078,1,.002),trim,slatCount,(part,i)=>{
      part.rotation.x=.466;part.position.set(mx,winTop-.061-i*.049,back+.138);
    });
    for(const edge of [-1,1]){
      const cx=mx+edge*rightWidth*.369;
      mark(g,new T.CylinderGeometry(.003,.003,slatCount*.053,8),dark,cx,winTop-.029-slatCount*.025,back+.186);
    }
    block(g,rightWidth+.163,.053,.295,desk,mx,winBase-.018,back+.088,.008);
  }
  // A large textile centre and individually bevelled walnut battens.
  const edge=tall?w:x0-.023;
  const field=tall?winBase-.03:ceiling;
  block(g,w+edge,field-floor,.108,fabric,(edge-w)/2,(field+floor)/2,back+.002);
  if(!tall){
    const n=Math.max(4,Math.floor(w*.253/.046));
    const wall=new RoundedBoxGeometry(.033,field-floor-.046,.067,2,.006);
    repeat(g,wall,ribs,n,(p,i)=>p.position.set(-w+.05+i*.046,mid,back+.097));
    block(g,.007,h-.064,.037,trim,-w+n*.046+.063,mid,back+.062);
    block(g,.008,h-.066,.026,trim,x0-.09,mid,back+.06);
    pendant=shade(g,-w*.759,.577,-.334,.174,'#ffe5b6');
    const brassPlate=block(g,w+x0-.063,.027,.13,dark,(x0-w)*.5,ceiling-.058,back+.176,.009);
    block(g,w+x0-.117,.009,.028,warm,brassPlate.position.x,ceiling-.073,back+.203,.003);
  }
  // Flush support under the player. Its top coincides with the housing's
  // lowest corner even when the cassette is turned over.
  const pose=playerPose(instrument,aspect);
  if(tall){
    const platform=block(g,w*2-.004,.069,-back+.127,desk,0,pose.base-.0345,(back+.127)*.5,.01);
    platform.receiveShadow=true;
    const weight=softness(g,.97);
    weight.position.set(0,pose.base+.0018,pose.depth);
    weight.scale.set(pose.width*1.48,.197,1);
    block(g,w*2-.057,.005,.023,trim,0,pose.base-.04,.119);
    block(g,w*2-.14,.005,.073,warm,0,pose.base-.073,-.849);
  }else{
    const sw=pose.width*1.12+.031,depth=instrument==='vinyl'?.439:.274;
    const body=block(g,sw,pose.base-floor-.006,depth,dark,pose.x,(pose.base+floor)/2-.002,pose.depth,.018);
    body.castShadow=true;body.receiveShadow=true;
    block(g,sw-.016,.005,depth-.006,champagne,pose.x,floor+.013,pose.depth,.002);
    block(g,sw-.03,.007,depth-.012,slot,pose.x,pose.base-.0035,pose.depth,.003);
    const s=softness(g);s.position.set(pose.x,floor+.001,pose.depth);
    s.scale.set(sw*1.65,depth*2.28,1);
  }
  const shadows=[softness(g),softness(g),softness(g),softness(g)];
  const matte=plane(g,w*2,length-.008,new T.ShadowMaterial({color:0x180903,transparent:true,opacity:.48,depthWrite:false}),0,floor+.0003,center);
  matte.rotation.x=-PI*.5;matte.receiveShadow=true;matte.renderOrder=-3;
  return {g,shadows,lamps(angle,power){
    pendant?.(angle,power);
    for(const b of boards)b.uniforms.power.value=power;
  },dispose(){active=false;g.removeFromParent();releases(g);}};
}
const centre=new T.Vector3(),span=new T.Vector3();
const turn=new T.Quaternion(),axis=new T.Euler();
function orient(part,rotation){
  turn.setFromEuler(axis.set(...rotation,'YXZ'));
  part.pose.quaternion.copy(turn).multiply(part.inverse);
}
function foot(part,rotation){
  if(part.bounds)return part.bounds;
  part.anchor.removeFromParent();part.anchor.position.set(0,0,0);part.anchor.scale.setScalar(1);
  orient(part,rotation);
  const box=new T.Box3().setFromObject(part.anchor,true);
  box.getCenter(centre);box.getSize(span);
  return part.bounds={x:centre.x,y:box.min.y,z:centre.z,w:span.x,h:span.y,d:span.z};
}
function cabinetShadow(root){
  const g=new T.Group();root.add(g);
  const shadows=Array.from({length:4},()=>softness(g));
  const catcher=(width,length,x,y,z,opacity)=>{
    const mat=new T.ShadowMaterial({color:0x210e04,transparent:true,opacity,depthWrite:false});
    const surface=plane(g,width,length,mat,x,y,z);
    surface.rotation.x=-PI*.5;surface.receiveShadow=true;surface.renderOrder=-3;
  };
  catcher(1.097,.964,0,floor+.0004,-.091,.45);
  catcher(1.141,.812,0,-.337,-.145,.42);
  catcher(.449,.362,0,-.263,-.03,.56);
  const contact=softness(g,.97);contact.position.set(0,-.261,-.03);contact.scale.set(.495,.193,1);
  return {shadows,lamps(){},dispose(){g.removeFromParent();releases(g);}};
}

export function alcove(wake){
  const root=new T.Group();root.scale.setScalar(3);
  let wall,light,last='',lit=false,previous,angle=0,dirty=true,near=0;
  const anchors=new WeakMap();
  let bulb,swing=0,speed=0,inside=false;
  return {
    frame(renderer,view,state,parts,plant){
      const {aspect,instrument,room,x,y,dt,still,moves,chosen,hover,q,models,show,time}=state;
      const tall=aspect<1;
      if(!root.parent){
        view.add(root);
        light=new T.DirectionalLight('#ffcb82',1.56);
        light.position.set(4.48,4.794,-3.167);light.target.position.set(-.65,-1.98,-1.035);
        light.castShadow=true;light.shadow.autoUpdate=false;
        Object.assign(light.shadow.camera,{left:-4.95,right:4.95,bottom:-4.25,top:4.25,near:.3,far:17});
        light.shadow.camera.updateProjectionMatrix();
        light.shadow.mapSize.set(2048,2048);light.shadow.bias=-.00019;
        light.shadow.normalBias=.004;light.shadow.radius=3;
        view.add(light,light.target);
        renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
      }
      root.visible=true;light.visible=true;
      const ledge=tall&&document.body.dataset.ledge==='yes';
      const name=[aspect,room,instrument,ledge].join('/');
      if(last!==name){
        wall?.dispose();wall=ledge?cabinetShadow(root):shell(root,aspect,room,instrument,wake);last=name;dirty=true;
      }
      const target=show&&models;
      const hot=!tall&&document.getElementById('lamp').matches(':hover,[data-hot]');
      if(hot&&!inside&&!still)speed=.53;
      inside=hot;
      const power=tall||document.body.dataset.lit!=='off'?1:0;
      if(still){swing=0;speed=0;}
      else{
        speed+=(-swing*102-speed*5.4)*dt;
        swing=T.MathUtils.clamp(swing+speed*dt,-.098,.098);
      }
      bulb=bulb==null||still?power:T.MathUtils.damp(bulb,power,11,dt);
      wall.lamps(swing,bulb);
      light.intensity=1.206+.354*bulb;
      const beat=activity(time,still||!target||document.body.dataset.idle==='off'||hover>=0||q>0);
      let moving=q>0||hover>=0||beat.some(Boolean);
      const ramp=T.MathUtils.smoothstep(q,.19,.69);
      if(!still)angle+=dt*((moves[0]+beat[0])*3.72+(chosen===0?q*5:0));
      for(let i=0;i<3;i++){
        const part=parts[i],s=wall.shadows[i];
        s.visible=false;
        if(!part)continue;
        if(!target||ramp>=1){part.anchor.visible=false;continue;}
        const rest=objectPose(i,aspect);
        const offset=i===0?1.086:0;
        const bounds=foot(part,[rest.pitch,rest.yaw+offset,rest.roll]);
        const node=part.anchor;
        node.visible=s.visible=true;
        if(node.parent!==root){root.add(node);dirty=true;}
        const lift=moves[i],fly=chosen===i?sin(PI*T.MathUtils.clamp(q/.644,0,1)):0;
        const at=objectPose(i,aspect,lift,fly);
        part.animate?.(time,Math.max(beat[i],lift));
        const side=T.MathUtils.clamp((x+1-2*at.centre)*(tall?4.2:6.7),-1,1);
        const up=T.MathUtils.clamp((y-(tall?.665:.52))*5.23,-1,1);
        const scale=at.width/bounds.w;
        orient(part,[at.pitch+lift*((i===1?.124:-.058)+up*.135)+fly*.134,offset+at.yaw+lift*side*.287,
          at.roll+lift*((i===1?-.085:.031)-side*.059)]);
        node.position.set(at.x-bounds.x*scale,at.base-bounds.y*scale,at.z-bounds.z*scale);
        node.scale.setScalar(scale);
        if(lift>.001)moving=true;
        for(const reel of part.reels)reel.rotation.x=-angle*(reel.name.endsWith('feed')?.703:1);
        s.position.set(at.x-.008,floor+.0017,at.z-.011);
        s.material.opacity=.94-.53*lift-.31*fly;
        s.scale.set(at.width*1.68,Math.min(.61,bounds.d*scale*1.68),1);
      }
      if(plant){
        const side=wall.shadows[3];
        plant.anchor.visible=side.visible=!tall&&aspect>1.32;
        if(plant.anchor.visible){
          const p=foot(plant,[0,1.44,0]);
          const scale=Math.min(.69/p.w,.739/p.h);
          if(plant.anchor.parent!==root){root.add(plant.anchor);dirty=true;}
          orient(plant,[0,1.44,0]);
          plant.anchor.scale.setScalar(scale);
          plant.anchor.position.set(-aspect*.649-p.x*scale,floor-p.y*scale,-.91-p.z*scale);
          side.position.set(-aspect*.649,floor+.0023,-.91);
          side.scale.set(.689,.693,1);
        }
      }
      const prev=near;
      const inPlayer=Math.abs(x-(tall?0:.56))<(tall?.64:.22)&&Math.abs(y+(tall?.425:.074))<(tall?.323:.576);
      near=still||ledge?0:T.MathUtils.damp(near,inPlayer&&hover<0&&q===0?1:0,10,dt);
      if(Math.abs(near-prev)>.001)moving=true;
      if(moving||lit||dirty||previous!==target)light.shadow.needsUpdate=true;
      lit=moving;dirty=false;previous=target;
      const place=(device,rotation)=>{
        const plan=ledge?dockedPose(aspect):playerPose(instrument,aspect,rotation,near);
        device.scale.setScalar(3*plan.size);device.position.set(3*plan.x,3*plan.y,3*plan.z);
        device.rotation.set(plan.rx,plan.ry,0,'YXZ');
        const shadowMode=ledge?'dock':'room';
        if(device.userData.interior!==shadowMode){
          device.userData.interior=shadowMode;
          // The docked player's shadow is baked with the desk. A shadow
          // from the same light in the lower locker crossed the shelf.
          device.traverse(o=>{if(o.isMesh&&!o.material?.transparent)o.castShadow=!ledge;});
          light.shadow.needsUpdate=true;
        }
        // Height for layout includes the plug and volume wheel. Place
        // the actual lower surface on the shelf. Yaw leaves Y invariant,
        // so one precise vertex scan per device and pitch is sufficient.
        device.updateMatrixWorld(true);
        let anchor=anchors.get(device);
        if(!anchor||anchor.pitch!==plan.rx){
          const bounds=new T.Box3().setFromObject(device,true);
          anchor={pitch:plan.rx,below:(device.position.y-bounds.min.y)/device.scale.y};
          anchors.set(device,anchor);
        }
        device.position.y=3*(plan.base+anchor.below*plan.size+near*(tall?.013:.064));
        if(Math.abs(sin(rotation))>.001)light.shadow.needsUpdate=true;
        device.updateMatrixWorld(true);
      };
      if(ledge)place.fixedCable=true;
      return place;
    },
    hide(){
      root.visible=false;dirty=true;
      if(light)light.visible=false;
    },
    dispose(){wall?.dispose();light?.shadow.dispose();}
  };
}
