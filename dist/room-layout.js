// Opening, glazing, brass and rain share a coordinate system. These
// dimensions also define the eye-to-outside ray checks in the room tests.
export const pane={x:-5.88,y:.91,w:3.76,h:5.08,z:-2.63};
export const skyline={x:-7.093,y:.32,w:13.52,h:11.34,z:-8.44};

export function windowParts(){
  const {x,y,w,h}=pane,bottom=y-h/2,top=y+h/2;
  const parts=[];
  function box(kind,finish,width,height,depth,cx,cy,cz,tilt=0){
    parts.push({kind,finish,width,height,depth,cx,cy,cz,tilt});
  }
  const sash=x-.49,split=bottom+.892;
  for(const s of [-1,1]){
    const edge=x+s*w/2;
    box('jamb','wood',.222,h+.06,.412,edge+s*.014,y+.03,-2.49);
    box('jamb','brass',.026,h,.074,edge+s*.084,y,-2.276);
    box('jamb','sash',.084,h,.116,edge-s*.128,y,-2.486);
    box('bead','iron',.018,h,.057,edge-s*.177,y,-2.557);
  }
  box('head','wood',w+.33,.192,.474,x,top+.018,-2.499);
  box('base','sash',w,.137,.296,x,bottom+.068,-2.539);
  box('sill','wood',w+.412,.156,.791,x,bottom-.078,-2.311);
  box('nose','brass',w+.342,.027,.062,x,bottom-.156,-1.96);
  box('apron','dark',w+.146,.131,.312,x,bottom-.218,-2.364);
  for(const dir of [-1,1]){
    const px=x+dir*1.338;
    box('bracket','wood',.117,.31,.437,px,bottom-.312,-2.326);
    box('bracket','wood',.117,.164,.523,px,bottom-.227,-2.207);
  }
  const dividers=[bottom+.137,split-.065,split+.064,1.969,2.014,top-.078];
  for(let i=0;i<dividers.length;i+=2){
    const cy=(dividers[i]+dividers[i+1])/2,height=dividers[i+1]-dividers[i];
    box('mullion','sash',.061,height,.074,sash,cy,-2.54);
    box('bead','iron',.013,height,.023,sash+.019,cy,-2.489);
  }
  for(const [cy,t] of [[1.9915,.045],[split,.129]]){
    box('rail','sash',w-.31,t,.16,x,cy,-2.486);
    box('rail','iron',w-.31,.012,.019,x,cy+t*.28,-2.404);
  }
  // A working sash catch is mounted directly on the rail.
  const cx=(sash+x+w/2-.161)/2;
  box('lock','brass',.242,.068,.052,cx,split,-2.385);
  box('latch','brass',.064,.095,.06,cx,split+.058,-2.351);
  box('latch','brass',.196,.033,.038,cx-.073,split+.113,-2.303);
  // Shallow upper blind. The ladders end at the final slat.
  const first=top-.142,last=first-.312;
  for(let i=0;i<4;i++)box('slat','blind',w-.08,.026,.206,x,first-i*.104,-2.301,.454);
  box('end','sash',w-.08,.045,.148,x,last-.076,-2.283);
  for(const dir of [-1,1]){
    box('ladder','blind',.025,top-last+.081,.017,x+dir*1.311,(last-.081+top)/2,-2.194);
  }
  return parts;
}

// The main page and the wallpaper see a much wider wall than the cabinet.
// Anchor the trim to the cut-out and project the sky beyond its viewing cone.
export const opening={left:142,top:147,width:337,height:527};
export function windowProjection(width,wallX,wallY,eye,x,y){
  const s=width/1920;
  const cx=wallX+(opening.left+opening.width/2-960)*s;
  const cy=wallY+(540-opening.top-opening.height/2)*s;
  const factor=(eye+10.5)/(eye+6);
  return {cx,cy,sx:opening.width*s/pane.w,sy:opening.height*s/pane.h,
    skyX:(cx+x*20*s)*factor,skyY:(cy-y*17*s)*factor,
    skyW:716*s*factor,skyH:600*s*factor};
}
