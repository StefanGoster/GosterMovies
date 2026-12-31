// Offline mesh preparation. All input works, authors, licenses and
// calibration profiles are pinned beside this module. No online services
// or model libraries are needed at playback time.
import {readFile,writeFile,lstat,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {profiles,section} from '../wallpaper/rock-profiles.js';
import {png,verified} from './raster.mjs';
const book=JSON.parse(await readFile(new URL('./views.json',import.meta.url)));
const modelURL='https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model.onnx';
const modelHash='afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));

function line(points,u){
  for(let i=1;i<points.length;i++)if(u<=points[i][0]){
    const [x,y]=points[i-1],[x1,y1]=points[i];
    return y+(y1-y)*clamp((u-x)/(x1-x));
  }
  return points.at(-1)[1];
}

function resample(input,w,h,crop=0){
  if(input.readUInt16BE()!==0xffd8||w*h>22000000)throw Error('Bad source image');
  const raw=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-threads','2','-protocol_whitelist','pipe',
    '-f','mjpeg','-i','pipe:0','-frames:v','1','-vf',(crop?'crop='+crop+':ih:0:0,':'')+'scale='+w+':'+h+':flags=lanczos','-pix_fmt','rgb24','-f','rawvideo','-threads','1','pipe:1'],
    {input,windowsHide:true,maxBuffer:w*h*3+65536,timeout:42000});
  if(raw.status!==0||raw.stdout?.length!==w*h*3)throw Error('Failed to sample terrain');
  return raw.stdout;
}
function estimate(input,item,python,model){
  const w=1008,h=Math.max(294,Math.round(item.h/item.w*w/14)*14);
  const script=fileURLToPath(new URL('./relief.py',import.meta.url));
  const data=resample(input,w,h);
  const run=spawnSync(python,['-I','-B',script,model,String(w),String(h)],{input:data,windowsHide:true,maxBuffer:w*h*4+32768,timeout:90000});
  if(run.status!==0||run.stdout?.length!==w*h*4)throw Error('Depth estimator failed. Check the model and Python environment.');
  return run.stdout;
}
function field(bytes,item){
  const w=1008,h=Math.max(294,Math.round(item.h/item.w*w/14)*14);
  if(bytes.length!==w*h*4)throw Error('Incorrect field shape');
  const values=new Float32Array(bytes.buffer,bytes.byteOffset,w*h);
  if(!values.every(Number.isFinite))throw Error('Invalid relief');
  const sample=(u,v)=>{
    const x=clamp(u)* (w-1),y=clamp(v)*(h-1);
    const i=Math.min(w-2,x|0),j=Math.min(h-2,y|0),k=i+w*j;
    const a=x-i,b=y-j;
    return (values[k]*(1-a)+values[k+1]*a)*(1-b)+(values[k+w]*(1-a)+values[k+w+1]*a)*b;
  };
  const edge=u=>{
    const c=(clamp(u)*(w-1))|0;
    for(let y=1;y<h-2;y++)if(values[c+y*w]>=item.limit&&values[c+(y+1)*w]>=item.limit)return y/h;
    return .5;
  };
  return {sample,edge};
}

// A depth discontinuity gives the approximate skyline. Follow local RGB
// edges at source resolution so rock spires stay sharp as the sky moves.
function ridge(pixels,w,h,rough,limit=1){
  const seam=new Int32Array(w);
  const radius=Math.ceil(h*.035*limit),l=radius*2+1;
  const jumps=new Int16Array(w*l);
  const origins=new Int16Array(l);
  let prev=new Float64Array(l),best=new Float64Array(l),end=0;
  for(let x=0;x<w;x++){
    const center=seam[x]=Math.round(rough(x/(w-1))*h);
    // Two linear scans solve the full previous row's minimum-distance
    // problem. An isolated high-contrast cloud must never allow an
    // unpenalized vertical cut to a different part of the skyline.
    for(let i=0;i<l;i++){
      origins[i]=i;
      if(i&&prev[i]<prev[i-1]-10){prev[i]=prev[i-1]-10;origins[i]=origins[i-1];}
    }
    for(let i=l-2;i>=0;i--){
      if(prev[i]<prev[i+1]-10){prev[i]=prev[i+1]-10;origins[i]=origins[i+1];}
    }
    let max=-Infinity;
    for(let k=0;k<l;k++){
      const y=clamp(center+k-radius,3,h-4);
      const at=(x+w*y)*3;
      let diff=0;
      for(let n=0;n<3;n++){
        const i=at+n;
        diff+=Math.abs(pixels[i+w*3]-pixels[i-w*3])+.35*Math.abs(pixels[i+w*9]-pixels[i-w*9]);
      }
      const centerK=clamp(k+center-(x?seam[x-1]:center),0,l-1);
      const s=prev[centerK];
      best[k]=s+Math.min(diff,190)-18*((k-radius)/radius)**2;
      jumps[x*l+k]=origins[centerK];
      max=Math.max(max,best[k]);
    }
    end=best.indexOf(max);
    [prev,best]=[best,prev];
  }
  for(let x=w-1;x>=0;x--){
    seam[x]=clamp(seam[x]+end-radius,0,h-2);
    end=jumps[x*l+end];
  }
  return seam;
}

// 513 by 193 distance samples per view. The field supplies an actual
// perspective mesh with its own depth, parallax and mirrored camera.
// Remove the original sky and water from the material. The train renders
// those in world space, with the same lighting on both monitors.
export function terrain(item,bytes,input){
  const {sample,edge}=field(bytes,item);
  // A narrow section of the Positano panorama lies beyond the main
  // opening. Keep its full pixel density without duplicating the town.
  const portion=item.portion||1;
  const w=item.width,h=Math.round(item.h*w/(item.w*portion));
  const low=item.sky,span=item.foot-low,rows=Math.round(h*span);
  if(w*rows>9400000||span<=0)throw Error('Oversized mesh');
  const src=resample(input,w,h,item.portion?Math.floor(item.w*portion/2)*2:0);
  const trace=ridge(src,w,h,item.crest?u=>line(item.crest,u):u=>edge(u*portion),item.tolerance||1);
  // On snow or in haze the brightest boundary can be a cloud behind
  // the landmark. Bound local rock slopes and pin ambiguous sections
  // of the skyline to surveyed image coordinates.
  if(item.slope){
    const bound=Float32Array.from(trace);
    for(let i=1;i<w;i++)bound[i]=Math.max(bound[i-1]-item.slope,bound[i]);
    for(let i=w-2;i>=0;i--)bound[i]=Math.max(bound[i+1]-item.slope,bound[i]);
    for(let i=0;i<w;i++)trace[i]=Math.round(bound[i]);
  }
  for(const contour of item.contour||[]){
    for(let x=Math.ceil(contour[0][0]*w);x<Math.min(w,contour.at(-1)[0]*w);x++){
      const t=x/(w-1);
      const feather=clamp(400*Math.min(t-contour[0][0],contour.at(-1)[0]-t));
      trace[x]=Math.round(trace[x]*(1-feather)+line(contour,t)*h*feather);
    }
  }
  const mask=Buffer.alloc(w*rows*4);
  const base=u=>item.edge?line(item.edge,u):item.foot;
  for(let x=0;x<w;x++){
    const u=x/(w-1);
    const delta=(base(u)-item.foot)*h;
    for(let y=0;y<rows;y++){
      const bottom=clamp((y/rows-.76)/.24);
      const sy=clamp(Math.round(low*h+y+delta*bottom*bottom*(3-2*bottom)),0,h-1);
      const out=(x+y*w)*4;
      // A few pixels of edge bleed prevent a bright sky seam in the mip chain.
      const inside=trace[x]+2;
      const j=3*(x+Math.max(inside,sy)*w);
      if(sy<inside-14)continue;
      mask[out]=src[j];mask[out+1]=src[j+1];mask[out+2]=src[j+2];
      mask[out+3]=sy>=inside?255:0;
    }
  }
  const W=513,H=193;
  const z=new Float32Array(W*H),temp=new Float32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const u=x/(W-1),j=trace[Math.round(u*(w-1))];
    const bottom=clamp((y/(H-1)-.76)/.24);
    const v=Math.max(low+span*y/(H-1)+(base(u)-item.foot)*bottom*bottom*(3-2*bottom),(j+3)/h);
    z[x+y*W]=Math.pow(clamp((sample(u*portion,v)-item.limit)/(item.cap-item.limit)),.89);
  }
  // Integrate depth over a small footprint. Isolated tree branches must
  // never fold a distant ridge back through the neighbouring triangles.
  for(let pass=0;pass<8;pass++){
    const stride=pass%2?W:1;
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){
      const k=i+j*W;
      temp[k]=i&&i<W-1&&j&&j<H-1?.25*(z[k-stride]+2*z[k]+z[k+stride]):z[k];
    }
    z.set(temp);
  }
  const relief=Buffer.alloc(W*H*2);
  for(let k=0;k<z.length;k++)relief.writeUInt16LE(Math.round(65535*z[k]),2*k);
  return {w,rows,relief,texture:png(w,rows,mask)};
}

async function local(path,url,size,sha256,fetchMissing){
  if(fetchMissing&&!await lstat(path).catch(()=>null)){
    const res=await fetch(url,{signal:AbortSignal.timeout(120000),headers:{'User-Agent':'GosterHome/TerrainBuilder (https://github.com/StefanGoster/GosterMovies)'}});
    if(!res.ok)throw Error('Download failed '+res.status);
    const chunks=[];let length=0;
    for await(const part of res.body){
      length+=part.length;
      if(length>size)throw Error('Unexpected input length');
      chunks.push(part);
    }
    const file=Buffer.concat(chunks);
    if(file.length!==size||createHash('sha256').update(file).digest('hex')!==sha256)throw Error('Input checksum failed');
    await writeFile(path,file,{flag:'wx'});
  }
  if(sha256!==modelHash)return verified(path,{size,sha256});
  const info=await lstat(path);
  if(!info.isFile()||info.size!==size||createHash('sha256').update(await readFile(path)).digest('hex')!==sha256)
    throw Error('Unexpected depth model');
}
// Unroll real vertical rock faces into a compact atlas. Leave a small
// inset at both edges so a sky or water pixel cannot leak onto the rock.
// The corresponding geometry restores the original cross sections.
async function atlas(source,output,fetchMissing){
  const table=JSON.parse(await readFile(new URL('./rock.json',import.meta.url)));
  const side=832,row=2*side;
  const batch=Buffer.alloc(row*row*3);
  for(const [id,item]of Object.entries(table)){
    const file=await local(join(source,id+'.jpg'),item.url,item.size,item.sha256,fetchMissing);
    const w=Math.min(item.w,4800),h=Math.round(w*item.h/item.w);
    const scan=resample(file,w,h);
    for(const [i,span] of profiles.entries())if(span.id===id){
      for(let j=0;j<side;j++){
        const [y,l,r]=section(span,1-j/(side-1));
        const sy=Math.round(h*y/span.h);
        const edge=Math.min(.173,1.113/(r-l));
        for(let k=0;k<side;k++){
          const sx=Math.round(w*(l+(r-l)*(edge+(1-2*edge)*k/side))/span.w);
          const src=3*(sy*w+sx);
          const dst=3*((j+(i>>1)*side)*row+k+(i%2)*side);
          for(let c=0;c<3;c++)batch[dst+c]=scan[src+c];
        }
      }
    }
  }
  await writeFile(join(output,'faces.png'),png(row,row,batch,3),{flag:'wx'});
}
async function run(){
  const [source,output,python,...args]=process.argv.slice(2);
  if(!source||!output||!python||resolve(source)===resolve(output))throw Error('Use separate input and output folders, then the Python executable');
  const fetchMissing=args.includes('--fetch'),ids=args.filter(k=>k!=='--fetch');
  if(ids.some(id=>id!=='faces'&&!Object.hasOwn(book,id)))throw Error('Unknown stop');
  for(const path of [source,output]){
    await mkdir(path,{recursive:true});
    if(!(await lstat(path)).isDirectory())throw Error('Unexpected folder');
  }
  if(!ids.length||ids.includes('faces'))await atlas(source,output,fetchMissing);
  if(ids.length&&ids.every(id=>id==='faces'))return;
  const model=join(source,'depth-small.onnx');
  await local(model,modelURL,99060839,modelHash,fetchMissing);
  for(const id of ids.length?ids:Object.keys(book)){
    if(id==='faces')continue;
    const item=book[id];
    const input=await local(join(source,id+'.jpg'),item.url,item.size,item.sha256,fetchMissing);
    const values=estimate(input,item,python,model);
    const {w,rows,relief,texture}=terrain(item,values,input);
    await writeFile(join(output,'vista-'+id+'.png'),texture,{flag:'wx'});
    await writeFile(join(output,'vista-'+id+'.bin'),relief,{flag:'wx'});
    console.log(id,w,rows,texture.length);
  }
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url))await run();
