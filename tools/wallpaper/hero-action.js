import * as T from './vendor/three.module.js';
import {props} from './hero-props.js';
import {scale,table,ease,marks,sequence} from './hero-marks.js';
import {onBoard,wheelsUp} from './hero-tricks.js';
import {rider,rideTime} from './hero-ride.js';

const v=()=>new T.Vector3(),q=()=>new T.Quaternion(),pi=Math.PI;
const wrap=(x,p)=>x-p*Math.floor(x/p);
const mix=(a,b,u)=>a+(b-a)*u;
const envelope=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const ring=(t,w)=>.5-.5*Math.cos(t*w);
const angles=new T.Euler(0,0,0,'YXZ');
const runners=['Left','Right'];
export function perform(scene,character,track,lighting,room,board){
  const {rig,face,root}=character;
  const gear=props(scene,lighting,room,board);
  scene.add(root);root.scale.setScalar(scale);
  const prev=q(),facing=q(),flip=q(),temp=q(),seat=q(),zero=q();
  const body=v(),target=v(),knee=v(),elbow=v(),hand=v(),contact=v(),point=v();
  const mouth=v(),original=v(),coverA=v(),coverB=v(),offset=v(),focal=v(),follow=v();
  const prior=rig.skeleton.bones.map(()=>q());
  let stage=-1,clock=0,age=0,duration=0,hop=0,last='',plan,where,key='',next;
  let flipOn=false,landed=false;
  const skate=rider(board,track,rig,body,facing,grip);
  const held=v(),direction=v(),floor=scale*.913;
  const abs=x=>Math.abs(x);
  const set=(w,x,y,z)=>w.setFromEuler(angles.set(x,y,z,'YXZ'));
  const world=(position,to)=>to.copy(position).multiplyScalar(scale).applyQuaternion(facing).add(body);
  function sides(i){return i===0?1:-1;}
  function grip(side,s,u){
    if(u<.006)return;
    for(const digit of ['Index','Middle','Ring','Pinky']){
      const bend=digit==='Index'?.41:digit==='Pinky'?.82:.64;
      for(let n=1;n<4;n++)rig.rotate(side+'Hand'+digit+n,0,0,s*u*bend);
    }
  }
  function directionFor(p,x,z){return Math.atan2(x-p.x,z-p.z);}
  function start(item,span){
    let name=item;
    if(name==='fish'&&!plan.fish||wheelsUp(name)&&(!skate||!plan.board)||name==='push'&&!plan.mat)name='hop';
    const p=wheelsUp(name)?skate.begin(plan.board,name==='display'):({fish:plan.fish,stand:plan.stand,push:plan.mat,hop:plan.hop,dvd:plan.stand})[name];
    where=p||plan.stand;
    flipOn=name==='hop';
    const sameSeat=(name==='seat'||name==='smoke')&&(key==='seat'||key==='smoke');
    const first=key==='';
    hop=first||sameSeat?0:flipOn?1.27:.988;
    duration=(onBoard(name)?rideTime+.29:span)+hop;
    original.copy(root.position);prev.copy(root.quaternion);
    for(const [i,b] of rig.skeleton.bones.entries())prior[i].copy(b.quaternion);
    age=0;key=name;landed=!hop;
  }
  function upper(time,look){
    const f=.045*Math.sin(time*1.82),g=.11*Math.sin(time*.814);
    const glance=envelope(wrap(time,8.46),1.03,1.6,2.7,3.22);
    rig.tilt('Spine2',-.029+f*.32,g*.28,-f*.22);
    rig.tilt('Head',-.032+.04*Math.cos(time*1.2)+look,-.37*glance+g,-f);
  }
  function perch(camera,t){
    const moving=abs(camera.position.y-table);
    seat.copy(camera.quaternion);
    body.set(.047,.086,-.015).applyQuaternion(seat).add(camera.position);
    body.y+=.0006*Math.sin(t*2.09);
    set(facing,.008,.691,.012);facing.premultiply(seat);
    rig.tilt('Spine',.118+.24*ease(moving,.01,.25),-.04,-.05);
    for(let i=0;i<2;i++){
      const s=sides(i),side=runners[i],phase=i*pi+t*2.52;
      const swing=.052*Math.sin(phase)*(.6+.4*Math.sin(t*.66));
      rig.reach(side,true,target.set(.174*s,-.415+swing,.449+.122*s+.071*Math.sin(phase)),
        knee.set(.212*s,.19,.61),1,.87);
      rig.tilt(side+'Foot',.36+.18*Math.sin(phase),s*.13,0);
      const arm=rig.point(side+'Leg',hand);
      arm.x+=.057*s;arm.y+=.112;arm.z-=.091;
      rig.reach(side,false,arm,elbow.set(s*.59,.184,-.126),1,.42);
      grip(side,s,.14);
    }
  }
  function standing(p,yaw,amount=1){
    body.set(p.x,table+floor,p.z);
    set(facing,0,yaw,0);
    if(amount>0)for(let i=0;i<2;i++){
      const s=sides(i);
      rig.reach(runners[i],true,target.set(i===0?.131:-.172,-.793,i===0?-.107:.042),
        knee.set(s*.176,-.43,.77),amount,1);
    }
  }
  function catchBean(p,tea,t,amount){
    const a=directionFor(p,tea.position.x,tea.position.z);
    const wave=envelope(wrap(t,7.6),3.36,4.13,5.82,6.97);
    const dip=envelope(wrap(t,7.6),2.3,3.38,3.59,4.25);
    const admire=envelope(wrap(t,7.6),4.21,4.8,5.3,6.15);
    standing(p,a-.217*Math.sign(a));
    rig.tilt('Spine',.126+.14*dip-.125*wave,0,.017);
    rig.tilt('Head',.42+.083*Math.sin(2.01*t)-.27*wave,-.19+admire*(a>0?-1.:1.),.039);
    // Solve wrists from two separate points on the handle. The palms
    // stay around the same shaft while the lure rises out of the coffee.
    world(held.set(.018,.261+.165*wave-.071*dip,.396+.032*wave),hand);
    point.copy(tea.position);point.y+=.0601;
    point.x+=.008*Math.cos(t*2.71);point.z+=.008*Math.sin(t*2.71);
    direction.copy(gear.fishing(hand,point,wave,t,amount)).applyQuaternion(temp.copy(facing).invert());
    for(let i=0;i<2;i++){
      const s=sides(i),side=runners[i];
      contact.copy(held).addScaledVector(direction,i?-.067:.068);
      target.copy(contact).add(offset.set(.064*s,.014,-.053));
      rig.reach(side,false,target,elbow.set(.463*s,.144,-.025),1,.15);
      rig.alignBone(rig.get(side+'Hand'),rig.get(side+'HandMiddle1'),contact,1);
      grip(side,s,.79);
    }
  }
  const knuckle=v(),between=v(),across=v(),along=v(),normal=v(),rollAxis=v();
  const frame=new T.Matrix4(),basis=q(),desired=q(),right=q(),rollAngle=q();
  const lip=character.meshes.size===1?.139:.1167;
  function fingers(){
    const a=rig.point('RightHandIndex2',knuckle);
    const b=rig.point('RightHandMiddle2',between);
    across.subVectors(a,b).normalize();
    between.lerp(a,.5);
    return between;
  }
  function lightUp(t,u){
    const b=wrap(t,8.15),drag=envelope(b,1.23,2.19,3.28,4.53),breath=envelope(b,3.65,4.18,4.74,5.86);
    const pinch=rig.get('RightHand');
    rig.tilt('Head',.052*drag,.064*drag,-.046*drag);
    // Lip coordinates are in the head's actual bind basis for each
    // outfit. Solve the grip between two knuckles after all head motion.
    mouth.set(-.007,lip,-.002).applyMatrix4(rig.get('Head').matrixWorld);
    set(rollAngle,-.21+.419*drag,-.492+.205*drag,-.184*(1-drag));
    rollAxis.set(0,0,1).applyQuaternion(rollAngle);
    contact.set(-.273,.168+.027*Math.cos(t*1.57),.317).lerp(mouth,drag);
    contact.addScaledVector(rollAxis,.061);
    // The fingers cross the barrel. Their gap stays perpendicular to
    // it, instead of interpolating a floating cigar toward the face.
    for(const [finger,bend] of [['Pinky',.81],['Ring',.69],['Middle',.23],['Index',.16]]){
      for(let k=1;k<=3;k++)rig.rotate('RightHand'+finger+k,0,0,-bend);
    }
    rig.refresh();
    const wrist=rig.point('RightHand',hand);
    fingers();
    along.subVectors(between,wrist).normalize();normal.crossVectors(along,across).normalize();
    across.crossVectors(normal,along);
    basis.setFromRotationMatrix(frame.makeBasis(along,across,normal)).invert();
    along.set(.94,.19+.23*drag,.014).applyQuaternion(rollAngle);
    along.addScaledVector(rollAxis,-along.dot(rollAxis)).normalize();
    across.crossVectors(rollAxis,along);
    desired.setFromRotationMatrix(frame.makeBasis(along,across,rollAxis)).multiply(basis);
    right.setFromRotationMatrix(pinch.matrixWorld).premultiply(desired);
    target.subVectors(between,wrist).applyQuaternion(desired).negate().add(contact);
    rig.reach('Right',false,target,elbow.set(-.453,.166,.123),1,0);
    pinch.quaternion.setFromRotationMatrix(pinch.parent.matrixWorld).invert().multiply(right);
    pinch.updateMatrixWorld(true);
    point.copy(fingers()).addScaledVector(rollAxis,-.061);
    world(point,point);world(mouth,mouth);
    gear.ember(point,mouth,rollAngle.premultiply(facing),drag,breath,t,u);
    face[4]=breath*.948+drag*.74;
  }
  function presses(p,t){
    const easing=envelope(t,.06,1.36,9.,10.5);
    const pump=ease(t,1.36,2.04)*(1-ease(t,8.26,9.03))*ring(t-1.36,4.69);
    const pitch=(1.298+.181*pump)*easing;
    const height=mix(.913,.441-.199*pump,easing);
    const planYaw=-1.324;
    standing(p,planYaw*easing+.23*(1-easing),1-easing);
    body.y=table+scale*height;
    const stride=.131*easing;
    body.x+=stride*.12;
    set(facing,pitch,planYaw*easing+.23*(1-easing),0);
    const local=set(temp,-pitch,0,0);
    rig.tilt('Head',-.51*easing,0,0);
    const base=rig.point('Spine2',point).applyQuaternion(set(flip,pitch,0,0));
    const reachZ=.58;
    for(let i=0;i<2;i++){
      const s=sides(i),side=runners[i];
      const y=.131;
      const rear=-Math.sqrt(Math.max(.02,.804**2-(height-y)**2));
      rig.reach(side,true,target.set(.117*s,y-height,rear).applyQuaternion(local),
        knee.set(.128*s,-height,-.411).applyQuaternion(local),easing,1);
      rig.reach(side,false,hand.set(.276*s,.082-height,reachZ).applyQuaternion(local),
        elbow.set(.49*s,.41-height,base.z-.115).applyQuaternion(local),easing,.62);
      rig.tilt(side+'Hand',-.73*easing,0,.163*s*easing);
      rig.tilt(side+'Foot',-.277*easing,0,0);
    }
  }
  function showCover(p,t,u){
    standing(p,-.216);
    const open=ease(t,.03,.51);
    const angle=.083*Math.sin(t*2.4);
    const h=.224+.022*Math.sin(t*2.7);
    for(let i=0;i<2;i++){
      const s=sides(i),side=runners[i];
      rig.reach(side,false,target.set(.208*s,h+.044*angle,.287+.025*s),
        elbow.set(s*.449,.137,-.16),open,.41);
      grip(side,s,.27);
    }
    rig.refresh();
    world(rig.point('LeftHand',held),coverA);world(rig.point('RightHand',held),coverB);
    coverA.z+=.003;coverB.z+=.003;
    gear.present(coverA,coverB,temp.copy(facing).multiply(set(zero,-.15,angle,.02)),open*u);
    rig.tilt('Head',.18*(.89+.66*Math.sin(t*2.4)),.196,-.037);
  }
  function leap(progress,stunt){
    if(progress>=1)return;
    // Take-off uses the last planted pose. Ease through a crouch, then
    // use a ballistic arc with a soft two-stage landing. Never splice a
    // partial somersault into ordinary trips across the desk.
    const f=Math.max(0,Math.min(1,(progress-.148)/.66));
    const flight=ease(f),air=4*f*(1-f);
    const dist=Math.hypot(body.x-original.x,body.z-original.z);
    const h=.054+Math.min(.091,dist*.24)+.46*Math.abs(body.y-original.y)+(stunt?.074:0);
    const rise=envelope(progress,.006,.112,.119,.192);
    const sink=envelope(progress,.777,.854,.875,1.);
    const turn=directionFor(original,body.x,body.z);
    const tuck=envelope(f,.014,.34,.64,.988);
    const priorWeight=1-ease(progress,.107,.76);
    body.lerpVectors(original,body,flight);
    body.y+=air*h-.005*rise-.006*sink;
    temp.slerpQuaternions(prev,facing,flight);
    facing.slerpQuaternions(temp,set(flip,0,turn,0),tuck*.86);
    if(stunt)facing.multiply(set(flip,-2*pi*ease(f,.084,.88),0,0));
    for(const [i,b] of rig.skeleton.bones.entries())b.quaternion.slerp(prior[i],priorWeight);
    rig.refresh();
    if(tuck>.00001){
      rig.tilt('Spine',(.15+.22*stunt)*tuck,0,0);
      rig.tilt('Head',(.033+.17*stunt)*tuck,0,0);
      for(let i=0;i<2;i++){
        const sign=sides(i);
        rig.reach(runners[i],true,target.set(.165*sign,-.56+.159*stunt,.25*sign-.123),
          knee.set(sign*.248,-.039,.78),tuck,1);
        rig.reach(runners[i],false,hand.set(.338*sign,.522-.518*stunt,-.31*sign+.22*stunt),
          elbow.set(sign*.588,.131,-.14),tuck,.37);
      }
    }
    if(sink>0||rise>0){
      rig.tilt('Spine',.158*rise+.123*sink,0,0);
      for(const side of runners){
        const leg=rig.point(side+'Leg',knee),at=rig.point(side+'Foot',target);
        at.y+=.061*rise+.073*sink;
        leg.z+=.079;
        rig.reach(side,true,at,leg,1,1);
      }
    }
  }
  let sleep=0;
  function tick(dt,d,glass,tea,{talk=0,still=false,smoke=true,drag,eye=false}={}){
    clock+=dt;
    const signature=d.camera.x+'|'+d.camera.z+'|'+d.cup.x+'|'+d.cup.z+'|'+d.ticket.x+'|'+d.ticket.z;
    const changed=signature!==last;
    if(changed&&!drag){
      plan=marks(d);last=signature;
      if(key&&key!=='seat'&&key!=='smoke')next='seat';
    }
    if(!plan)plan=marks(d);
    age+=dt;
    if(next&&key&&!drag&&!still&&age<duration){
      if(onBoard(key))duration=Math.min(duration,hop+rideTime+.015);
      else if(key==='display')duration=Math.min(duration,Math.max(hop+2.79,age+1.41));
    }
    const ready=next&&(!key||drag||still||age>=duration||
      !wheelsUp(key)&&landed&&age>=hop+.076);
    if((still||drag&&key!=='seat')&&key!=='seat'){key='';next=null;}
    if(!smoke&&next==='smoke')next='seat';
    if(!key||ready||age>=duration||!smoke&&key==='smoke'||still&&key!=='seat'){
      if(next&&!still){start(next,next==='dvd'?24:next==='push'?11:next==='display'?7:14);next=null;}
      else{
        stage=(stage+1)%sequence.length;
        if(!smoke&&sequence[stage][0]==='smoke')stage=(stage+1)%sequence.length;
        start(...(still||drag?sequence[0]:sequence[stage]));
      }
    }
    const t=Math.max(0,age-hop),entry=hop?ease(age-hop,0,.56):1;
    const amount=entry*(1-ease(age,duration-.52,duration-.06));
    const local=still?0:clock;
    rig.sample('idle',wrap(local*24,83));rig.refresh();
    face.fill(0);
    if(!still){
      const beat=wrap(local,9.39);
      face[0]=Math.max(envelope(beat,.99,1.045,1.072,1.168),envelope(beat,4.379,4.432,4.47,4.566),
        envelope(beat,4.626,4.666,4.7,4.81),envelope(beat,8.133,8.194,8.217,8.33));
      face[1]=talk;face[2]=eye?.65:.18*ring(clock,1.083);
      face[3]=talk*.4+.13*Math.max(0,Math.sin(clock*1.68));
      upper(local,eye?-.136:0);
    }
    gear.hide();
    if(!wheelsUp(key))skate?.park(plan.board);
    if(key==='seat'||key==='smoke'){
      perch(glass,local);
      if(key==='smoke')lightUp(t,amount);
    }else if(key==='fish')catchBean(where,tea,t,amount);
    else if(key==='push')presses(where,t);
    else if(key==='dvd')showCover(where,t,amount);
    else if(onBoard(key))skate.ride(key,plan.board,t);
    else if(key==='display')skate.show(where,t,duration-hop);
    else standing(where,key==='hop'?.53:-.232);
    if(hop&&age<hop&&!still)leap(age/hop,flipOn?1:0);
    landed=still||age>=hop;
    if(key!=='seat'&&key!=='smoke'&&landed&&eye)rig.tilt('Head',-.111,.103,0);
    rig.refresh();
    root.position.copy(body);root.quaternion.copy(facing);
    world(rig.point('Head',held),focal);
    // Track the hips during inversion so the lens clears both shoes.
    // The click target and the caption still follow the actual head.
    follow.copy(focal);
    if(!landed&&flipOn)follow.y=Math.max(follow.y,body.y+.044);
    sleep+=dt;
    const dirty=changed||!landed||sleep>1/24||talk>.01;
    if(dirty)sleep=0;
    return dirty;
  }
  return {tick,get mark(){return focal;},get follow(){return follow;},get name(){return key;},get air(){return !landed;},gear,
    do(name){if(wheelsUp(name)||['seat','stand','fish','hop','push','smoke','dvd'].includes(name))next=name;},
    dispose(){gear.dispose();character.dispose();}};
}
