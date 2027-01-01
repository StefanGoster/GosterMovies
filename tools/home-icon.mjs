// An amber observation window, drawn at the intended size. The taskbar
// and notification area get wider glints and fewer details at small sizes.
// The offline renderer build needs neither Chrome nor a network connection.
import {png} from './coach/raster.mjs';
import {lstat,writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const cut=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
// Reuse a single RGB sample for each frame. Colors stay in floating point
// through every blend and the subpixel average. Only the final pixel rounds.
function paint(c,ink){
  c[0]=ink>>>16;c[1]=(ink>>>8)&255;c[2]=ink&255;
  return c;
}
function tint(c,ink,k){
  k=cut(k);
  c[0]+=((ink>>>16)-c[0])*k;
  c[1]+=(((ink>>>8)&255)-c[1])*k;
  c[2]+=((ink&255)-c[2])*k;
  return c;
}
const mix=(c,a,b,k)=>tint(paint(c,a),b,k);
function shine(c,k){
  c[0]*=k;c[1]*=k;c[2]*=k;
  return c;
}
// Coordinates only span a 256-pixel canvas. Two bounded components
// avoid the temporary argument lists of the general vector norm.
const length2D=(x,y)=>Math.sqrt(x*x+y*y);
const sq=(x,y,r)=>length2D(Math.max(0,Math.abs(x)-1+r),Math.max(0,Math.abs(y)-1+r))-r;
const horizon=[[0,107],[28,86],[44,96],[67,64],[94,100],[105,91],[130,117],[153,128],[209,93],[256,108]];
const near=[[0,104],[28,115],[48,107],[64,122],[83,108],[119,140],[147,136],[173,121],[192,129],[232,97],[256,97]];
const far=[[0,89],[30,74],[52,92],[95,75],[124,97],[143,85],[174,114],[209,80],[239,92],[256,77]];
function ridge(points,x){
  let k=1;
  while(k<points.length-1&&points[k][0]<x)k++;
  const a=points[k-1],b=points[k];
  return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
}
function swatch(c,x,y,small){
  const u=(x-128)/123,v=(y-128)/123;
  const d=sq(u,v,.282)*123;
  if(d>0)return null;
  const slant=.5-.314*v-.17*u;
  if(d>-(small?11:9)){
    mix(c,0x562711,0xffc96f,slant+.19*Math.cos((x+y)*.057));
    return d>-(small?5:3)?tint(c,0xfff1bf,.38+slant*.33):tint(c,0x2a140c,1-slant*.6);
  }
  if(!small&&d>-13)return mix(c,0x623118,0xffda9d,.5+.42*Math.sin((x+y)/27));
  if(!small&&d>-16)return paint(c,0x411f11);
  // Only the visible layer contributes to opaque parts of the view.
  const water=small?154:157;
  if(y>168+.245*x+Math.sin(x*.042)*4||y>248-.257*x+Math.sin(x*.065)*3)paint(c,0x261510);
  else if(y>water){
    const depth=y-water;
    const stretch=Math.abs(x-162+depth*.38);
    mix(c,0xfc8b30,0x712914,depth*.0117);
    tint(c,0xffe693,Math.exp(-stretch/42));
    if(stretch<22+(small?0:12*Math.sin(depth*1.35)))mix(c,0xffffcd,0xff9431,depth*.013);
    if(!small&&depth>4&&Math.sin(depth*1.12+Math.sin(x*.027))>.51)shine(c,.83);
    if(x<13+depth*1.46+29*Math.sin(depth*.093)||x>244-depth*.87-21*Math.sin(depth*.094))paint(c,0x4f2211);
  }else{
    const h=length2D(x-171,y-76),glow=Math.exp(-h/68);
    const close=ridge(near,x),base=ridge(horizon,x);
    if(y>close)mix(c,0x381b13,0x6c2b16,glow+.39-(y-close)*.009);
    else if(y>base){
      mix(c,0x61261a,0xd55826,glow+(y-base)*.0026);
      if(!small&&x>=67&&x<=95&&y<base+(x-67)*.49*(95-x)/14)paint(c,0xd15d29);
      if(!small&&x>105&&x<195&&y<base+2.2)tint(c,0xffb84f,.5);
    }else if(!small&&y>ridge(far,x))mix(c,0xc64f21,0xffab42,glow);
    else{
      const t=y/116;
      mix(c,0xa03a21,0xffa137,t);
      tint(c,0xffe18a,glow*.87+.19*t);
      tint(c,0xfffcd7,h<(small?31:26)?1:.19*Math.exp(-Math.abs(h-28)/7));
    }
  }
  if(!small&&y<57)tint(c,0xffedc1,cut((57-y)/47)*.4);
  return shine(c,1.-.24*Math.exp((d+(small?10:15))/5));
}
// Matching native shortcuts. A claret shelf and a sage return arrow
// remain different in silhouette when the taskbar is only 16 pixels high.
const tiltCos=Math.cos(-.232),tiltSin=Math.sin(-.232);
function emblem(c,x,y,small,library){
  const u=(x-128)/123,v=(y-128)/123;
  const d=sq(u,v,.282)*123;
  if(d>0)return null;
  const light=cut(.46-u*.19-v*.28);
  const top=library?0xa2402d:0x728053,low=library?0x270d10:0x141f19;
  mix(c,low,top,light);
  const glow=Math.exp(-length2D(x-61,y-25)/102);
  if(d>-(small?6:3))return mix(c,top,0xffeabb,light+.16*Math.cos(x*.05));
  if(!small&&d>-8)return shine(c,.48);
  if(!small&&d>-10)return tint(c,0xffd3a1,.15+light*.33);
  tint(c,0xffb971,glow*.29);
  if(!library){
    const dx=x-127,dy=y-129;
    const radius=length2D(dx,dy);
    const stroke=small?17:14;
    const theta=Math.atan2(dy,dx);
    const arc=theta>=-2.6&&theta<2.17;
    const ring=(arc&&Math.abs(radius-66)<stroke)||
      length2D(dx+37,dy-54.65)<stroke;
    const tip=x>=41&&y<=118&&x<=y-3&&y>=49&&x<=110;
    if(ring||tip)return mix(c,0xebbc71,0xfffbd7,light+.35);
    return c;
  }
  // The first two cases stand upright, the last rests against its neighbor.
  for(let i=0;i<3;i++){
    const left=i===0?44:i===1?97:144;
    const top=i===0?46:i===1?63:65;
    const cos=i===2?tiltCos:1,sin=i===2?tiltSin:0;
    const dx=x-left,dy=y-top;
    const s=dx*cos+dy*sin,t=dy*cos-dx*sin;
    const w=i===0?38:i===1?33:37,h=i===2?138:198-top;
    const rim=length2D(Math.max(0,Math.abs(s-w/2)-w/2+6),Math.max(0,Math.abs(t-h/2)-h/2+6))-6;
    if(rim>0){
      if(!small&&s>2&&t>2&&rim<10)shine(c,.72+.028*rim);
      continue;
    }
    const edge=i===1?0xd25a2a:0xd99d52;
    const body=i===1?0xffa251:0xfff4c9;
    const roll=small ? .94 : .58+.32*Math.sin((s+7)*Math.PI/(w+6))+.28*Math.exp(-Math.abs(s-5)*.4);
    const foil=(i===1?t>h-33&&t<h-24:t>19&&t<25||t>h-29&&t<h-23);
    if(foil&&(i===1||!small))return mix(c,edge,low,.49);
    return mix(c,edge,body,roll+(1-t/h)*.18);
  }
  return c;
}
export function mark(size,kind='vista'){
  if(!['vista','library','restore'].includes(kind))throw Error('Unknown shortcut');
  const vista=kind==='vista';
  const data=Buffer.alloc(size*size*4),sub=size<=48?8:3;
  const sample=new Float64Array(3),small=size<=32,library=kind==='library';
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const index=(j*size+i)*4;
    let red=0,green=0,blue=0,n=0;
    for(let q=0;q<sub;q++)for(let p=0;p<sub;p++){
      const x=(i+(p+.5)/sub)*256/size,y=(j+(q+.5)/sub)*256/size;
      if(!(vista?swatch(sample,x,y,small):emblem(sample,x,y,small,library)))continue;
      red+=sample[0];green+=sample[1];blue+=sample[2];n++;
    }
    if(!n)continue;
    data[index]=cut(Math.round(red/n),0,255);
    data[index+1]=cut(Math.round(green/n),0,255);
    data[index+2]=cut(Math.round(blue/n),0,255);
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
export function homeIcon(kind='vista'){
  const head=Buffer.alloc(6+16*sizes.length);
  head.writeUInt16LE(1,2);head.writeUInt16LE(sizes.length,4);
  let offset=head.length;
  const frames=sizes.map((size,i)=>{
    const pixels=mark(size,kind),image=size<128?dib(size,pixels):png(size,size,pixels);
    const p=i*16+6;
    head[p]=head[p+1]=size%256;head.writeUInt16LE(1,p+4);head.writeUInt16LE(32,p+6);
    head.writeUInt32LE(image.length,p+8);head.writeUInt32LE(offset,p+12);
    offset+=image.length;return image;
  });
  return Buffer.concat([head,...frames]);
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  for(const name of ['Vista','Library','Restore']){
    const icon=new URL('../.runtime/GosterHome'+name+'.ico',import.meta.url);
    const exists=await lstat(icon).catch(e=>{if(e.code!=='ENOENT')throw e;});
    const bytes=homeIcon(name.toLowerCase());
    if(!exists)await writeFile(icon,bytes,{flag:'wx'});
    else if(!exists.isFile()||!(await readFile(icon)).equals(bytes))throw Error('Preserved a different shortcut icon.');
  }
}
