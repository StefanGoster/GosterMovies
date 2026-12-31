// Rack coordinates, shared by the six featured film sets. Travel along a
// single track in front of the books. At each end the outer jacket turns
// edge-on and leaves the display instead of circling through the furniture.
export const rail={deck:-2.006,post:3.75,pitch:2.395,tip:.99,rear:-1.66,ceiling:2.418};
export const bindings={back:-1.53,front:-1.05,pitch:.256};
export function librarySizes(wide=false){
  const base=rail.deck+(wide?.356:0),ceiling=base+4.424;
  const post=rail.post+(wide?1.27:0);
  const n=Math.floor(post*2/bindings.pitch);
  return {base,ceiling,post,n,first:-(n-1)*bindings.pitch*.5,depth:rail.tip-rail.rear,
    backCentre:rail.rear+.055,wall:rail.rear+.11,centre:(rail.tip+rail.rear)*.5,
    lampScale:.594,lampY:ceiling-.324};
}
const halfTurn=Math.PI/2;
function smooth(t){
  t=Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
}
export function featurePose(name,index,count,cursor,{x=0,raise=0,time=0,reduced=false}={}){
  const offset=index-cursor;
  // With a pair, move the two together without a seam halfway round a turn.
  const d=count<=1?0:count===2?index-.5+.5*Math.cos(cursor*Math.PI)
    :offset-count*Math.round(offset/count);
  const distance=Math.abs(d);
  if(distance>=1.5)return {visible:false};
  const focus=Math.cos(Math.min(1,distance)*halfTurn)**2;
  const end=smooth((distance-1)/.454),side=Math.sign(d);
  const aim=Math.max(-1,Math.min(1,d));
  const tilt=name==='north'?-.4:name==='dossier'?.31:.56;
  const yaw=(-aim*tilt+.024+x*.029)*(1-end)-side*halfTurn*end;
  const lift=reduced?0:.058*raise;
  const loose=name==='dossier'||name==='cirrus';
  const scale=(loose?.806:.876)+focus*(loose?.278:.316)+lift*.17;
  let cy=rail.deck+scale*1.545+lift,roll=0;
  const drift=reduced?0:Math.sin(.84*time+index*.91);
  if(name==='dossier'){
    roll=(aim*.052-.022+drift*.009)*(1-end);
    cy+=.49+aim*.318;
  }else if(name==='cirrus'){
    cy+=.42+.2*Math.sin(d*Math.PI)+drift*.13;
    roll=aim*.086*(1-end);
  }else if(name==='north'){
    cy+=.18+.094*drift;
    roll=aim*.046*(1-end);
  }
  return {visible:true,focus,aim,scale,yaw,roll,cx:d*rail.pitch,cy,cz:.014+focus*.403};
}
