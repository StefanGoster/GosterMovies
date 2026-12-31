// Eye at (0,0,3), with one unit measuring half the screen height at z=0.
// The opening and its vanishing point never follow the pointer.
export const floor=-.786,ceiling=.885,back=-1.23,lip=.302;
export const project=(value,z)=>value*3/(3-z);
export function joinery(aspect){
  const tall=aspect<1;
  const width=aspect*.884;
  const face=3/(3-back);
  const opening=tall?-width+.058:width*.064;
  return {width,tall,face,opening,windowRight:width-(tall?.05:.116),rear:back,plane:lip};
}
// A real support under the selected device. Rotate around its centre of
// mass and solve for the lowest corner to keep the body out of the shelf.
export function playerPose(type,aspect,turn=0,hover=0){
  const tall=aspect<1;
  const dims=type==='classic'?[1.217,2.047,.261]:type==='deck'?[1.826,2.251,.489]:[2.388,2.241,.553];
  const [w,h,d]=dims;
  const rx=tall?-.022:.074;
  const ry=tall?turn:-.205+turn;
  const width=tall?Math.min(1.45*aspect,.864):Math.min(aspect*.412,.858);
  const depth=tall?-.038:-.422;
  const pivot=tall?.094:floor+.062;
  const sy=h*Math.cos(rx)+d*Math.abs(Math.sin(rx));
  const allowed=tall?(type==='vinyl'?.688:.598):(type==='classic'?1.183:type==='vinyl'?.91:1.064);
  const size=Math.min(allowed/(2*h),width/(2*Math.hypot(w,d)));
  const base=tall?pivot-.009:pivot;
  const z=depth+hover*(tall?.063:.152);
  return {rx,ry,size,z,x:tall?0:aspect*.567,y:base+sy*size+hover*(tall?.013:.064),
    base,width:w*size*2,depth,half:h*size};
}
// The dock in render.py has a .385-wide adapter with its top at -.263.
// This fixes the face at the physical tilt of the dock. No mouse parallax
// or floating power lead. The wheel remains a real input surface.
export function dockedPose(aspect){
  const rx=-.105,depth=-.042,size=Math.min(.151,aspect*.283);
  return {rx,ry:0,x:0,y:0,z:depth+.033,size,base:-.263};
}

// Stable slots on the front shelf. Perspective and translation account
// for the scale change at the glass. No billboard is scaled on hover.
export function objectPose(i,aspect,hover=0,select=0){
  const tall=aspect<1;
  const u=tall?[.22,.50,.78]:[.197,.371,.54];
  const depth=tall?-.095:-.215;
  const z=depth+hover*(tall?.166:.235)+select*(tall?.113:.148);
  const span=tall?[.397,.427,.448]:[.262,.292,.311];
  const max=tall?[.247,.245,.252]:[.526,.547,.595];
  const width=Math.min(aspect*span[i],max[i]);
  const x=(u[i]*2-1)*aspect*(1-depth/3);
  const tilt=i===0?.162:i===1?-.065:-.167;
  return {x,z,width,base:floor+hover*(tall?.048:.109)+select*(tall?.169:.325),
    yaw:tilt+hover*(i===1?-.126:.201)+select*.36,
    pitch:i===0?-.049:i===1?-.287:-.022,roll:0,
    centre:u[i]};
}

// Short, staggered motions leave enough quiet time to park the display.
// Once a minute all three controls catch the same longer sweep of light.
export function activity(time,quiet){
  if(quiet)return [0,0,0];
  const t=(time+7)%60,slot=Math.floor(t/10),part=t%10;
  return [0,1,2].map(i=>{
    if(slot!==5&&i!==slot%3)return 0;
    const v=slot===5?(part-i*.56)/4.08:part/2.87;
    return v>0&&v<1?Math.sin(Math.PI*v)**2:0;
  });
}
