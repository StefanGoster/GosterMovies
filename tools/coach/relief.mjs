// USGS 3DEP elevation data via Mapzen terrain tiles, zoom 12. This
// samples elevation, not map artwork. One-time offline build only.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const [src,out,option]=process.argv.slice(2);
if(!src||!out)throw Error('Pass tile folder and output folder. Use --fetch to get the public terrain data.');
const files=[];
await mkdir(src,{recursive:true});
if(!(await lstat(src)).isDirectory())throw Error('Invalid terrain directory');
for(let x=785;x<=788;x++)for(let y=1491;y<=1495;y++){
  const path=join(src,x+'-'+y+'.png');
  let data=await readFile(path).catch(()=>null);
  if(!data&&option==='--fetch'){
    const url='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/'+x+'/'+y+'.png';
    const r=await fetch(url,{signal:AbortSignal.timeout(25000),redirect:'error'});
    if(!r.ok||Number(r.headers.get('content-length'))>1000000)throw Error('Terrain tiles unavailable');
    data=Buffer.from(await r.arrayBuffer());
    await writeFile(path,data,{flag:'wx'});
  }
  if(!data)throw Error('Missing terrain data');
  files.push(data);
}
if(createHash('sha256').update(Buffer.concat(files)).digest('hex')!==
   '8e998042fc36a6dfa6c3f125b4e369d2ccc2ba0e31a5e00c056243ae5371223d')
  throw Error('Different elevation dataset. Review its license and dimensions before generating geometry.');
const w=1024,h=1280,length=w*h;
const z=new Float32Array(length);
function paeth(a,b,c){
  const f=a+b-c,A=Math.abs(a-f),B=Math.abs(b-f),C=Math.abs(c-f);
  return A<=B&&A<=C?a:B<=C?b:c;
}
for(const [n,tile] of files.entries()){
  const blocks=[];
  for(let i=8;i<tile.length;){
    const k=tile.readUInt32BE(i);
    if(tile.toString('ascii',i+4,i+8)==='IDAT')blocks.push(tile.subarray(i+8,i+8+k));
    i+=k+12;
  }
  const pixels=inflateSync(Buffer.concat(blocks),{maxOutputLength:256*769});
  for(let y=0;y<256;y++){
    const at=y*769,method=pixels[at];
    for(let j=0;j<768;j++){
      const i=at+1+j,left=j>=3?pixels[i-3]:0,up=y?pixels[i-769]:0,corner=y&&j>=3?pixels[i-772]:0;
      pixels[i]+=method===4?paeth(left,up,corner):method===3?(left+up)>>1:method===2?up:method===1?left:0;
    }
    for(let x=0;x<256;x++){
      const i=at+1+3*x;
      z[((n%5)*256+y)*w+(Math.floor(n/5)*256+x)]=pixels[i]*256+pixels[i+1]+pixels[i+2]/256-32768;
    }
  }
}
// The direction agrees with the view in coast.js. Store a softened
// horizon test for the solar disc. One sample per 27.6 m grid square.
const yaw=.174,pitch=.146/Math.hypot(1,.307);
const angle=yaw+Math.atan(.307),dx=-Math.cos(angle),dy=-Math.sin(angle);
const mesh=Buffer.alloc(length*3);
const clamp=q=>Math.max(0,Math.min(1,q));
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x;
  mesh.writeUInt16LE(Math.round(z[i]*10),i*2);
  let slope=-1;
  for(let s=2;s<610;s+=1+s*.038){
    const X=x+s*dx,Y=y+s*dy;
    if(X<0||Y<0)break;
    const a=Math.floor(X),b=Math.floor(Y),u=X-a,v=Y-b,k=b*w+a;
    const other=(z[k]*(1-u)+z[k+1]*u)*(1-v)+(z[k+w]*(1-u)+z[k+w+1]*u)*v;
    slope=Math.max(slope,(other-z[i]-2)/(27.61552*s));
    if(slope>pitch+.05)break;
  }
  mesh[length*2+i]=Math.round(255*clamp(.55+(pitch-slope)*12));
}
await mkdir(out,{recursive:true});
if(!(await lstat(out)).isDirectory())throw Error('Invalid terrain destination');
await writeFile(join(out,'teton.bin'),mesh,{flag:'wx'});
console.log('USGS terrain elevations and sunlight visibility',w,h,mesh.length);
