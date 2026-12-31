// Compile just the sky portion of the CC0 probe into a cylindrical sky map.
// The train never fetches artwork or visits a website while it is running.
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {FloatType} from 'three';
import {deflateSync} from 'node:zlib';
import {pngChecksum} from './raster.mjs';
import {createHash} from 'node:crypto';
import {mkdir,lstat,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

function png(w,h,bytes){
  const word=v=>{const b=Buffer.alloc(4);b.writeUInt32BE(v);return b;};
  const chunk=(k,data)=>{const d=Buffer.concat([Buffer.from(k),data]);return Buffer.concat([word(data.length),d,word(pngChecksum(d))]);};
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(bytes)),chunk('IEND',Buffer.alloc(0))]);
}


const dest=process.argv[3]||'scratch/coach';
const input=process.argv[2];
if(!input||!(await lstat(input)).isFile())throw Error('Pass the path to the original 8k .hdr');
const bytes=await readFile(input);
if(createHash('sha256').update(bytes).digest('hex')!=='1aa2fb96a87be9578e4b328675bb9baca8b3e5de9ee38544c2189909c09fb303')throw Error('Unexpected sky source');
const probe=new HDRLoader().setDataType(FloatType).parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const {width,height,data}=probe;
const w=3072,h=768,startX=3840,startY=height/2-h;
const line=w*3+1,plate=Buffer.alloc(h*line);
let best=0,solar;
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*((y+startY)*width+(x+startX)),j=y*line+1+x*3;
  if(data[i]>best){best=data[i];solar=[x/w,y/h,best];}
  for(let k=0;k<3;k++){
    const v=Math.max(0,data[i+k]*[.63,.451,.352][k]);
    plate[j+k]=Math.round(255*Math.pow(v/(v+1),.476));
  }
}
await mkdir(dest,{recursive:true});
if(!(await lstat(dest)).isDirectory())throw Error('Invalid destination');
await writeFile(join(dest,'horizon.png'),png(w,h,plate),{flag:'wx'});
console.log('Sky',width,height,solar);
