// A read-only, bounded subset of Workshop's scene layout. Only numeric
// transforms, original pixels and recognized effect maps enter the renderer.
// Package entries are offsets, never destinations on disk. No source shaders,
// scripts, audio, models or plug-ins are evaluated here.
import {open,lstat,realpath,readdir,readFile} from 'node:fs/promises';
import {join,extname,isAbsolute,relative,sep,dirname,basename} from 'node:path';

const MiB=1024**2;
const reject=()=>{throw Error('Unsupported local wallpaper data');};
const trimPath=p=>typeof p==='string'&&p.length<=512&&p.replaceAll('\\','/').split('/').every(
  s=>s&&s!=='.'&&s!=='..'&&!/[\0-\x1f:?"<>|*]/.test(s)&&!/[. ]$/.test(s)
)?p.replaceAll('\\','/').toLowerCase():null;
const safe=(root,path)=>{
  const rel=relative(root,path);
  return rel!==''&&rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel);
};
const valid=async (root,path)=>{
  const s=await lstat(path);
  if(!s.isFile()||s.size<=0||!safe(root,await realpath(path)))reject();
  return s.size;
};
async function bytes(fd,at,n){
  if(!Number.isSafeInteger(at)||at<0||!Number.isSafeInteger(n)||n<=0||n>4*MiB)reject();
  const b=Buffer.allocUnsafe(n);
  let p=0;
  while(p<n){
    const r=await fd.read(b,p,n-p,at+p);
    if(!r.bytesRead)reject();
    p+=r.bytesRead;
  }
  return b;
}
const json=b=>JSON.parse(b.toString('utf8').replace(/^\ufeff/,''));
export function archiveIndex(b,total){
  if(b.length<16||b.readUInt32LE(0)!==8||!/^PKGV\d{4}$/.test(b.toString('latin1',4,12)))reject();
  const count=b.readUInt32LE(12);
  if(!count||count>12000)reject();
  let p=16;
  const entries=new Map();
  for(let i=0;i<count;i++){
    if(p+4>b.length)reject();
    const n=b.readUInt32LE(p);p+=4;
    if(n<1||n>1500||p+n+8>b.length)reject();
    const k=trimPath(b.toString('utf8',p,p+n));p+=n;
    const offset=b.readUInt32LE(p),size=b.readUInt32LE(p+4);p+=8;
    if(k&&size&&!entries.has(k)&&/\.(?:json|tex)$/.test(k))entries.set(k,{offset,size});
  }
  for(const part of entries.values()){
    part.offset+=p;
    if(part.offset+part.size>total)reject();
  }
  return entries;
}

async function collection(row,engine){
  const packed=extname(row.file).toLowerCase()==='.pkg';
  const dir=row.path;
  const size=await valid(dir,row.file);
  const fd=packed?await open(row.file,'r'):null;
  let entries;
  try{
    if(packed)entries=archiveIndex(await bytes(fd,0,Math.min(size,MiB)),size);
  }catch(e){await fd?.close();throw e;}
  const cache=new Map();
  const shared=engine&&join(engine,'assets');
  async function locate(k){
    if(entries?.has(k))return {path:row.file,...entries.get(k)};
    // Unpacked projects may use their own local materials or generic ones
    // shipped with the editor. Never chase a link to a different folder.
    for(const root of [!packed&&dir,shared]){
      if(!root)continue;
      const path=join(root,k);
      const size=await valid(root,path).catch(()=>0);
      if(size)return {path,size,offset:0};
    }
  }
  let budget=14*MiB;
  const get=async (name,header)=>{
    const k=trimPath(name);
    if(!k||!(header?k.endsWith('.tex'):k.endsWith('.json')))return;
    if(cache.has(k))return cache.get(k);
    if(cache.size>=650||budget<=0)return;
    const part=await locate(k);
    cache.set(k,null);
    if(!part)return;
    const n=header?Math.min(110,part.size):part.size;
    if(n>4*MiB||n>budget)return;
    budget-=n;
    const f=fd&&part.path===row.file?fd:await open(part.path,'r');
    try{
      const data=await bytes(f,part.offset,n);
      const v=header?await bestLevel(f,data,part):json(data);
      cache.set(k,v);return v;
    }catch{return;}
    finally{if(f!==fd)await f.close();}
  };
  return {get,entries,close:()=>fd?.close()};
}

// Pick an authored mip level when the original exceeds the display
// budget. Read only the next header, never the intermediate pixels.
async function bestLevel(fd,h,part){
  const version=Number(h.toString('ascii',53,54));
  if(![2,3,4].includes(version))reject();
  const p=59+(version-2)*4;
  const read=i=>h.readUInt32LE(i);
  const levels=Math.min(read(p),16);
  let offset=part.offset+p+4;
  const end=part.offset+part.size;
  for(let level=1;level<levels&&read(p+4)*read(p+8)>16*MiB;level++){
    const nx=offset+20+read(p+20);
    if(nx+20>end)reject();
    const r=await bytes(fd,nx,20);
    if(!r.readUInt32LE(0)||!r.readUInt32LE(4)||r.readUInt32LE(0)>read(p+4)||r.readUInt32LE(4)>read(p+8))reject();
    for(const j of [34,38])h.writeUInt32LE(Math.ceil(read(j)*.5),j);
    r.copy(h,p+4);offset=nx;
  }
  const start=offset-p-4;
  return textureHeader(h,{path:part.path,offset:start,size:end-start});
}

export function textureHeader(h,part){
  const u=i=>h.readUInt32LE(i);
  if(h.length<83||h.toString('latin1',0,18)!=='TEXV0005\0TEXI0001\0')reject();
  const version=h.toString('latin1',46,55);
  if(!/^TEXB000[234]\0$/.test(version)||!u(55))reject();
  const pixel=u(18),flags=u(22),w=u(34),height=u(38);
  const n=Number(version[7]);
  const format=n===2?-1:h.readInt32LE(59);
  if(n===4&&u(63)!==0)reject(); // video textures need a different format
  const ptr=59+(n-2)*4;
  const cols=u(ptr+4),rows=u(ptr+8),lz=u(ptr+12),raw=u(ptr+16),length=u(ptr+20);
  const codec=format===2?'jpeg':format===13?'png':format===-1?
    ({0:'rgba',4:'bc3',6:'bc2',7:'bc1',8:'rg',9:'r'})[pixel]:null;
  if((flags&32)!==0){
    if(lz||length<24||length+ptr+24>part.size||h.toString('latin1',ptr+28,ptr+32)!=='ftyp')reject();
    return {movie:true,range:{path:part.path,offset:part.offset+ptr+24,length}};
  }
  if(!codec||lz>1||w<1||height<1||!cols||!rows||Math.max(w,height,cols,rows)>8192||
    !length||length>100*MiB||ptr+24+length>part.size||cols*rows>25*MiB||
    (lz&&(!raw||raw>100*MiB))||u(ptr)>64||u(ptr)<1)reject();
  const photo=codec==='jpeg'||codec==='png';
  const expected=photo?null:codec.startsWith('bc')?Math.ceil(cols/4)*Math.ceil(rows/4)*(codec==='bc1'?8:16):
    cols*rows*({rgba:4,rg:2,r:1}[codec]);
  if(expected&&(lz?raw:length)!==expected)reject();
  return {
    range:{path:part.path,offset:part.offset+ptr+24,length},
    info:{codec,cols,rows,crop:photo?[1,1]:[Math.min(w/cols,1),Math.min(height/rows,1)],
      lz:lz?raw:0,sheet:!!(flags&4)}
  };
}

const pick=(v,settings)=>{
  if(!v||typeof v!=='object')return v;
  if(typeof v.user==='string'&&Object.hasOwn(settings,v.user))return settings[v.user];
  return v.value;
};
const limit=(n,def,min,max)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Number(n))):def;
const vec=(a,defaults,max=65536)=>{
  const v=typeof a==='string'?a.trim().split(/\s+/):[];
  return defaults.map((x,i)=>limit(v[i],x,-max,max));
};
const motion={waterwaves:'waves',waterripple:'ripples',waterflow:'flow',foliagesway:'sway',shake:'shimmer',
  godrays:'rays',pulse:'pulse',shine:'shine',clouds:'clouds',scroll:'scroll',reflection:'reflection'};
function effectInfo(fx){
  const name=String(fx?.file??'').toLowerCase().replaceAll('\\','/').split('/')[1];
  if(!Object.hasOwn(motion,name)||!Array.isArray(fx.passes))return;
  const pass=fx.passes.find(p=>Array.isArray(p?.textures)&&p.textures.some(t=>typeof t==='string'&&/mask/i.test(t)));
  const tex=pass?.textures.find(s=>typeof s==='string'&&/mask/i.test(s));
  if(!tex)return;
  const keys=Object.entries(pass.constantshadervalues??{});
  const parameter=(expr,d,min,max)=>limit(keys.find(([k,v])=>expr.test(k)&&typeof v==='number')?.[1],d,min,max);
  const speed=parameter(/speed$/i,1,-4,4);
  const strength=parameter(/(?:strength|intensity|amplitude)$/i,1,0,4);
  if(!speed||!strength)return;
  return {kind:motion[name],tex,speed:Math.sign(speed)*Math.sqrt(Math.abs(speed)),strength:Math.sqrt(strength)};
}
const weather=['rain','snow','dust','ember','ash','firefl','spark','star'];
const priority=['waves','flow','ripples','sway','rays','clouds','shine','pulse','shimmer','reflection','scroll'];

function settingsOf(manifest,preset){
  const values=Object.create(null);
  for(const obj of [manifest?.general?.properties,preset?.preset]){
    if(!obj||typeof obj!=='object')continue;
    for(const [k,v] of Object.entries(obj)){
      const q=v?.value??v;
      if(typeof q==='boolean'||typeof q==='number'||typeof q==='string'&&q.length<=128)values[k]=q;
    }
  }
  return values;
}
async function settings(row,chosen){
  const read=async path=>{
    const stat=await lstat(path);
    if(!stat.isFile()||stat.size>4*MiB)reject();
    return json(await readFile(path));
  };
  return settingsOf(await read(row.manifest),chosen===row?null:await read(chosen.manifest));
}
export async function sceneSource(chosen,engine){
  const row=chosen.base||chosen;
  const choices=await settings(row,chosen);
  const src=await collection(row,engine);
  try{
    const doc=await src.get(src.entries?'scene.json':basename(row.file));
    if(!Array.isArray(doc?.objects)||doc.objects.length>6000)reject();
    const cam=doc.general?.orthogonalprojection;
    const read=v=>pick(v,choices);
    const enabled=o=>read(o?.visible)!==false&&read(o?.visible)!==0;
    const items=doc.objects.filter(enabled);
    const layers=[],weatherCounts=new Map();
    for(const o of items){
      if(typeof o?.particle==='string'){
        const k=weather.find(s=>o.particle.toLowerCase().includes(s));
        if(k)weatherCounts.set(k,(weatherCounts.get(k)||0)+1);
      }
      if(typeof o?.image!=='string'||o.image.length>450||layers.length>=64)continue;
      const model=await src.get(o.image);
      if(!model?.material)continue;
      const material=await src.get(model.material);
      const pass=material?.passes?.[0];
      const firstMask=pass?.shader==='flowimage'&&/mask/i.test(pass.textures?.[0]);
      const key=pass?.textures?.[firstMask?1:0];
      if(typeof key!=='string'||!trimPath(key))continue;
      const tex=await src.get('materials/'+key+'.tex',true);
      if(tex?.movie)return {mode:'video',parts:[tex.range]};
      if(!tex||tex.info.sheet)continue;
      const size=vec(read(o.size),[limit(model.width,tex.info.cols,1,32768),limit(model.height,tex.info.rows,1,32768)]);
      const scale=vec(read(o.scale),[1,1],100);
      const angle=vec(read(o.angles),[0,0,0])[2];
      const alpha=limit(read(o.alpha),1,0,1);
      if(!alpha||!size[0]||!size[1]||!scale[0]||!scale[1])continue;
      const effects=(Array.isArray(o.effects)?o.effects:[]).filter(enabled).map(effectInfo).filter(Boolean)
        .sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind));
      if(['flowimage','swayimage'].includes(pass.shader)&&pass.textures?.[1]){
        effects.unshift({kind:pass.shader==='flowimage'?'flow':'sway',tex:pass.textures[firstMask?0:1],speed:1,strength:1});
      }
      const layer={tex,size,scale,angle,alpha,origin:read(o.origin),align:read(o.alignment),
        additive:pass.blending==='additive',tint:vec(read(o.color),[1,1,1],4),effects};
      layers.push(layer);
      if(firstMask){
        for(const name of pass.textures.slice(2,4)){
          if(!trimPath(name))continue;
          const extra=await src.get('materials/'+name+'.tex',true);
          if(extra?.info)layers.push({...layer,tex:extra,alpha:alpha*.65,additive:true});
        }
      }
    }
    if(!layers.length)reject();
    const area=l=>Math.abs(l.size[0]*l.scale[0]*l.size[1]*l.scale[1]);
    const main=layers.reduce((a,b)=>area(a)>=area(b)?a:b);
    const width=limit(cam?.width,main.size[0],1,16384);
    const height=limit(cam?.height,main.size[1],1,16384);
    const parts=[],images=[],keys=new Map(),render=[];
    let pixels=0,streams=0;
    function push(tex){
      if(!tex?.info||tex.info.sheet)return -1;
      if(keys.has(tex))return keys.get(tex);
      const p=tex.info.cols*tex.info.rows;
      if(pixels+p>42*MiB||parts.length>=28||streams+tex.range.length>128*MiB)return -1;
      const idx=parts.length;keys.set(tex,idx);
      parts.push(tex.range);images.push(tex.info);
      pixels+=p;streams+=tex.range.length;return idx;
    }
    // Reserve space for the main artwork before allocating translucent
    // overlays. Paint in the project's order, independent of file size.
    push(main.tex);
    const chosenLayers=layers.slice().sort((a,b)=>area(b)-area(a)).slice(0,14);
    for(const layer of chosenLayers)push(layer.tex);
    for(const l of layers){
      if(!chosenLayers.includes(l)||!keys.has(l.tex))continue;
      const image=keys.get(l.tex);
      const [x,y]=vec(l.origin,[width/2,height/2]);
      const sx=l.size[0]*l.scale[0],sy=l.size[1]*l.scale[1];
      const cx=x+(/left/.test(l.align)?sx/2:/right/.test(l.align)?-sx/2:0);
      const cy=y+(/bottom/.test(l.align)?sy/2:/top/.test(l.align)?-sy/2:0);
      const effects=[];
      for(const {kind,tex,speed,strength} of l.effects.slice(0,7)){
        if(!trimPath(tex))continue;
        const mask=push(await src.get('materials/'+tex+'.tex',true));
        if(mask<0)continue;
        effects.push({kind,speed,strength,mask});
        if(effects.length>=2)break;
      }
      render.push({image,x:cx,y:cy,w:sx,h:sy,angle:l.angle,alpha:l.alpha,tint:l.tint,additive:l.additive,effects});
    }
    if(!parts.length||!render.length)reject();
    const particles=[...weatherCounts.keys()].slice(0,2);
    return {mode:'scene',parts,plan:{width,height,images,layers:render,particles}};
  }finally{await src.close();}
}

// Web projects run only in an opaque-origin frame. The file list below is
// specific to this selection. The host cannot be asked for arbitrary paths.
const webTypes=new Set(['.html','.htm','.css','.js','.mjs','.json','.jpg','.jpeg','.webp','.png','.gif','.svg',
  '.woff','.woff2','.ttf','.webm','.mp4','.ico']);
export async function webSource(chosen){
  const row=chosen.base||chosen;
  const options=await settings(row,chosen);
  const parts=[];
  let count=0;
  async function visit(dir,depth){
    if(depth>6)return;
    for(const f of await readdir(dir,{withFileTypes:true})){
      if(++count>1400)reject();
      if(!trimPath(f.name)||f.name.startsWith('.'))continue;
      const path=join(dir,f.name);
      if(f.isDirectory())await visit(path,depth+1);
      if(!f.isFile()||!webTypes.has(extname(f.name).toLowerCase())||f.name.toLowerCase()==='project.json')continue;
      const length=await valid(row.path,path).catch(()=>0);
      if(!length||length>2**31-1)continue;
      const key=relative(row.path,path).split(sep).map(encodeURIComponent).join('/');
      parts.push({key,path,length,offset:0});
    }
  }
  await visit(row.path,0);
  const page=parts.find(p=>p.path===row.file)?.key;
  if(!page)reject();
  const properties={};
  for(const [k,value] of Object.entries(options)){
    if(!/^[A-Za-z][a-zA-Z0-9_]{0,50}$/.test(k)||['constructor','prototype'].includes(k))continue;
    if(typeof value==='string'&&(/[\/\\:\n\r]/.test(value)||value.length>74))continue;
    if(Object.keys(properties).length>=128)break;
    properties[k]={value};
  }
  // Keep a local still behind the opaque guest for pause or resume.
  const preview=parts.find(p=>p.path===row.preview&&p.length<=1600000);
  return {mode:'web',parts,plan:{page,properties,...(preview&&{preview:preview.key})}};
}
