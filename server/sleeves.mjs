import {join} from 'node:path';
import {lstat,readFile} from 'node:fs/promises';

// Simple JPEG header check before accepting a private jacket. A square CD
// label, a single poster or a decompression bomb is never a wraparound.
export function validWrap(b){
  if(b.length<48||b.length>8388608||b.readUInt16BE()!==0xffd8||b.readUInt16BE(b.length-2)!==0xffd9)return false;
  for(let i=2;i+10<b.length&&b[i]===255;){
    const kind=b[i+1],n=b.readUInt16BE(i+2);
    if(n<2||i+2+n>b.length||kind===0xda)break;
    if([192,193,194].includes(kind)){
      const h=b.readUInt16BE(i+5),w=b.readUInt16BE(i+7);
      return n>=8&&w>=750&&h>=450&&w/h>=1.34&&w/h<=1.86&&w*h<=13500000;
    }
    i+=n+2;
  }
  return false;
}

export async function sleeve(root,id){
  if(!/^tt\d{7,10}$/.test(id))return;
  try{
    const folder=join(root,'CaseSleeves');
    if(!(await lstat(folder)).isDirectory())return;
    const filename=join(folder,id+'.jpg'),info=await lstat(filename);
    if(!info.isFile()||info.size>8388608)return;
    const bytes=await readFile(filename);
    if(validWrap(bytes))return bytes;
  }catch{/* The optional private artwork pack can be absent. */}
}
