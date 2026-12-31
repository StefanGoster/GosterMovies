// Five thin, bounded strips in one sampler. The captured sky maps contain
// no local imagery. The renderer handles atmospheric scattering and light.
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



const source=JSON.parse(await readFile(new URL('./sources.json',import.meta.url)));
const [src,out]=process.argv.slice(2);
if(!src||!out)throw Error('Pass a verified source directory and the build folder');
const w=1536,h=512,line=w*3+1;
const pixels=Buffer.alloc(line*h*5);
const views=[
  ['kloppenheim_06',2720,.9,[1.3,.838,.755]],
  ['kloppenheim_07',1550,2.35,[1.3,.751,.771]],
  ['kloppenheim_01',2439,1.1,[1.68,.895,.522]],
  ['overcast_soil',2100,1.28,[1.08,1.,.795]],
  ['evening_road_01',2162,.79,[1.56,1,.722]]
];
for(const [row,[id,centre,gain,tint]] of views.entries()){
  const file=id+'_puresky_4k.hdr',path=join(src,file);
  if(!(await lstat(path)).isFile())throw Error('Missing sky');
  const bytes=await readFile(path);
  if(createHash('sha256').update(bytes).digest('hex')!==source[file]?.sha256)throw Error('Unexpected sky');
  const {width,height,data}=new HDRLoader().setDataType(FloatType).parse(
    bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  if(width!==4096||height!==2048)throw Error('Unexpected sky resolution');
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*((y+height/2-h)*width+centre+x-w/2),j=(y+row*h)*line+1+x*3;
    for(let k=0;k<3;k++){
      const l=Math.max(0,data[i+k]*tint[k]*gain);
      pixels[j+k]=Math.round(255*(l/(1+l))**.568);
    }
  }
}
await mkdir(out,{recursive:true});
if(!(await lstat(out)).isDirectory())throw Error('Unexpected output');
await writeFile(join(out,'skies.png'),png(w,h*5,pixels),{flag:'wx'});
console.log('Five local skies',w,h*5);
