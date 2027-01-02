// Owner-supplied 8-inch deck, two trucks and four independently rolling
// wheels. No replacement geometry or remote textures on a failed load.
import * as T from './vendor/three.module.js';
const check=v=>{if(!v)throw Error('Invalid board pack');};
function bytes(s,Type=Uint8Array){
  check(typeof s==='string'&&s.length>0&&s.length<1200000);
  if(Uint8Array.fromBase64)return new Type(Uint8Array.fromBase64(s).buffer);
  const b=atob(s),a=new Uint8Array(b.length);
  for(let j=0;j<b.length;j++)a[j]=b.charCodeAt(j);
  return new Type(a.buffer);
}
function geometry(part){
  const m=bytes(part.m),n=bytes(part.n,Int8Array),p=bytes(part.p,Int16Array),idx=bytes(part.i,Uint16Array);
  check(m.length<65536&&p.length===m.length*3&&n.length===p.length&&m.every(k=>k<=25));
  check(idx.length%3===0&&idx.every(k=>k<m.length));
  check(part.origin?.length===3&&part.origin.every(k=>Number.isFinite(k)&&Math.abs(k)<.46));
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(Float32Array.from(p,k=>k/72000),3));
  g.setAttribute('normal',new T.BufferAttribute(n,3,true));
  g.setAttribute('finish',new T.BufferAttribute(m,1));
  g.setIndex(new T.BufferAttribute(idx,1));
  return g;
}
async function map(s){
  const b=bytes(s);
  check(b.length<480000&&b[0]===82&&b[8]===87);
  const bitmap=await createImageBitmap(new Blob([b],{type:'image/webp'}),{imageOrientation:'flipY'});
  if(bitmap.width!==384||bitmap.height!==1536){bitmap.close();throw Error('Unexpected film texture');}
  const tex=new T.Texture(bitmap);
  tex.anisotropy=4;tex.needsUpdate=true;
  tex.addEventListener('dispose',()=>bitmap.close());
  return tex;
}
const palette=[0x965628,0x1d1515,0xdca573,0x915325,0xb82e20,0x422816,0x221f20,0,
  0xafaca6,0xc4c1bc,0x282422,0x888579,0xcf5222,0x191919,0x9b9896,0x332e29,
  0xead9bc,0xc2ac8d,0xc9b594,0x615748,0x988d7b,0x6c6b63,0x29252a,0x171516,0xcc3221,0xf5e3ca];
function material(illumination,room,grip,ink){
  return new T.ShaderMaterial({uniforms:{illumination,room,grip:{value:grip},ink:{value:ink},
    palette:{value:palette.map(c=>new T.Color(c))}},
    vertexShader:`
      attribute float finish;
      uniform vec3 palette[26];
      varying vec3 n,albedo;
      varying vec2 st;
      varying vec4 clip;
      varying float part;
      void main(){
        part=finish;albedo=palette[int(finish+.5)];
        n=normalize(normalMatrix*normal);
        st=vec2(.5+position.x/.218,.5-position.z/.872);
        clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=clip;
      }`,
    fragmentShader:`
      uniform sampler2D illumination,grip,ink;
      uniform vec4 room;
      varying vec3 n,albedo;
      varying vec2 st;
      varying vec4 clip;
      varying float part;
      void main(){
        vec3 k=normalize(n);
        vec3 env=texture2D(illumination,clip.xy/clip.w*.5+.5).rgb;
        float metal=(part>7.5&&part<11.6||abs(part-14.)<.5||abs(part-20.5)<.8)?1.:0.;
        float graphic=abs(part-1.)<.5?1.:0.;
        vec3 paint=albedo;
        if(graphic>.5)paint=pow(texture2D(ink,st).rgb,vec3(2.2));
        if(abs(part-6.)<.5)paint=pow(texture2D(grip,st).rgb,vec3(2.2));
        float key=max(dot(k,normalize(vec3(-.38,.81,.49))),.0);
        float high=max(dot(k,normalize(vec3(-.34,.61,.79))),.0);
        vec3 light=vec3(.41,.349,.306)+vec3(.95,.84,.761)*key*(.62+.73*room.x*env.r);
        vec3 col=paint*light;
        vec3 r=reflect(vec3(0,0,-1),k);
        float edge=pow(clamp(1.-k.z,0.,1.),3.);
        float spec=(.037+.041*graphic)*pow(high,24.)+edge*(.023+.039*graphic);
        col+=metal*(vec3(.68,.54,.34)*pow(max(0.,1.-abs(r.y-.35)),11.)+pow(high,38.));
        col+=vec3(1.,.86,.71)*(spec+.04*env.b);
        gl_FragColor=vec4(pow(max(vec3(0.),col*(.65+.35*room.x)),vec3(.4545)),1.);
      }`});
}
export async function loadBoard(data,light,room){
  if(!data)return;
  const board=new T.Group(),shapes=[];
  let grip,ink,paint;
  function dispose(){
    board.removeFromParent();board.clear();
    for(const g of shapes)g.dispose();
    paint?.dispose();grip?.dispose();ink?.dispose();
  }
  try{
    check(data.version===1&&Array.isArray(data.parts)&&data.parts.length===5);
    for(const part of data.parts)shapes.push(geometry(part));
    grip=await map(data.grip);ink=await map(data.lacquer);
    paint=material(light,room,grip,ink);
    board.name='Aperture';board.clips=data.clips;
    for(const [i,g] of shapes.entries()){
      const mesh=new T.Mesh(g,paint);
      mesh.position.fromArray(data.parts[i].origin);board.add(mesh);
    }
    const wheels=board.children.slice(1);
    board.roll=distance=>{for(const wheel of wheels)wheel.rotation.x=distance/.0265;};
    board.dispose=dispose;
    return board;
  }catch{dispose();}
}
