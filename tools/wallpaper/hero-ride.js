import * as T from './vendor/three.module.js';
import {scale,table,ease,riding} from './hero-marks.js';
import {tricks} from './hero-tricks.js';

const tau=Math.PI*2,halfPi=tau*.25;
const point=()=>new T.Vector3(),rot=()=>new T.Quaternion();
const axis=new T.Vector3(0,1,0);
const sides=['Left','Right'];
const ramp=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));

// A wheel is 53 mm across. Its axle is 59.9 mm below the deck origin.
// Evaluate contact in the board frame, accounting for pitched noses and
// the inside edges of the wheels. The board never changes physical size.
const height=.0599+.0265;
function support(x,y,z){
  const a=Math.abs(x),b=Math.abs(z);
  const tread=.09785*a+.2159*b-.0599*y+.0265*Math.hypot(y,b);
  const wing=.075*a+.398*b+(y>0?.045:.034)*y;
  return Math.max(tread,wing,.102*a+.286*b+(y>0?.018:-.006)*y);
}
function coast(k){
  // Equal acceleration and braking intervals, steady speed over the pop.
  const f=clamp(k,0,1),r=.23;
  return (f<r?.5*f*f/r:f>1-r?1-r-.5*(1-f)*(1-f)/r:f-.5*r)/(1-r);
}
export const rideTime=3.74;
export function rider(board,track,rig,body,facing,grip){
  const source=riding(track);
  if(!board||!source)return;
  const captures=new Map();
  for(const id of Object.keys(tricks)){
    const clip=riding(board.clips?.[id]);
    if(clip)captures.set(id,clip);
  }
  const up=point(),arm=point(),pole=point(),foot=point(),knee=point();
  const hand=point(),a=point(),direction=point(),local=point();
  const spin=rot(),delta=rot(),base=rot(),tilt=rot(),euler=new T.Euler(0,0,0,'YXZ');
  const anchor=point(),saved=rot();
  let station=0,moving=false,rolling=0,wheel=0,directionX=1;
  board.scale.setScalar(scale);
  function position(p,x){
    return p.x+.04+(p.run-.08)*x;
  }
  function park(p){
    if(!p)return;
    board.visible=true;
    board.position.set(position(p,station),table+scale*height,p.z);
    if(!moving)board.quaternion.setFromAxisAngle(axis,halfPi);
  }
  function begin(p,show){
    if(moving){station=directionX===1?1:0;moving=false;}
    directionX=station===0?1:-1;
    wheel=rolling;
    park(p);
    anchor.copy(board.position);saved.copy(board.quaternion);
    return {x:anchor.x,z:anchor.z-(show?.037:0)};
  }
  function show(p,t,span){
    const lift=ramp(t,.36,1.33,span-1.41,span-.32);
    const reach=ramp(t,.03,.38,span-.35,span-.01);
    const bend=ramp(t,.06,.46,.55,1.36)+ramp(t,span-1.35,span-.5,span-.41,span-.05);
    const drift=lift*Math.sin(t*1.76);
    const yaw=.086*Math.sin(t*.972)*lift;
    const roll=.063*drift+.025*Math.sin(t*3.17)*lift;
    board.visible=true;
    // Pick up and replace at the same spot. The underside tilts toward
    // the viewer and the catch is on the rails, clear of the trucks.
    board.position.copy(anchor);
    board.position.y+=scale*(lift*(1.17+.033*drift)+.044*bend);
    board.position.z-=scale*.039*lift;
    base.setFromEuler(euler.set(-halfPi+.237+.124*drift,yaw,-halfPi+roll,'ZYX'));
    board.quaternion.slerpQuaternions(saved,base,lift);
    body.set(p.x,table+scale*(.903-.414*bend),p.z);
    facing.identity();
    rig.tilt('Spine',.54*bend+.036,-yaw*.6,-roll*.54);
    rig.tilt('Head',.61*bend+.11*lift-.185*lift*ease(t,1.78,2.56),.134*drift,.072*drift);
    for(let i=0;i<2;i++){
      const s=i?-1:1,side=sides[i];
      rig.reach(side,true,foot.set(.176*s,.118-(body.y-table)/scale,-.058*s),knee.set(.23*s,-.35,.77),1,1);
      local.set(.043,0,.303*s).applyQuaternion(board.quaternion);
      hand.copy(board.position).sub(body).multiplyScalar(1/scale).add(local);
      a.copy(hand);hand.x+=.064*s;hand.y+=.031;hand.z-=.046;
      rig.reach(side,false,hand,pole.set(s*.48,.23,-.14),reach,.21);
      rig.alignBone(rig.get(side+'Hand'),rig.get(side+'HandMiddle1'),a,reach);
      grip(side,s,.66*reach);
    }
  }
  function ride(name,p,t){
    moving=true;
    const [turn,roll,bodyTurn]=tricks[name];
    const clip=captures.get(name);
    const frame=clamp(42+(t-rideTime*.5)*31,0,87);
    const sample=(clip||source)(frame/60);
    const lift=ramp(frame,14,23,57,66),motion=ramp(frame,3,16,68,83);
    const push=ramp(frame,1,13,15,23),catching=ramp(frame,56,65,67,82);
    const portion=coast(t/rideTime),distance=directionX*(p.run-.08)*portion;
    const x=anchor.x+distance,z=anchor.z-.32*scale*motion*sample[0];
    const from=directionX>0?0:Math.PI;
    const spinAmount=ease(frame,14,65),flick=ease(frame,22,56);
    const turnY=turn*tau*spinAmount;
    // The captured deck attitude is independent of the rider. Reconcile
    // the approach and exit to level rolling without unwinding the spin.
    base.setFromAxisAngle(axis,halfPi+from);
    const pop=-.386*ramp(frame,14,21,22,37)+.081*ramp(frame,37,44,46,58);
    delta.setFromEuler(euler.set(pop,turnY,roll*tau*flick,'YXZ'));
    if(clip||name==='tre'){
      tilt.fromArray(sample,3).normalize();
      delta.slerp(tilt,ramp(frame,9,17,58,68));
    }
    board.visible=true;
    board.quaternion.copy(base).multiply(delta);
    up.copy(axis).applyQuaternion(spin.copy(board.quaternion).invert());
    const ground=support(-up.x,-up.y,-up.z);
    const top=support(up.x,up.y,up.z);
    const jump=Math.max(0,sample[1])*motion;
    const level=Math.max(ground,height+jump);
    board.position.set(x,table+level*scale,z);
    // Keep last wheel speed through flight and decelerate on the roll-out.
    rolling=wheel+Math.abs(distance)/scale;
    board.roll(rolling);
    const riderTurn=bodyTurn*tau*ease(frame,10,66);
    const yaw=from+riderTurn;
    facing.setFromAxisAngle(axis,yaw);
    const twist=bodyTurn===0?.23*lift:clamp((turnY-riderTurn)*.37,-.37,.37);
    const hip=.88-.187*push-.157*catching-.108*lift+motion*clamp(sample[8]-.924,-.064,.064);
    const weight=.027*Math.sin(t*2.48)*motion+.046*(catching-push);
    body.set(weight,hip,-.053+.028*push).multiplyScalar(scale).applyQuaternion(facing).add(board.position);
    rig.tilt('Spine',.084+.29*push+.202*catching+.055*lift,.13+twist,.102*motion);
    rig.tilt('Head',.029+.241*motion-.119*catching,.63-.39*lift,-.051);
    const localYaw=spin.copy(facing).invert().multiply(base);
    for(let i=0;i<2;i++){
      const s=i?-1:1,side=sides[i],j=16+i*6;
      const ref=pointAt(sample,j,direction).applyQuaternion(localYaw);
      // Plant over the bolts on approach and catch. Release the soles
      // above the rotating envelope only while the deck is airborne.
      const sx=i?-.233:.17;
      const heightAbove=.121+motion*Math.max(0,top-.005)+.051*lift+
        lift*clamp(sample[j+1]-.235,0,.081);
      foot.set(sx-weight+lift*clamp((ref.x-sx)*.54,-.118,.118),heightAbove-hip,
        -.024+.024*s+.053*lift*roll*s+lift*clamp(ref.z*.39,-.085,.085));
      knee.set(s*.216,-.32,.66);
      pointAt(sample,j-3,direction).applyQuaternion(localYaw);
      knee.x+=clamp(direction.x,-.25,.25)*motion*.42;
      rig.reach(side,true,foot,knee,1,1);
      rig.tilt(side+'Foot',lift*(i?.103:-.123),-.092*s+.19*lift*s,.052*lift*s);
      pointAt(sample,28+i*6,direction).sub(a.fromArray(sample,7)).applyQuaternion(localYaw);
      arm.set(s*(.364+.224*motion),.056+.378*lift+.18*catching,.163);
      arm.lerp(direction,motion*.66);
      arm.x=s*clamp(s*arm.x,.271,.79);arm.y=clamp(arm.y,-.17,.83);
      arm.z=clamp(arm.z,-.35,.541);
      pointAt(sample,25+i*6,direction).sub(a.fromArray(sample,7)).applyQuaternion(localYaw);
      pole.set(s*.59,.089,-.16).lerp(direction,motion*.36);
      rig.reach(side,false,arm,pole,1,.29);
      grip(side,s,.126);
    }
    if(t>=rideTime){
      station=directionX===1?1:0;
      moving=false;
    }
  }
  function pointAt(s,i,out){return out.fromArray(s,i);}
  return {ride,show,park,begin};
}
