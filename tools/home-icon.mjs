// An amber observation window, drawn at the intended size. The taskbar
// and notification area get wider glints and fewer details at small sizes.
// The offline renderer build needs neither Chrome nor a network connection.
import {png} from './coach/raster.mjs';
import {lstat,writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const cut=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const mix=(a,b,k)=>{k=cut(k);return a.map((c,i)=>c+(b[i]-c)*k);};
const shine=(c,k)=>c.map(n=>n*k);
const sq=(x,y,r)=>Math.hypot(Math.max(0,Math.abs(x)-1+r),Math.max(0,Math.abs(y)-1+r))-r;
const horizon=[[0,107],[28,86],[44,96],[67,64],[94,100],[105,91],[130,117],[153,128],[209,93],[256,108]];
const near=[[0,104],[28,115],[48,107],[64,122],[83,108],[119,140],[147,136],[173,121],[192,129],[232,97],[256,97]];
const far=[[0,89],[30,74],[52,92],[95,75],[124,97],[143,85],[174,114],[209,80],[239,92],[256,77]];
function ridge(points,x){
  let k=1;
  while(k<points.length-1&&points[k][0]<x)k++;
  const [a,b]=points[k-1],[c,d]=points[k];
  return b+(d-b)*(x-a)/(c-a);
}
function swatch(x,y,small){
  const u=(x-128)/123,v=(y-128)/123;
  const d=sq(u,v,.282)*123;
  if(d>0)return null;
  const glow=Math.exp(-Math.hypot(x-171,y-76)/68);
  const slant=.5-.314*v-.17*u;
  const metal=mix([86,39,17],[255,201,111],slant+.19*Math.cos((x+y)*.057));
  if(d>-(small?5:3))return mix(metal,[255,241,191],.38+slant*.33);
  if(d>-(small?11:9))return mix([42,20,12],metal,slant*.6);
  if(!small&&d>-13)return mix([98,49,24],[255,218,157],.5+.42*Math.sin((x+y)/27));
  if(!small&&d>-16)return [65,31,17];
  const h=Math.hypot(x-171,y-76);
  const t=y/116;
  let c=mix([160,58,33],[255,161,55],t);
  c=mix(c,[255,225,138],glow*.87+.19*t);
  c=mix(c,[255,252,215],h<(small?31:26)?1:.19*Math.exp(-Math.abs(h-28)/7));
  const water=small?154:157,base=ridge(horizon,x),close=ridge(near,x);
  if(!small&&y>ridge(far,x))c=mix([198,79,33],[255,171,66],glow);
  if(y>base){
    c=mix([97,38,26],[213,88,38],glow+(y-base)*.0026);
    if(!small&&x>=67&&x<=95&&y<base+(x-67)*.49*(95-x)/14)c=[209,93,41];
    if(!small&&x>105&&x<195&&y<base+2.2)c=mix(c,[255,184,79],.5);
  }
  if(y>close)c=mix([56,27,19],[108,43,22],glow+.39-(y-close)*.009);
  if(y>water){
    const depth=y-water;
    const stretch=Math.abs(x-162+depth*.38);
    c=mix([252,139,48],[113,41,20],depth*.0117);
    c=mix(c,[255,230,147],Math.exp(-stretch/42));
    if(stretch<22+(small?0:12*Math.sin(depth*1.35)))c=mix([255,255,205],[255,148,49],depth*.013);
    if(!small&&depth>4&&Math.sin(depth*1.12+Math.sin(x*.027))>.51)c=shine(c,.83);
    if(x<13+depth*1.46+29*Math.sin(depth*.093)||x>244-depth*.87-21*Math.sin(depth*.094))c=[79,34,17];
  }
  if(y>168+.245*x+Math.sin(x*.042)*4||y>248-.257*x+Math.sin(x*.065)*3)c=[38,21,16];
  if(!small&&y<57)c=mix(c,[255,237,193],cut((57-y)/47)*.4);
  return shine(c,1.-.24*Math.exp((d+(small?10:15))/5));
}
export function mark(size){
  const data=Buffer.alloc(size*size*4),sub=size<=48?8:3;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const index=(j*size+i)*4;
    const c=[0,0,0];let n=0;
    for(let q=0;q<sub;q++)for(let p=0;p<sub;p++){
      const a=swatch((i+(p+.5)/sub)*256/size,(j+(q+.5)/sub)*256/size,size<=32);
      if(!a)continue;
      for(let k=0;k<3;k++)c[k]+=a[k];
      n++;
    }
    if(!n)continue;
    for(let k=0;k<3;k++)data[index+k]=cut(Math.round(c[k]/n),0,255);
    data[index+3]=Math.round(255*n/(sub*sub));
  }
  return data;
}
function dib(size,c){
  const stride=Math.ceil(size/32)*4;
  const output=Buffer.alloc(40+size*(size*4+stride));
  output.writeUInt32LE(40);output.writeUInt32LE(size,4);output.writeUInt32LE(size*2,8);
  output.writeUInt16LE(1,12);output.writeUInt16LE(32,14);
  output.writeUInt32LE(size*size*4,20);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const from=(x+(size-1-y)*size)*4,to=40+(x+y*size)*4;
    output[to]=c[from+2];output[to+1]=c[from+1];output[to+2]=c[from];output[to+3]=c[from+3];
    if(!c[from+3])output[40+size*size*4+stride*y+(x>>3)]|=128>>(x&7);
  }
  return output;
}
export const sizes=[16,20,24,32,40,48,64,96,128,256];
export function homeIcon(){
  const head=Buffer.alloc(6+16*sizes.length);
  head.writeUInt16LE(1,2);head.writeUInt16LE(sizes.length,4);
  let offset=head.length;
  const frames=sizes.map((size,i)=>{
    const pixels=mark(size),image=size<128?dib(size,pixels):png(size,size,pixels);
    const p=i*16+6;
    head[p]=head[p+1]=size%256;head.writeUInt16LE(1,p+4);head.writeUInt16LE(32,p+6);
    head.writeUInt32LE(image.length,p+8);head.writeUInt32LE(offset,p+12);
    offset+=image.length;return image;
  });
  return Buffer.concat([head,...frames]);
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  const icon=new URL('../.runtime/GosterHomeVista.ico',import.meta.url);
  const exists=await lstat(icon).catch(e=>{if(e.code!=='ENOENT')throw e;});
  const bytes=homeIcon();
  if(!exists)await writeFile(icon,bytes,{flag:'wx'});
  else if(!exists.isFile()||!(await readFile(icon)).equals(bytes))throw Error('Preserved a different shortcut icon.');
}
