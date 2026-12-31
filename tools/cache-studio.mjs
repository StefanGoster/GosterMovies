// Compile a small, private, optional material pack from fixed public CC0
// assets. These are environment probes, not user photos. No titles, paths
// or device data are sent. A clean install also works without the pack.
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {FloatType} from 'three';
import {crc32,deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {lstat,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const dest=fileURLToPath(new URL('../.runtime/HomeMaterials/',import.meta.url));
const local=process.argv[2]==='--from'?process.argv[3]:null;
const expected={
  'black_walnut_veneer_02_Diffuse.jpg':'fb123dbccd477791ff911511f1483d0fa87b424f05da852d4c75b3dc19c92b45',
  'black_walnut_veneer_02_nor_gl.jpg':'34c8eb00bfbe8fcac0535f20c0150165be0212bb08715e9f556aec9f34795e1e',
  'black_walnut_veneer_02_Rough.jpg':'ca3ee4961085c842250600b1a13978f2537d3410f00f1ff44e8523c419422fb6',
  'coastal_dusk_aerial.hdr':'292fc60e216d6064ee060c698c7581e206f75d30656de9cbdabfff392d4e35ca',
  'forest_slope.hdr':'112c4035c56e7699637ec798800edaade535cba6f3bfb8b0a602172c4ec30e52',
  'plaster_grey_04_Diffuse.jpg':'e78df7d6e762fe767634278e14316564e0d4510031986239458994ec9fc5410d',
  'plaster_grey_04_nor_gl.jpg':'9d0eb5299f797c07eb841737eb7164755a2c8a2363540e175a76188a2aa5a2dc',
  'plaster_grey_04_Rough.jpg':'0d8cc6216ac3dc9dc4339cb17a08d249f7341961f432ae1451c35cdff222869b',
  'shanghai_bund.hdr':'2e72825fd2502ae649f59035ecc9887c7d217dfe1a32e7915146d587fa2816e3',
  'snowy_forest.hdr':'669ea5585ae4cc9af86986848376b5650dfe8da04f5d54547d256d393d91cf59',
  'sunset_jhbcentral.hdr':'eb388d9816eaf79db2f3e8bd391117ae24f10437ea9e00d1a9a24e083150cf97',
  'the_sky_is_on_fire.hdr':'b2f8feb373c894ff8f3c40a0edbf0356ef63bea9ee35d68a7684e34a6960f990',
};
const root='https://dl.polyhaven.org/file/ph-assets/';
async function source(key,suffix){
  const bytes=local?await readFile(join(local,key)):await (async()=>{
    const result=await fetch(root+suffix,{signal:AbortSignal.timeout(90000),redirect:'error',
      headers:{'User-Agent':'GosterHome/1.0 (local material compiler)'}});
    if(!result.ok||Number(result.headers.get('content-length'))>40*1024**2)throw Error('Unavailable material '+key);
    return Buffer.from(await result.arrayBuffer());
  })();
  if(createHash('sha256').update(bytes).digest('hex')!==expected[key])throw Error('Unexpected material '+key);
  return bytes;
}
async function save(key,buffer){
  try{await writeFile(join(dest,key),buffer,{flag:'wx'});}
  catch(err){
    if(err.code!=='EEXIST'||!(await lstat(join(dest,key))).isFile()||!(await readFile(join(dest,key))).equals(buffer))
      throw Error('An existing material was preserved. Check '+key);
  }
}
function png(w,h,bytes){
  const word=v=>{const b=Buffer.alloc(4);b.writeUInt32BE(v);return b;};
  const chunk=(k,data)=>{const d=Buffer.concat([Buffer.from(k),data]);return Buffer.concat([word(data.length),d,word(crc32(d))]);};
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(bytes)),chunk('IEND',Buffer.alloc(0))]);
}

// Rectilinear window from an equirectangular radiance map. Keep a wider
// angle than the glazing for head travel. The cabinet casts its own light.
function windowView(probe,center,elevation,angle,ev,tint){
  const {data,width,height}=probe,w=1120,h=940,step=3*w+1,out=Buffer.alloc(h*step);
  const f=Math.tan(angle*Math.PI/360)*2/w;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const dx=(x-w*.5)*f,dy=(y-h*.5)*f;
    const u=(center+Math.atan(dx)/(2*Math.PI)+1)%1;
    const v=.5+(Math.atan(dy/Math.hypot(1,dx))-elevation)/Math.PI;
    const p=4*(Math.floor(v*height)*width+Math.floor(u*width));
    for(let j=0;j<3;j++){
      const l=Math.max(0,data[p+j]*ev*tint[j]);
      out[y*step+1+x*3+j]=Math.round(255*(l/(1+l))**.46);
    }
  }
  return png(w,h,out);
}
await mkdir(dest,{recursive:true});
if(!(await lstat(dest)).isDirectory())throw Error('Invalid materials directory.');
for(const [name,id] of [['walnut','black_walnut_veneer_02'],['wall','plaster_grey_04']]){
  for(const [suffix,part,file] of [['','Diffuse','diff'],['-grain','nor_gl','nor_gl'],['-finish','Rough','rough']]){
    const data=await source(id+'_'+part+'.jpg','Textures/jpg/1k/'+id+'/'+id+'_'+file+'_1k.jpg');
    await save(name+suffix+'.jpg',data);
  }
}
for(const [name,id,...camera] of [
  ['reading','the_sky_is_on_fire',.672,.062,66,.519,[1.55,.914,.491]],
  ['kowloon','shanghai_bund',.588,.116,66,.616,[1.417,.811,.408]],
  ['north','snowy_forest',.176,-.013,79,.865,[1.18,1.088,.903]],
  ['punchline','sunset_jhbcentral',.598,.083,66,.529,[1.573,.814,.56]],
  ['dossier','forest_slope',.871,.072,74,1.04,[1.371,1.166,.722]],
  ['cirrus','coastal_dusk_aerial',.655,.084,72,.548,[1.42,.941,.675]],
]){
  const bytes=await source(id+'.hdr','HDRIs/hdr/4k/'+id+'_4k.hdr');
  const probe=new HDRLoader().setDataType(FloatType).parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  await save(name+'.png',windowView(probe,...camera));
  console.log('Compiled '+name);
}
console.log('Material pack verified.');
