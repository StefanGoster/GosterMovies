// Coordinates in the shared overhead view. The jacket is the highest
// table surface. Movable solid parts must stay on its camera side (+z).
export const jacketTop=-1.178;
export const hardware={
  vinyl:{half:[2.388,2.241,.553]},
  classic:{half:[1.217,2.047,.261],jack:[.804,2.547,-.04],radius:.028,side:1},
  deck:{half:[1.826,2.251,.489],jack:[-.94,2.676,-.08],radius:.049,side:-1}
};

function widthOf(half,e,i){
  return half[0]*Math.abs(e[i])+half[1]*Math.abs(e[i+4])+half[2]*Math.abs(e[i+8]);
}

export function restHeight(profile,matrix){
  const e=matrix.elements;
  if(!profile.jack)return jacketTop+.035+widthOf(profile.half,e,2);
  const [x,y,z]=profile.jack;
  const plug=-e[2]*x-e[6]*y-e[10]*z+profile.radius*2.4;
  const shell=widthOf(profile.half,e,2);
  return jacketTop+.035+Math.max(shell,plug);
}

// An attached lead has a world-space tail. It is not a piece of the
// rotating case. Leave the jack along its local axis, arch above the
// enclosure, then settle outside its swept left or right edge.
export function leadPath(profile,matrix){
  const e=matrix.elements,{jack:[x,y,z],side,half,radius}=profile;
  const at=i=>e[i]*x+e[i+4]*y+e[i+8]*z+e[i+12];
  const px=at(0),py=at(1),pz=at(2),s=Math.hypot(e[0],e[1],e[2]);
  const h=widthOf(half,e,1),w=widthOf(half,e,0);
  const crest=Math.max(py+.37*s,h+e[13]+.49*s);
  const X=dx=>e[12]+side*(w+dx*s),Y=dy=>e[13]+dy*s;
  const plane=jacketTop+(radius+.055)*s;
  const end=Y(1.813),sag=crest+.19*s-(py+end)/2;
  const arc=[];
  for(let i=0;i<=8;i++){
    const t=Math.PI*i/8,u=.5-.5*Math.cos(t);
    arc.push([px+(X(.717)-px)*u+.19*e[4]*Math.sin(t),
      py+(end-py)*u+sag*Math.sin(t),
      pz+(plane+.064*s-pz)*u*u+.192*e[6]*Math.sin(t)]);
  }
  return [
    ...arc,
    [X(.411),Y(.83),plane],
    [X(.36),Y(.063),plane],
    [X(.581),Y(-1.52),plane],
    [X(.99),Y(-2.303),plane],
    [X(2.03),Y(-2.56),plane],
    [X(3.796),Y(-2.185),plane],
    [X(7.83),Y(-2.015),plane],
    [X(24),Y(-4.03),plane],
  ];
}

// Project the rotated housing against the usable area between the top
// navigation and listening controls. Keep the optical centre fixed even
// while raising a player onto its edge. The lead is allowed to leave frame.
export function placePortable(group,type,scale,at,height,aspect,narrow,wallpaper){
  const profile=hardware[type],e=group.matrix.elements;
  group.scale.setScalar(1);group.updateMatrix();
  const base=jacketTop+.035,lift=restHeight(profile,group.matrix)-base;
  const [hx,hy,hz]=profile.half;
  const top=wallpaper?(narrow?.796:.945):narrow?.786:.778,below=wallpaper?(narrow?.038:.93):narrow?.044:.518;
  let allowed=scale;
  function clip(max,center,extent){
    if(extent<=0)return;
    allowed=Math.min(allowed,(9-base)*(max-center/3)/(3*extent+(max-center/3)*lift));
  }
  // Include perspective of the nearest individual corner, without a
  // bounding sphere that makes the front face unnecessarily small.
  for(let i=0;i<8;i++){
    const x=i&1?hx:-hx,y=i&2?hy:-hy,z=i&4?hz:-hz;
    const rx=e[0]*x+e[4]*y+e[8]*z,ry=e[1]*x+e[5]*y+e[9]*z,rz=e[2]*x+e[6]*y+e[10]*z;
    clip(top,height,ry+top*rz/3);
    clip(below,-height,-ry+below*rz/3);
    clip(.942*aspect,at,rx+.942*aspect*rz/3);
    clip(.942*aspect,-at,-rx+.942*aspect*rz/3);
  }
  const z=base+lift*allowed;
  group.scale.setScalar(allowed);group.position.set(at*(1-z/9),height*(1-z/9),z);
  group.updateMatrixWorld(true);
}

const pivotX=1.82,pivotY=1.51;
const stylusX=-.34-.157*Math.sin(.55),stylusY=-1.87-.157*Math.cos(.55);
const sweep=Math.hypot(stylusX,stylusY),offset=Math.hypot(pivotX,pivotY);
const zero=Math.atan2(pivotY,pivotX)-Math.atan2(stylusY,stylusX);
export const tonearm={pivotX,pivotY,stylusX,stylusY,rest:.311,disc:.081};
export function groove(progress){
  const radius=1.801-1.036*Math.min(1,Math.max(0,Number(progress)||0));
  return zero-Math.acos((radius*radius-offset*offset-sweep*sweep)/(2*offset*sweep));
}

export function cue(tone,playing,progress,step,still){
  const target=playing?groove(progress):tonearm.rest;
  const gap=Math.abs(target-tone.angle);
  if(still){tone.angle=target;tone.raise=playing?0:1;return;}
  // Lift, move, lower. A discontinuous seek gets the same treatment as
  // taking the arm out of its rest. Continuous tracking stays in the groove.
  if(gap>.025||!playing)tone.travelling=true;
  if(tone.travelling){
    tone.raise=Math.min(1,tone.raise+step*6.3);
    if(tone.raise===1){
      tone.angle+=Math.sign(target-tone.angle)*Math.min(gap,step*1.46);
      if(tone.angle===target&&playing)tone.travelling=false;
    }
  }else{
    tone.angle=target;tone.raise=Math.max(0,tone.raise-step*5.15);
  }
}
