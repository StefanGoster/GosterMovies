// Pack the verified Poly Haven Camera 01 mesh and its texture maps. The
// original files and this private graphics cache never belong in Git.
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,lstatSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const parts=['Camera_01.bin',...['body','lens_body','strap'].flatMap(k=>
  ['diff','arm','nor_gl'].map(n=>'textures/Camera_01_'+k+'_'+n+'_1k.jpg'))];
const sources=JSON.parse(readFileSync(new URL('sources.json',import.meta.url),'utf8'));
const sum=b=>createHash('sha256').update(b).digest('hex');
const check=(name,b)=>{
  const src=sources['Camera_01/1k/'+name];
  if(!src||b.length!==src.size||sum(b)!==src.sha256)throw Error('Unexpected optical asset '+name);
  return b;
};
const signature=Buffer.from('GHCAM001');
export function verifyCamera(buffer){
  if(!buffer.subarray(0,8).equals(signature))throw Error('Unexpected camera kit');
  let off=8;
  for(const name of parts){
    const n=buffer.readUInt32LE(off);off+=4;
    check(name,buffer.subarray(off,off+n));off+=n;
  }
  if(buffer.length!==off)throw Error('Unexpected camera data');
}
export function cameraPack(input,target){
  function load(n){
    const file=join(input,'Camera_01','1k',n);
    if(!lstatSync(file).isFile())throw Error('Expected a regular camera asset');
    return check(n,readFileSync(file));
  }
  // This one revision uses separate, unstrided float attributes and
  // 16-bit triangle indices. Never interpret a different revision.
  load('Camera_01_1k.gltf');
  const out=Buffer.concat([signature,...parts.flatMap(n=>{
    const b=load(n),size=Buffer.alloc(4);
    size.writeUInt32LE(b.length);return [size,b];
  })]);
  verifyCamera(out);
  if(!lstatSync(target).isDirectory())throw Error('Choose a local output folder');
  const dst=join(target,'camera.bin');
  if(!existsSync(dst))writeFileSync(dst,out,{flag:'wx'});
  else if(!lstatSync(dst).isFile()||!readFileSync(dst).equals(out))throw Error('Preserved a different kit');
  console.log('Verified Camera 01',out.length,'bytes');
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url))
  cameraPack(resolve(process.argv[2]||'scratch/coach-assets'),resolve(process.argv[3]||'scratch/table-plates'));
