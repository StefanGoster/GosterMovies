// All distances are in the train's tabletop coordinates. Only plan when
// changing activity or when the owner puts an object down.
import {scale,ease} from './hero-marks.js';
export const apart=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const within=p=>p.z>=.074&&p.z<=.408&&p.x>=-.37+.39*(p.z-.13)&&p.x<=.702-.56*(p.z-.13);
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const around=(p,r,t)=>({x:p.x+r*Math.sin(t),z:p.z+r*Math.cos(t)});
const copy=p=>({x:p.x,z:p.z});
function gap(a,b,c){
  const x=b.x-a.x,z=b.z-a.z;
  const k=clamp(((c.x-a.x)*x+(c.z-a.z)*z)/(x*x+z*z||1),0,1);
  return Math.hypot(a.x+x*k-c.x,a.z+z*k-c.z);
}
const clear=(a,b,discs)=>discs.every(c=>gap(a,b,c)>=c.r-1e-7);
export function obstacles(d){
  return [{...copy(d.cup),r:.111},{...copy(d.camera),r:.115}];
}
// Pick an edge of the camera that has room for both shoes. The lens is
// on the front. Prefer an unobstructed exit to the side over that lens.
export function stoop(d,toward,seat){
  let landing,best=Infinity;
  for(const r of [.122,.138]){
    for(let i=0;i<36;i++){
      const point=around(d.camera,r,i*Math.PI/18);
      if(!within(point)||apart(point,d.cup)<.116||gap(seat,point,d.cup)<.105)continue;
      const dx=point.x-d.camera.x,dz=point.z-d.camera.z;
      const edge=dx*Math.cos(1.03)+dz*Math.sin(1.03);
      const depth=dz*Math.cos(1.03)-dx*Math.sin(1.03);
      const lens=Math.max(0,.022-edge)*1.4+Math.max(0,.088-depth)*1.2;
      const cost=apart(point,toward)+.58*apart(point,seat)+lens+
        .093*(point.z<d.camera.z-.045)+Math.max(0,point.x-.515)*1.5;
      if(cost<best){best=cost;landing=point;}
    }
    if(landing)return landing;
  }
}
// Shortest visible route around the actual (movable) cup and camera.
// Circumscribed rings let us use a handful of line segments with no
// chord cutting through a prop. No per-frame pathfinding.
function visibleRoute(from,to,discs){
  if(clear(from,to,discs))return [from,to];
  const nodes=[from,to];
  for(const disc of discs){
    for(let i=0;i<24;i++){
      const p=around(disc,disc.r+.006,i*Math.PI/12);
      if(within(p)&&clear(p,p,discs))nodes.push(p);
    }
  }
  const dist=new Float64Array(nodes.length).fill(Infinity),done=new Set();
  const last=new Int32Array(nodes.length).fill(-1);
  dist[0]=0;
  for(;;){
    let k=-1;
    for(let i=0;i<nodes.length;i++){
      if(!done.has(i)&&Number.isFinite(dist[i])&&(k<0||dist[i]<dist[k]))k=i;
    }
    if(k<0)return;
    if(k===1)break;
    done.add(k);
    for(let i=1;i<nodes.length;i++){
      if(done.has(i))continue;
      const cost=dist[k]+apart(nodes[k],nodes[i]);
      if(cost>=dist[i]||!clear(nodes[k],nodes[i],discs))continue;
      last[i]=k;dist[i]=cost;
    }
  }
  let route=[];
  for(let k=1;k>=0;k=last[k])route.unshift(nodes[k]);
  // Round corners only if the smoothed path still clears both objects.
  for(let pass=0;pass<3;pass++){
    const next=[from];
    for(let i=1;i<route.length-1;i++){
      const a=route[i-1],b=route[i],c=route[i+1];
      const r=Math.min(.018,.39*apart(a,b),.39*apart(b,c));
      const p=lerp(b,a,r/(apart(b,a)||1)),q=lerp(b,c,r/(apart(b,c)||1));
      if(clear(p,q,discs))next.push(p,q);
      else next.push(b);
    }
    next.push(to);route=next;
  }
  return route;
}
export function promenade(a,b,layout){
  const from=copy(a),to=copy(b);
  let path;
  for(const margin of [0,.009,.018]){
    const discs=obstacles(layout).map(c=>({...c,r:Math.min(c.r-margin,apart(c,a),apart(c,b))}));
    path=visibleRoute(from,to,discs);
    if(path)break;
  }
  if(!path)return;
  const marks=[0];
  for(let i=1;i<path.length;i++)marks.push(marks[i-1]+apart(path[i-1],path[i]));
  const length=marks.at(-1);
  function at(s,out={}){
    s=clamp(s,0,length);
    let i=1;
    while(i<marks.length-1&&s>marks[i])i++;
    const f=(s-marks[i-1])/(marks[i]-marks[i-1]||1),a=path[i-1],b=path[i];
    out.x=a.x+(b.x-a.x)*f;out.z=a.z+(b.z-a.z)*f;
    return out;
  }
  const l={},r={};
  function heading(s){
    at(s-.041,l);at(s+.041,r);
    return Math.atan2(r.x-l.x,r.z-l.z);
  }
  const pace=ease(length,.122,.54);
  const stride=scale*(.544+.109*pace);
  const count=length<.013?0:Math.max(2,Math.ceil(length/stride)+1);
  // A relaxed walk. Short trips use smaller steps, not a faster cycle.
  const step=.551-.072*pace;
  const reach=count?Math.min(1,length/(count-1)/scale/.529):0;
  // Physical distance as a function of step number. A half stride to
  // leave the starting footprint and another half stride to settle.
  const along=k=>count?length*(k<1?.5*Math.max(k,0)**2:
    k>count-1?count-1-.5*Math.max(count-k,0)**2:k-.5)/(count-1):0;
  // A planted foot remains on the same mark until the other one lands.
  const feet=[];
  for(let i=0;i<2;i++){
    const side=i?-1:1,anchors=[];
    for(let k=-1;k<=count;k++){
      const s=k<=0?0:k>=count-1?length:along(k+.5),yaw=heading(s);
      const p=at(s),edge=s===0||s===length,width=(edge?.092:.072+.009*(1-pace))*scale;
      anchors.push({x:p.x+width*side*Math.cos(yaw),z:p.z-width*side*Math.sin(yaw),yaw});
    }
    feet.push(anchors);
  }
  return {path,at,along,heading,pace,reach,length,count,step,feet,duration:count*step};
}
