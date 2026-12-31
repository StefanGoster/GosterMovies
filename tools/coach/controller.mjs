// Public CC BY 4.0 model, author, changes and source in README.md.
// Fixed digest also binds all seven embedded texture buffers. No loading
// models supplied by the web page or following references off the PC.
import {createHash} from 'node:crypto';
import {lstat,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const source='https://raw.githubusercontent.com/SafaElmali/dualsense-studio/77ad9437c85b0c8990b6a66b167a5f56332757a2/controller/dualsense.glb';
const bytes=6244172;
export function verifyController(b){
  if(b.length!==bytes||createHash('sha256').update(b).digest('hex')!=='e55e172f3a6704769818954970fda2d29038a31f85ba7358a36d0549df4f9d30')
    throw Error('Unexpected controller file');
  const asset=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  if(asset.images.length!==7||asset.meshes.length!==81||asset.buffers.length!==1||
    [...asset.images,...asset.buffers].some(p=>'uri' in p))throw Error('Unexpected controller references');
  return b;
}
async function download(){
  const r=await fetch(source,{redirect:'error',signal:AbortSignal.timeout(120000)});
  if(!r.ok)throw Error('Controller source unavailable');
  const data=Buffer.alloc(bytes);let pos=0;
  for await(const part of r.body){
    if(pos+part.length>bytes)throw Error('Extended controller');
    data.set(part,pos);pos+=part.length;
  }
  return verifyController(data.subarray(0,pos));
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  const dir=resolve(process.argv[2]||'.runtime/HomeStudio');
  await mkdir(dir,{recursive:true});
  if(!(await lstat(dir)).isDirectory())throw Error('Unexpected art folder');
  const dest=join(dir,'dualsense.glb');
  const present=await lstat(dest).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(present){
    if(!present.isFile()||present.size!==bytes)throw Error('Preserved an unrelated controller file');
    verifyController(await readFile(dest));
  }else{
    const data=process.argv[3]?verifyController(await readFile(process.argv[3])):await download();
    await writeFile(dest,data,{flag:'wx'});
  }
  console.log('Verified PS5 Controller by Taohid Animation · CC BY 4.0');
}
