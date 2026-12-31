// Distances are in half screen-heights at z=0. The camera has a 1:3
// half-angle. The cases travel together, so even a full turn stays inside
// the space between two centres.
export function casePosition(delta,aspect,landscape=false){
  const narrow=aspect<1;
  const h=Math.min(narrow?.77:.943,aspect*(landscape?.68:1.46));
  const w=landscape?1.73*h:h*.694;
  const depth=h*.082;
  const tilt=Math.min(1,Math.abs(delta));
  const bend=tilt*tilt*(3-2*tilt);
  const floor=narrow?-.27:-.302;
  const centre=narrow?.122:.166;
  return {x:delta*h*(landscape?1.86:.777),y:landscape?centre:floor+h/2,
    z:-h*(bend*.42+Math.abs(delta)*.103),height:h,width:w,depth,
    angle:-Math.sign(delta)*bend*.80};
}
export const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
export const smooth=n=>n*n*(3-2*n);
// Entry is a lift followed by a small catch. Neighbouring cases travel on
// their own side of the centre line instead of all spawning in one slot.
export function caseTravel(offset,aspect,progress,centre,reader=1){
  const position=casePosition(offset,aspect);
  const h=position.height;
  const t=smooth(clamp((progress-(centre?.12:.238))/(centre?.88:.762),0,1));
  const away=1-t;
  // First clear the front lip (z=.896), then set the case down. Avoid
  // the diagonal shortcut that would send its base through the wood.
  const rise=smooth(clamp((progress-.12)/.536,0,1));
  const slide=smooth(clamp((progress-.656)/.344,0,1));
  const arc=Math.sin((centre?rise:t)*Math.PI);
  const yaw=centre?-.54*(1-rise):Math.sign(offset)*.44*away;
  const lift=centre?.016*(1-slide):.021*arc;
  const floor=position.y-h*.5;
  return {x:position.x+(centre?0:Math.sign(offset)*away*(aspect+.52)),
    y:floor+h*.505*reader+lift-(centre?1.53*(1-rise):0),
    z:position.z+(centre?.978*(1-slide)+.359*(1-rise):-.65*away),
    height:h*reader,angle:position.angle+yaw,lean:centre?-.238*arc:0,bank:centre?.062*arc:0,
    opacity:centre?t:t*t};
}
export function railSelection(index,length){return clamp(Math.round(index),0,Math.max(0,length-1));}
export function viewportPoint(rect,w,h){
  return {x:(2*rect.left+rect.width-w)/h,y:(h-rect.top*2-rect.height)/h,
    height:Math.min(rect.height*1.82/h,rect.width*2.35/h)};
}
