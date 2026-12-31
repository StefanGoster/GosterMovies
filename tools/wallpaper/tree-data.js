// GHT1. Three indexed meshes with normalized coordinates, tint and branch class.
// Verify every range before constructing a WebGL buffer.
export function unpack(bytes){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<64||bytes.byteLength>12000000)throw Error('Invalid woodland');
  const b=new DataView(bytes);
  if(b.getUint32(0)!==0x47485431)throw Error('Unknown woodland version');
  let offset=4;
  const models=[];
  for(let i=0;i<3;i++){
    if(offset+8>bytes.byteLength)throw Error('Missing tree');
    const size=b.getUint32(offset,true),length=b.getUint32(offset+4,true);offset+=8;
    if(size<3||size>160000||length>460000||length%3||length<3||offset+size*8+length*4>bytes.byteLength)
      throw Error('Invalid tree');
    const v=new Float32Array(3*size),colors=new Float32Array(2*size);
    for(let j=0;j<size;j++){
      for(let a=0;a<3;a++)v[3*j+a]=b.getInt16(offset+2*a,true)/30100;
      colors[j*2]=b.getUint8(offset+6)/225;colors[j*2+1]=b.getUint8(offset+7)/120-1;
      offset+=8;
    }
    const indices=new Uint32Array(bytes,offset,length);offset+=length*4;
    for(let j=0;j<length;j++)if(indices[j]>=size)throw Error('Invalid branch');
    models.push({v,colors,indices});
  }
  if(offset!==bytes.byteLength)throw Error('Extra tree data');
  return models;
}

// Keep the actual distribution of foliage at distances where individual
// leaves are subpixel. A cluster holds its centre of mass and the amount
// of light reaching it in the original tree. Each cluster is a closed
// volume. Rotating about the trunk never exposes a paper-thin side.
export function treeShape({v,colors},broad,far=false){
  const hull=far&&!broad;
  const cells=new Map(),step=far?.224:broad?.108:.088;
  const ids=[],positions=[],detail=[];
  function point(x,y,z,t,f){
    const i=positions.length/3;
    positions.push(x,y,z);detail.push(t,f);
    return i;
  }
  const hash=(x,y,z)=>(x+32)*16384+(y+32)*128+z+32;
  if(!hull)for(let i=0;i<v.length;i+=3){
    const a=i/3;
    if(colors[2*a+1]<0)continue;
    const x=v[i],y=v[i+1],z=v[i+2];
    const k=hash(Math.floor(x/step),Math.floor(y/step),Math.floor(z/step));
    let c=cells.get(k);
    if(!c){c=[0,0,0,0,0];cells.set(k,c);}
    c[0]+=x;c[1]+=y;c[2]+=z;c[3]+=colors[2*a];c[4]++;
  }
  // Sink the lower end. Put a real taper down to the root even on
  // steep banks or when the near foliage is backlit.
  let previous=0;
  for(let j=0;j<=5;j++){
    const a=(j%5)*Math.PI*2/5,x=.022*Math.cos(a),z=.022*Math.sin(a);
    const p=point(x,-.047,z,.52,-1);
    point(.279*x,.826,.279*z,.831,-1);
    if(j)ids.push(p,p+1,previous,previous,p+1,previous+1);
    previous=p;
  }
  // The remote shoreline may contain thousands of sub-20-pixel trees.
  // Retain a measured, irregular outline in seven directions instead of
  // drawing individual clusters there. Leave an opening for the stem.
  if(hull){
    const rings=8,sides=7,count=rings*sides;
    const radii=new Float32Array(count);
    let min=1,max=0;
    for(let i=0;i<v.length;i+=3)if(colors[i/3*2+1]>=0){
      min=Math.min(min,v[i+1]);max=Math.max(max,v[i+1]);
    }
    if(max>min){
      for(let j=0;j<v.length;j+=3){
        if(colors[j/3*2+1]<0)continue;
        const y=Math.round((v[j+1]-min)/(max-min)*(rings-1));
        const a=Math.round(Math.atan2(v[j+2],v[j])*sides/(Math.PI*2));
        const k=y*sides+(a+sides)%sides;
        radii[k]=Math.max(radii[k],Math.hypot(v[j],v[j+2]));
      }
      const base=positions.length/3;
      for(let i=0;i<count;i++){
        const a=i*Math.PI*2/sides,t=Math.floor(i/sides)/(rings-1);
        const d=Math.max(.029,radii[i]*(t===1?.306:(Math.floor(i/sides)%2?.927:.705)+.242*Math.sin(i*1.944)));
        point(d*Math.cos(a),min+(max-min)*t+.052*Math.sin(2.671*i),d*Math.sin(a),.24+t*.51+.225*Math.sin(i*26.),t);
        if(i<sides)continue;
        const k=base+i,q=(i+1)%sides?k+1:k+1-sides;
        ids.push(k,q,k-sides,q,q-sides,k-sides);
      }
      for(let j=2;j<sides;j++){
        const top=base+count-sides;
        ids.push(top,top+j-1,top+j,base,base+j,base+j-1);
      }
    }
  }
  for(const [k,[X,Y,Z,L,n]] of cells){
    if(n<5)continue;
    if([1,128,16384].every(d=>cells.has(k+d)&&cells.has(k-d)))continue;
    const x=X/n,y=Y/n,z=Z/n;
    const d=step*(.52+.448*Math.min(1,Math.sqrt(n/211)));
    const lit=Math.min(1.176,L/n*1.26);
    const tilt=broad?.869:.593;
    const p=point(x,y+d*tilt,z,lit*1.32,1);
    point(x,y-d*tilt,z,lit*.57,.19);
    const angle=k*2.3999632297;
    for(let j=0;j<4;j++){
      const a=angle+j*Math.PI*.5,dy=.26*Math.sin(k+j*1.45);
      point(x+Math.cos(a)*d,y+dy*d,z+Math.sin(a)*d,lit*(.871+dy),.49);
      const j0=p+2+j,j1=p+2+(j+1)%4;
      ids.push(p,j1,j0,p+1,j0,j1);
    }
  }
  return {v:new Float32Array(positions),colors:new Float32Array(detail),indices:new Uint32Array(ids)};
}
