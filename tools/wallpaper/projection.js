// Retain the artwork, compose the authored layers, and move only the
// effect regions the creator painted. One WebGL context per display.
import * as T from 'three';

const failed=()=>{throw Error('Bad image data');};
// Texture blocks use raw LZ4, without a file frame. Both input and output
// have already been bounded by the native reader. Never grow the buffer.
export function decodeBlock(src,size){
  if(!Number.isSafeInteger(size)||size<1||size>100*1024**2)failed();
  const dst=new Uint8Array(size);
  let i=0,o=0;
  function len(n){
    if(n!==15)return n;
    for(;;){
      if(i>=src.length)failed();
      const d=src[i++];n+=d;
      if(d!==255)return n;
    }
  }
  while(i<src.length){
    const tag=src[i++],literals=len(tag>>4);
    if(i+literals>src.length||o+literals>size)failed();
    dst.set(src.subarray(i,i+literals),o);i+=literals;o+=literals;
    if(i===src.length)break;
    if(i+2>src.length)failed();
    const back=src[i]|(src[i+1]<<8);i+=2;
    if(!back||back>o)failed();
    const n=len(tag&15)+4;
    if(o+n>size)failed();
    if(back===1)dst.fill(dst[o-1],o,o+n);
    else if(n<=back)dst.copyWithin(o,o-back,o-back+n);
    else for(let j=0;j<n;j++)dst[o+j]=dst[o+j-back];
    o+=n;
  }
  if(o!==size)failed();
  return dst;
}
async function readTexture(ref,source,signal,renderer){
  const r=await fetch(source,{cache:'no-store',credentials:'omit',redirect:'error',signal});
  if(!r.ok)failed();
  const {cols,rows,codec,lz}=ref;
  let raw=new Uint8Array(await r.arrayBuffer());
  if(lz)raw=decodeBlock(raw,lz);
  let t;
  if(codec==='jpeg'||codec==='png'){
    const im=await createImageBitmap(new Blob([raw],{type:'image/'+codec}),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
    if(im.width*im.height>25*1024**2||!im.width||!im.height){im.close();failed();}
    t=new T.Texture(im);
  }else if(codec==='bc1'||codec==='bc2'||codec==='bc3'){
    if(!renderer.extensions.has('WEBGL_compressed_texture_s3tc'))failed();
    const format={bc1:T.RGB_S3TC_DXT1_Format,bc2:T.RGBA_S3TC_DXT3_Format,bc3:T.RGBA_S3TC_DXT5_Format}[codec];
    t=new T.CompressedTexture([{data:raw,width:cols,height:rows}],cols,rows,format);
  }else{
    t=new T.DataTexture(raw,cols,rows,{rgba:T.RGBAFormat,r:T.RedFormat,rg:T.RGFormat}[codec]);
  }
  t.flipY=false;
  t.magFilter=T.LinearFilter;
  t.generateMipmaps=!t.isCompressedTexture;
  t.minFilter=t.generateMipmaps?T.LinearMipmapLinearFilter:T.LinearFilter;
  t.needsUpdate=true;
  try{
    signal.throwIfAborted();
    renderer.initTexture(t);
    return t;
  }catch(e){t.dispose();t.image?.close?.();throw e;}
}
const vertex=`
  varying vec2 tex;
  void main(){
    tex=vec2(uv.x,1.-uv.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const styles=['waves','ripples','flow','sway','shimmer','rays','pulse','shine','clouds','scroll','reflection'];
const fragment=`
  varying vec2 tex;
  uniform sampler2D original,mask1,mask2;
  uniform vec3 effect1,effect2;
  uniform vec2 crop,m1,m2;
  uniform vec3 tint;
  uniform float alpha,clock;
  void applyMap(vec3 fx,vec3 mask,inout vec2 pos,inout vec3 light){
    if(fx.x==0.)return;
    float t=clock*fx.y;
    float value=clamp(mask.r*fx.z,0.,1.);
    float v=tex.y*86.+tex.x*2.;
    if(fx.x<=3.){
      float wave=sin(v*1.7+sin(tex.x*13.+t)*2.+t*1.4);
      float crest=sin(tex.x*24.+v*3.2-t*1.81);
      vec2 displacement=vec2(.0007*crest,.0022*wave+.001*crest);
      if(fx.x==2.)displacement*=.6;
      else if(fx.x==3.)displacement+=.0021*sin(tex*19.+vec2(-1.7,1.25)*t);
      pos+=value*displacement;
      light+=vec3(1.,.935,.853)*value*.084*max(0.,wave+crest-1.1);
    }else if(fx.x==4.||fx.x==5.){
      float a=sin(tex.x*12.+tex.y*2.8-t*1.3)+.3*sin(tex.x*6.-2.4*t);
      pos+=value*vec2(.0031*a,.0009*sin(2.*t+tex.y*14.))*(fx.x==5.?.56:1.);
    }else if(fx.x==6.||fx.x==7.||fx.x==8.){
      float k=fx.x==8.?pow(max(0.,cos(t*1.15-tex.x*6.+tex.y*3.)),8.):sin(t*1.73+tex.x*.41);
      light+=vec3(1.,.924,.83)*value*.154*k;
    }else{
      pos+=value*vec2(.004*sin(t*.32+tex.y*7.),.001*sin(t*.72+tex.x*8.));
    }
  }
  void main(){
    vec2 uv=tex;
    vec3 light=vec3(0.);
    if(effect1.x>0.)applyMap(effect1,texture2D(mask1,tex*m1).rgb,uv,light);
    if(effect2.x>0.)applyMap(effect2,texture2D(mask2,tex*m2).rgb,uv,light);
    vec4 c=texture2D(original,clamp(uv,.00003,.99997)*crop);
    gl_FragColor=vec4(c.rgb*tint+light,c.a*alpha);
  }
`;
function atmosphere(kind,clock){
  const drops=kind==='rain',slow=kind==='dust'||kind==='snow'||kind==='star';
  const hot=kind==='ember'||kind==='spark';
  const n=drops?870:slow?164:92;
  const geometry=new T.BufferGeometry(),coords=new Float32Array(n*3);
  let seed=31879;
  for(let i=0;i<coords.length;i++){seed=Math.imul(seed,1664525)+1013904223>>>0;coords[i]=seed/4294967296;}
  geometry.setAttribute('position',new T.BufferAttribute(coords,3));
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,
    uniforms:{clock,wind:{value:kind==='star'?0:drops?-.19:.016},fall:{value:kind==='star'?0:drops?-.825:kind==='snow'?-.074:hot?.083:.021},
      rain:{value:drops?1:0},tint:{value:new T.Vector3(1,hot?.62:.947,hot?.28:.892)}},
    vertexShader:`
      uniform float clock,wind,fall,rain;
      varying float a;
      void main(){
        float s=position.z;
        float d=clock*(.47+s);
        vec2 p=fract(position.xy+vec2(wind,fall)*d+vec2(wind*.21*sin(d*.73),0.));
        a=(.23+.16*sin(s*68.+d*1.54))*smoothstep(0.,.12,min(p.y,1.-p.y));
        gl_Position=vec4(p*2.-1.,0.,1.);
        gl_PointSize=(1.7+s*s*4.)*(1.+rain*2.62);
      }`,
    fragmentShader:`
      varying float a;
      uniform vec3 tint;
      uniform float rain;
      void main(){
        vec2 p=gl_PointCoord-.5;
        p.x+=rain*p.y*.42;
        p.x*=1.+rain*11.;
        gl_FragColor=vec4(tint,a*(1.-smoothstep(.02,.5,length(p))));
      }`
  });
  const points=new T.Points(geometry,mat);points.frustumCulled=false;points.renderOrder=90;
  return points;
}
export async function projectLayers(renderer,url,plan,signal){
  const {width,height,images,layers,particles}=plan;
  const stage=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,10),clock={value:0};
  const maps=[],quad=new T.PlaneGeometry();
  const dispose=()=>{
    for(const map of maps){map?.dispose();map?.image?.close?.();}
    for(const n of stage.children){
      if(n.geometry!==quad)n.geometry.dispose();
      n.material.dispose();
    }
    quad.dispose();
  };
  try{
    // Upload one image at a time. This bounds temporary memory even when
    // a scene contains several full resolution photographs.
    for(const [i,ref] of images.entries()){
      signal.throwIfAborted();
      const t=await readTexture(ref,url+i,signal,renderer);
      maps.push(t);
    }
    signal.throwIfAborted();
    const vec=v=>new T.Vector2(...v);
    const effect=e=>!e?new T.Vector3():new T.Vector3(styles.indexOf(e.kind)+1,e.speed,e.strength);
    for(const [i,l] of layers.entries()){
      const [one,two]=l.effects;
      const a=one?.mask??l.image,b=two?.mask??l.image;
      const material=new T.ShaderMaterial({
        vertexShader:vertex,fragmentShader:fragment,transparent:true,
        depthTest:false,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
        blending:l.additive?T.AdditiveBlending:T.NormalBlending,
        uniforms:{clock,original:{value:maps[l.image]},mask1:{value:maps[a]},mask2:{value:maps[b]},
          crop:{value:vec(images[l.image].crop)},m1:{value:vec(images[a].crop)},m2:{value:vec(images[b].crop)},
          effect1:{value:effect(one)},effect2:{value:effect(two)},alpha:{value:l.alpha},tint:{value:new T.Vector3(...l.tint)}}
      });
      const plane=new T.Mesh(quad,material);
      plane.position.set(l.x-width/2,l.y-height/2,-1);
      plane.scale.set(l.w,l.h,1);
      plane.rotation.z=l.angle;
      plane.renderOrder=i;
      stage.add(plane);
    }
    for(const weather of particles)stage.add(atmosphere(weather,clock));
    if(signal.aborted)failed();
    return {dispose,animated:particles.length>0||layers.some(l=>l.effects.length),
      draw(renderer,{time,aspect}){
        const x=Math.min(width,height*aspect)/2,y=x/aspect;
        camera.left=-x;camera.right=x;camera.top=y;camera.bottom=-y;camera.updateProjectionMatrix();
        clock.value=time;
        renderer.render(stage,camera);
      }};
  }catch(e){dispose();throw e;}
}
