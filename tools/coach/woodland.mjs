// Offline level of detail for the CC0 Poly Haven studies. Keep connected
// branch triangles. Collapse groups of subpixel needles into cut, folded
// clusters at their measured centroids, with density-based crown shading.
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const manifest=JSON.parse(await readFile(new URL('./sources.json',import.meta.url)));
const grid=(x,y,z)=>x+y*1024+z*1048576;
const rnd=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
async function source(folder,key){
  async function load(name){
    const path=key+'/1k/'+name;
    const pin=manifest[path];
    const file=await readFile(join(folder,path));
    if(!pin||file.length!==pin.size||createHash('sha256').update(file).digest('hex')!==pin.sha256)
      throw Error('Unknown botany input '+name);
    return file;
  }
  const obj=JSON.parse(await load(key+'_1k.gltf')),bytes=await load(key+'.bin');
  function read(id){
    const a=obj.accessors[id],v=obj.bufferViews[a.bufferView];
    const k={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType];
    return new k(bytes.buffer,bytes.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
  }
  return obj.meshes.map(m=>m.primitives.map(p=>({
    points:read(p.attributes.POSITION),faces:read(p.indices),
    high:obj.accessors[p.attributes.POSITION].max[1]
  })));
}
function plant(parts,broad,seed){
  const random=rnd(seed),v=[],idx=[],height=Math.max(...parts.map(p=>p.high));
  const add=(x,y,z,c,k)=>{v.push(x,y,z,c,k);return v.length/5-1;};
  for(const i of [0,2]){
    // Merge the seams and the smallest twigs without moving the roots.
    const {points,faces}=parts[i],weld=new Map(),map=[];
    const s=broad?(i===0?.0063:.0027):.00016;
    for(let j=0;j<points.length;j+=3){
      const x=points[j]/height,y=points[j+1]/height,z=points[j+2]/height;
      const key=s<.001?j:grid(Math.floor(x/s),Math.floor(y/s),Math.floor(z/s));
      if(!weld.has(key))weld.set(key,add(x,y,z,.42+random()*.34,-1));
      map.push(weld.get(key));
    }
    for(let j=0;j<faces.length;j+=3){
      const a=map[faces[j]],b=map[faces[j+1]],c=map[faces[j+2]];
      if(a!==b&&b!==c&&a!==c)idx.push(a,b,c);
    }
  }
  const leaves=parts[1].points,s=broad?.015:.012,clusters=new Map();
  for(let j=0;j<leaves.length;j+=3){
    const x=leaves[j]/height,y=leaves[j+1]/height,z=leaves[j+2]/height;
    const key=grid(Math.floor(x/s),Math.floor(y/s),Math.floor(z/s));
    let q=clusters.get(key);
    if(!q){q=[0,0,0,0];clusters.set(key,q);}
    q[0]+=x;q[1]+=y;q[2]+=z;q[3]++;
  }
  for(const [key,[X,Y,Z,total]] of clusters){
    const x=X/total,y=Y/total,z=Z/total;
    let above=0;
    for(let k=1;k<8;k++){
      const up=key+1024*k;
      if(clusters.has(up))above++;
      if(clusters.has(up+1048576))above+=.5;
      if(clusters.has(up-1048576))above+=.5;
    }
    const light=(.54+random()*.38)*(.53+.65*Math.exp(-above*.39));
    const angle=random()*Math.PI*2;
    const size=s*(.51+Math.min(1,Math.sqrt(total/59))*.49)*(.83+.46*random());
    const c=Math.cos(angle)*size,f=Math.sin(angle)*size;
    const slant=(random()-.46)*size,shape=broad?.717:.436;
    // Angularly diverse leaf normals keep the silhouette open when the
    // train passes the crown. Both sides share a vein, not a billboard.
    const a=add(x-c*.82,y-slant,z-f*.82,light*.53,.13);
    const b=add(x+f*shape,y-size*.43,z-c*shape,light*.569,.51);
    const d=add(x+c,y+slant+size*.34,z+f,light,.98);
    const e=add(x-f*shape,y+size*.24,z+c*shape,light*.8,.45);
    const o=add(x,y+size*.27,z,light*.94,.32);
    idx.push(a,b,o,b,d,o,d,e,o,e,a,o);
    if(!broad||random()<.51){
      const r=add(x-c*.19,y-size*.977,z-f*.29,light*.68,.69);
      const u=add(x+c*.57,y+size*.83,z+f*.52,light,1);
      idx.push(r,b,u,r,u,e);
    }
  }
  const count=v.length/5;
  const out=Buffer.alloc(8+count*8+idx.length*4);
  out.writeUInt32LE(count,0);out.writeUInt32LE(idx.length,4);
  let pos=8;
  for(let i=0;i<v.length;i+=5){
    for(let j=0;j<3;j++){
      out.writeInt16LE(Math.round(v[i+j]*30100),pos);pos+=2;
    }
    out[pos++]=Math.round(v[i+3]*225);
    out[pos++]=Math.round((v[i+4]+1)*120);
  }
  for(const i of idx){out.writeUInt32LE(i,pos);pos+=4;}
  console.log('Crown',seed,count,'vertices',idx.length/3,'triangles');
  return out;
}
export async function woodland(folder,output){
  const fir=await source(folder,'fir_sapling_medium');
  const deciduous=await source(folder,'tree_small_02');
  const buffer=Buffer.concat([Buffer.from('GHT1'),plant(fir[0],false,137),plant(fir[1],false,154),plant(deciduous[0],true,431)]);
  if(buffer.length>12000000)throw Error('Woodland budget exceeded');
  await writeFile(output,buffer);
}
if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url)){
  await woodland(resolve(process.argv[2]||'scratch/coach-assets'),resolve(process.argv[3]||'.runtime/HomeStudio/woodland.bin'));
}
