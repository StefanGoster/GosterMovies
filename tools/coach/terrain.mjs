// Compile pinned public heights for the five additional windows. No map
// image, account, network or terrain decoder is used at playback time.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function paeth(a,b,c){
  const f=a+b-c,A=Math.abs(a-f),B=Math.abs(b-f),C=Math.abs(c-f);
  return A<=B&&A<=C?a:B<=C?b:c;
}

export function decode(tile,z,n,cols){
  const w=cols*256;
  if(tile.length<48||tile.length>1000000||tile.readBigUInt64BE()!==0x89504e470d0a1a0an||
    tile.readUInt32BE(16)!==256||tile.readUInt32BE(20)!==256||tile[24]!==8||tile[25]!==2||tile[28])
    throw Error('Expected 256px RGB Terrarium tile');
  const blocks=[];
  for(let i=8;i<tile.length;){
    const k=tile.readUInt32BE(i);
    if(tile.toString('ascii',i+4,i+8)==='IDAT')blocks.push(tile.subarray(i+8,i+8+k));
    i+=k+12;
  }
  const pixels=inflateSync(Buffer.concat(blocks),{maxOutputLength:256*769});
  if(pixels.length!==256*769)throw Error('Invalid tile size');
  for(let y=0;y<256;y++){
    const at=y*769,method=pixels[at];
    if(method>4)throw Error('Invalid row filter');
    for(let j=0;j<768;j++){
      const i=at+1+j,left=j>=3?pixels[i-3]:0,up=y?pixels[i-769]:0,corner=y&&j>=3?pixels[i-772]:0;
      pixels[i]+=method===4?paeth(left,up,corner):method===3?(left+up)>>1:method===2?up:method===1?left:0;
    }
    for(let x=0;x<256;x++){
      const i=at+1+3*x;
      z[(Math.floor(n/cols)*256+y)*w+((n%cols)*256+x)]=pixels[i]*256+pixels[i+1]+pixels[i+2]/256-32768;
    }
  }
}
export async function terrain(dir,online=false) {
  await mkdir(dir,{recursive:true});
  if(!(await lstat(dir)).isDirectory())throw Error('Unexpected terrain folder');
  const sites=JSON.parse(await readFile(new URL('worlds.json',import.meta.url)));
  for(const [key,{x,y,nx,ny,zoom,sha256}] of Object.entries(sites)){
    const hash=createHash('sha256'),tiles=[];
    for(let j=y;j<y+ny;j++)for(let i=x;i<x+nx;i++){
      const path=join(dir,zoom+'-'+i+'-'+j+'.png');
      const info=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
      if(info&&(!info.isFile()||info.size>1000000))throw Error('Unexpected terrain tile');
      let tile;
      if(info)tile=await readFile(path);
      else if(online) {
        const url='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+zoom+'/'+i+'/'+j+'.png';
        const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(25000)});
        if(!response.ok||Number(response.headers.get('content-length'))>1000000)throw Error('Elevation source unavailable');
        tile=Buffer.from(await response.arrayBuffer());
        if(tile.length>1000000)throw Error('Oversized tile');
        await writeFile(path,tile,{flag:'wx'});
      }else throw Error('Missing verified elevation tile. Supply --fetch for a fresh build.');
      tiles.push(tile);hash.update(tile);
    }
    if(hash.digest('hex')!==sha256)throw Error('Unexpected elevations for '+key);
    const z=new Float32Array(nx*ny*65536);
    tiles.forEach((b,i)=>decode(b,z,i,nx));
    const filename=join(dir,key+'.f32');
    const raw=Buffer.from(z.buffer);
    try{await writeFile(filename,raw,{flag:'wx'});}
    catch(e){
      if(e.code!=='EEXIST'||!(await lstat(filename)).isFile()||!raw.equals(await readFile(filename)))throw e;
    }
    console.log(key,nx*256,ny*256,Math.round(z.reduce((a,b)=>Math.max(a,b))));
  }
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url))
  await terrain(resolve(process.argv[2]||'scratch/locations'),process.argv.includes('--fetch'));
