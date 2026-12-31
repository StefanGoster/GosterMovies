// Public Poly Haven models only. No user artwork, programs or media.
// https://polyhaven.com/license — CC0. The project works without this pack.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const catalog=JSON.parse(await readFile(new URL('home-objects.json',import.meta.url),'utf8'));
const cache=fileURLToPath(new URL('../.runtime/HomeObjects',import.meta.url));
const slash='https://dl.polyhaven.org/file/ph-assets/Models/';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function put(filename,bytes){
  await mkdir(dirname(filename),{recursive:true});
  try{await writeFile(filename,bytes,{flag:'wx'});}
  catch(e){
    if(e.code!=='EEXIST'||!(await lstat(filename)).isFile()||!(await readFile(filename)).equals(bytes))throw Error('Unexpected existing model data. Preserved.');
  }
}
export async function homeModels({source,download=false,folder}={}){
  const found=[];
  for(const [name,files] of Object.entries(catalog)){
    const group=[];
    for(const [part,{source:path,sha256}] of Object.entries(files)){
      if(!/^(?:textures\/)?[\w-]+\.(?:bin|gltf|png|jpg)$/.test(part)||!/^[\w/-]+\.(?:bin|gltf|png|jpg)$/.test(path))throw Error('Invalid model part');
      const key=join(cache,name,part);
      let bytes=await readFile(key).catch(()=>null);
      if(!bytes&&source)bytes=await readFile(join(source,name,'1k',part));
      if(!bytes&&download){
        const reply=await fetch(slash+path,{redirect:'error',signal:AbortSignal.timeout(75000),
          headers:{'User-Agent':'GosterHome/1.0 (local CC0 prop pack)'}});
        if(!reply.ok||Number(reply.headers.get('content-length'))>12e6)throw Error('Could not fetch '+name);
        bytes=Buffer.from(await reply.arrayBuffer());
      }
      if(!bytes){if(folder)break;throw Error('Model missing');}
      if(hash(bytes)!==sha256)throw Error('Model changed: '+name);
      if((source||download)&&!folder)await put(key,bytes);
      group.push([part,bytes]);
    }
    if(group.length!==Object.keys(files).length)continue;
    found.push(name);
    if(folder)for(const [part,data] of group)await put(join(folder,'objects',name,part),data);
  }
  return found;
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  const source=process.argv[2]==='--from'&&process.argv[3]||undefined;
  console.log('Verified prop sets:',(await homeModels({source,download:!source})).length);
}
