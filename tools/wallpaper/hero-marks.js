// All marks are on the same physical table as the props. The director
// plans a new set on drop rather than using fixed screen coordinates.
export const scale=.082;
export const table=.858;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const ease=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const inside=({x,z})=>x>-.235&&x<.514&&z>.101&&z<.351&&x<.63-.39*z;
const free=(p,d,r=.046)=>inside(p)&&distance(p,d.camera)>.089+r&&distance(p,d.cup)>.076+r;
function best(d,target,extra=()=>true){
  let cost=Infinity,chosen;
  for(let iz=0;iz<=16;iz++){
    for(let ix=0;ix<=48;ix++){
      const p={x:-.231+ix*.0154,z:.103+iz*.0153};
      if(!free(p,d)||!extra(p))continue;
      const score=distance(p,target)+Math.max(0,.125-distance(p,d.ticket))*.41;
      if(score<cost){cost=score;chosen=p;}
    }
  }
  return chosen;
}
export function marks(d){
  const stand=best(d,{x:.275,z:.223});
  const hop=best(d,{x:-.137,z:.255});
  const mat=best(d,{x:-.125,z:.244},p=>[-.079,.079].every(dx=>free({x:p.x+dx,z:p.z},d,.034)));
  let fish,score=-Infinity;
  for(let i=0;i<22;i++){
    const a=i*2*Math.PI/22;
    const p={x:d.cup.x+.136*Math.sin(a),z:d.cup.z+.136*Math.cos(a)};
    if(!free(p,d,.035))continue;
    const rank=2*Math.abs(Math.sin(a))-.31*Math.cos(a)-.12*Math.sin(a)+distance(p,d.camera)*.36;
    if(rank>score){score=rank;fish=p;}
  }
  // Search all clear lanes, preferring a long left-to-right approach.
  let board,longest=0;
  for(let k=0;k<20;k++){
    const z=.11+.0119*k;
    let start;
    for(let j=0;j<87;j++){
      const x=-.23+.0085*j;
      if(!free({x,z},d,.054)){start=undefined;continue;}
      if(start===undefined)start=x;
      const run=x-start,overPaper=start-.108<d.ticket.x&&x+.108>d.ticket.x&&Math.abs(z-d.ticket.z)<.054;
      const quality=run-Math.abs(.213-z)*.24-(overPaper?.062:0);
      if(run>.216&&quality>longest){longest=quality;board={x:start,z,run:Math.min(.479,run)};}
    }
  }
  return {stand,hop,mat,fish,board};
}
export const sequence=[
  ['seat',11],['display',7],['fish',16],['hop',6],['push',11],['seat',17],['skate',7],
  ['stand',7],['seat',20],['smoke',17],['hop',9],['fish',15],['seat',13],['tre',6],['stand',9],['seat',12],['gazelle',5],['half',6],['stand',7],['shuv3',5],['spin',5]
];
// Uniform 60 Hz time samples from the owner's own riding take. The
// private pack contains only relative joint positions and deck attitude.
export function riding(values){
  if(!Array.isArray(values)||values.length!==88||!values.every(row=>Array.isArray(row)&&row.length===37&&
    row.every(x=>Number.isFinite(x)&&Math.abs(x)<9)))return;
  const frame=new Float32Array(37);
  return seconds=>{
    const at=clamp(seconds*60,0,87);
    const i=Math.floor(at),a=values[i],b=values[Math.min(87,i+1)],f=at-i;
    const flip=a[3]*b[3]+a[4]*b[4]+a[5]*b[5]+a[6]*b[6]<0;
    for(let j=0;j<frame.length;j++)frame[j]=a[j]+((flip&&j>=3&&j<=6?-b[j]:b[j])-a[j])*f;
    return frame;
  };
}
