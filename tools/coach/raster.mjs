// Bounded offline material preparation. Decode a single verified still
// from memory. The decoder has no network, file paths or playlist input.
import {spawnSync} from 'node:child_process';
import {crc32,deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {readFile,writeFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
export async function verified(path,{size,sha256}){
  const st=await lstat(path);
  if(!st.isFile()||st.size!==size||size>64000000)throw Error('Unexpected material size');
  const data=await readFile(path);
  if(createHash('sha256').update(data).digest('hex')!==sha256)throw Error('Material hash mismatch');
  return data;
}
export function decode(input,w,h){
  if(input.readUInt16BE()!==0xffd8||w*h>64000000)throw Error('Expected a bounded JPEG texture');
  const out=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-threads','2','-protocol_whitelist','pipe',
    '-f','mjpeg','-i','pipe:0','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','-threads','1','pipe:1'],
    {input,maxBuffer:w*h*3+32768,windowsHide:true,timeout:30000});
  if(out.status!==0||out.stdout.length!==w*h*3)throw Error('Error decoding material '+out.status+' '+out.stderr?.toString().slice(-150));
  return out.stdout;
}
// PNG checksums cover the chunk type followed by the exact payload.
// Keep a portable path independent of the platform's fast CRC. A valid
// file digest alone cannot catch a defective PNG produced by the baker.
const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;
  return n;
});
export function pngChecksum(bytes){
  let state=-1;
  for(let i=0;i<bytes.length;i++)state=(state>>>8)^crcTable[(state^bytes[i])&255];
  return (state^-1)>>>0;
}
export function validatePng(b){
  if(b.length<45||b.readBigUInt64BE()!==0x89504e470d0a1a0an||b.readUInt32BE(8)!==13||
      b.toString('ascii',12,16)!=='IHDR'||!b.readUInt32BE(16)||!b.readUInt32BE(20)||
      b.readUInt32BE(16)*b.readUInt32BE(20)>16777216)throw Error('Expected a bounded PNG');
  let pixels=false;
  for(let i=8;i+12<=b.length;){
    const n=b.readUInt32BE(i),end=i+8+n;
    if(end+4>b.length)break;
    const body=b.subarray(i+4,end),expected=b.readUInt32BE(end);
    if(crc32(body)!==expected&&pngChecksum(body)!==expected)throw Error('Incorrect PNG checksum');
    const type=body.toString('ascii',0,4);
    if(type==='IDAT'&&n)pixels=true;
    if(type==='IEND'){
      if(!n&&pixels&&end+4===b.length)return;
      break;
    }
    i=end+4;
  }
  throw Error('Incomplete PNG');
}
export function png(w,h,pixels,count=4){
  if((count!==3&&count!==4)||pixels.length!==w*h*count)throw Error('Invalid bounds');
  const stride=w*count;
  const packed=Buffer.alloc((stride+1)*h);
  for(let y=0;y<h;y++){
    const row=y*(stride+1);
    packed[row]=1;
    for(let x=0;x<stride;x++){
      const i=stride*y+x;
      packed[row+1+x]=pixels[i]-(x<count?0:pixels[i-count]);
    }
  }
  const word=v=>{const b=Buffer.alloc(4);b.writeUInt32BE(v);return b;};
  const chunk=(k,data)=>{const d=Buffer.concat([Buffer.from(k),data]);return Buffer.concat([word(data.length),d,word(pngChecksum(d))]);};
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,count===3?2:6,0,0,0])])),chunk('IDAT',deflateSync(packed,{level:5})),chunk('IEND',Buffer.alloc(0))]);
}
export async function cliff(src,out){
  const pins=JSON.parse(await readFile(new URL('./sources.json',import.meta.url)));
  const maps=await Promise.all(['diff','nor_gl','ao'].map(async tag=>{
    const name='rock_face_03/1k/textures/rock_face_03_'+tag+'_1k.jpg';
    return decode(await verified(join(src,name),pins[name]),1024,1024);
  }));
  // One filtered sample supplies the rock reflectance and a tangent normal.
  const [albedo,normal,ao]=maps;
  for(let i=0;i<albedo.length;i+=3){
    albedo[i]=Math.round((albedo[i]*.39+albedo[i+1]*.5+albedo[i+2]*.11)*(.19+.81*ao[i]/255));
    albedo[i+1]=normal[i];albedo[i+2]=normal[i+1];
  }
  await writeFile(join(out,'basalt.png'),png(1024,1024,albedo,3),{flag:'wx'});
}
