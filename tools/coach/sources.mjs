// Fixed public art inputs. No Steam files or paths from a personal library.
import {mkdir,readFile,writeFile,lstat} from 'node:fs/promises';
import {join,resolve,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const origin='https://dl.polyhaven.org/file/ph-assets/';
const catalog=JSON.parse(await readFile(new URL('sources.json',import.meta.url)));
const check=async path=>{
  await mkdir(path,{recursive:true});
  if(!(await lstat(path)).isDirectory())throw Error('Unexpected art directory');
};
async function download(source,size){
  const response=await fetch(origin+source,{headers:{'User-Agent':'GosterHome/1.0 (offline art build)'},
    redirect:'error',signal:AbortSignal.timeout(180000)});
  if(!response.ok||Number(response.headers.get('content-length'))>size)throw Error('Unable to fetch '+source);
  const bytes=Buffer.allocUnsafe(size);
  let p=0;
  for await(const part of response.body){
    if(p+part.length>size)throw Error('Extended file '+source);
    bytes.set(part,p);p+=part.length;
  }
  return bytes.subarray(0,p);
}
export async function sources(dest,get=download){
  await check(dest);
  for(const [name,{source,size,sha256}] of Object.entries(catalog)){
    if(!/^(?:[\w-]+\/1k\/(?:textures\/)?[\w-]+\.(?:gltf|bin|jpg|png)|black_walnut_veneer_02\/4k\/textures\/black_walnut_veneer_02_(?:diff|rough|nor_gl)_4k\.jpg|[\w-]+_puresky_4k\.hdr|the_sky_is_on_fire_8k\.hdr)$/.test(name)||
      !/^(?:Models|Textures|HDRIs)\/(?:jpg|png|gltf|hdr)\/[148]k\/(?:[\w-]+\/)*[\w-]+\.(?:jpg|png|bin|hdr|gltf)$/.test(source)||
      basename(name)!==basename(source)||!Number.isSafeInteger(size)||size<1||size>128*1024**2)
      throw Error('Unrecognized art input');
    let dir=dest;
    const keys=name.split('/');
    for(const part of keys.slice(0,-1)){dir=join(dir,part);await check(dir);}
    const file=join(dest,name);
    const exists=await lstat(file).catch(e=>{if(e.code!=='ENOENT')throw e;});
    if(exists&&(!exists.isFile()||exists.size!==size))throw Error('Preserved different file '+name);
    const bytes=exists?await readFile(file):await get(source,size,name);
    if(bytes.length!==size||createHash('sha256').update(bytes).digest('hex')!==sha256)
      throw Error('Unexpected source for '+name);
    if(name.endsWith('.gltf')){
      const model=JSON.parse(bytes);
      for(const {uri} of [...model.buffers,...model.images]){
        if(!Object.hasOwn(catalog,keys[0]+'/1k/'+uri))throw Error('Unexpected model reference');
      }
    }
    if(!exists)await writeFile(file,bytes,{flag:'wx'});
  }
  return Object.keys(catalog).length;
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  const count=await sources(resolve(process.argv[2]||'scratch/coach-assets'));
  console.log(count,'verified art files');
}
