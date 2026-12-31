// Linear-light reflection cards for plated brass, glass and moulded plastic.
// The areas are larger than our small visible bulbs. Varying roughness
// reveals either individual panes or a very soft wrap of window light.
import * as T from './vendor/three.module.js';
import {tones} from './set-art.js';

export function studioLight(scene,room){
  const width=512,height=256,data=new Uint16Array(width*height*4);
  const left=new T.Color(['reading','dossier'].includes(room)?'#ffe9c7':tones[room][2]);
  const right=new T.Color(tones[room][3]);
  const light=new T.Color();
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=x/width,v=y/height,f=4*(x+y*width);
    light.setRGB(.034,.034,.043).multiplyScalar(.63+v);
    function rect(a,b,w,h,power,color){
      if(Math.abs(u-a)<w*.5&&Math.abs(v-b)<h*.5){light.r+=color.r*power;light.g+=color.g*power;light.b+=color.b*power;}
    }
    // Tall, divided window on the left. Two fluorescent strips overhead and
    // a wide soft box reflected on the opposite shoulder of each case.
    if(Math.abs(v-.532)>.006){
      rect(.616,.55,.047,.319,2.84,left);
      rect(.671,.55,.045,.319,4.62,left);
      rect(.726,.55,.046,.319,2.26,left);
    }
    rect(.831,.655,.105,.022,7.18,right);
    rect(.813,.824,.39,.019,5.56,right);
    rect(.023,.58,.043,.288,2.42,right);
    rect(.233,.47,.29,.145,.56,right);
    rect(.421,.49,.034,.332,1.28,left);
    rect(.72,.401,.339,.006,1.8,right);
    for(let i=0;i<4;i++)data[f+i]=T.DataUtils.toHalfFloat(i===3?1:[light.r,light.g,light.b][i]);
  }
  const map=new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType);
  map.mapping=T.EquirectangularReflectionMapping;map.needsUpdate=true;
  scene.environment=map;scene.environmentIntensity=.45;
  return ()=>{scene.environment=null;map.dispose();};
}

// Desktop and wallpaper have separate whitelists. Missing maps are harmless.
// Keep images shared but GPU surfaces owned by their single scene.
const images=new Map(),loaded=new Map();
export function studioImage(name){
  const offline=!!window.gosterMaterials||location.protocol==='file:';
  if(offline&&!window.gosterMaterials?.[name])return Promise.resolve(null);
  if(images.has(name))return images.get(name);
  const img=new Image();img.decoding='async';
  img.src=offline?window.gosterMaterials[name]:'./studio/'+name;
  const task=img.decode().then(()=>{
    let source=img;
    if(offline&&img.naturalWidth>0&&img.naturalHeight>0){
      // WebView may discard a dormant image's decoded pixels while the
      // other display is active. Retain one ready-to-upload canvas per
      // material in use, with normal top-left orientation for the player.
      const surface=document.createElement('canvas');
      surface.width=img.naturalWidth;surface.height=img.naturalHeight;
      const ctx=surface.getContext('2d');
      if(ctx){ctx.drawImage(img,0,0);source=surface;}
    }
    loaded.set(name,source);return source;
  }).catch(()=>{images.delete(name);return null;});
  images.set(name,task);
  return task;
}

export const resident=name=>loaded.get(name);
export function roomImages(room){
  if(!Object.hasOwn(tones,room))return;
  const keys=['walnut','wall'].flatMap(name=>['','-grain','-finish'].map(end=>name+end+'.jpg'));
  return Promise.all([...keys,room+'.png'].map(studioImage));
}

export function surfaces(room,wood,wall,view,refresh){
  let active=true;
  const load=async(material,name)=>{
    const [color,bump,finish]=await Promise.all(['','-grain','-finish'].map(end=>studioImage(name+end+'.jpg')));
    if(!color||!active)return;
    const restore=material.map;
    for(const [key,data] of [['map',color],['normalMap',bump],['roughnessMap',finish]]){
      if(!data)continue;
      const map=new T.Texture(data);
      if(key==='map')map.colorSpace=T.SRGBColorSpace;
      map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;map.needsUpdate=true;
      material[key]=map;
    }
    material.normalScale.setScalar(name==='wall'?.65:.54);
    material.needsUpdate=true;restore?.dispose();refresh();
  };
  const viewMap=studioImage(room+'.png').then(image=>{
    if(!image||!active)return;
    view.material.map.dispose();view.material.map.image=image;view.material.map.needsUpdate=true;
    view.material.color.set(room==='reading'?'#ffedd0':'#fff9ed');
    refresh();
  });
  return {ready:Promise.all([load(wood,'walnut'),load(wall,'wall'),viewMap]),dispose(){active=false;}};
}

// A rectangular cut of continuous veneer. Use object length in scene units.
// Standard box UVs would squeeze exactly the same square onto every trim.
export function mill(mesh,offset){
  const {position,normal,uv}=mesh.geometry.attributes;
  for(let i=0;i<position.count;i++){
    const major=Math.abs(normal.getX(i))>.5?position.getZ(i):position.getX(i);
    const minor=Math.abs(normal.getY(i))>.5?position.getZ(i):position.getY(i);
    uv.setXY(i,major*.107+offset,minor*.147+offset*1.723);
  }
  return mesh;
}
