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
  let attention=0,nod=0,speakingFor=0,handAway=0;
  let stage=-1,clock=0,age=0,duration=0,hop=0,last='',plan,where,key='',next;
  let flipOn=false,landed=false;
  const skate=rider(board,track,rig,body,facing,grip);
  const held=v(),direction=v(),floor=scale*.913;
  const abs=x=>Math.abs(x);
  const set=(w,x,y,z)=>w.setFromEuler(angles.set(x,y,z,'YXZ'));
  const world=(position,to)=>to.copy(position).multiplyScalar(scale).applyQuaternion(facing).add(body);
  function sides(i){return i===0?1:-1;}
  // The anatomical palm faces local +Y. The capture rig's fingers point
  // along -Z, so spinning their Z axes only twists a straight fingertip.
  const fingerPose=q(),jointPose=q(),wristInv=q(),fingerAngles=new T.Euler();
  const palmBasis=new Map();
  const digits=['Index','Middle','Ring','Pinky','Thumb'];
  const loose=[[.18,.42,.57],[.22,.53,.68],[.27,.61,.79],[.32,.66,.87]];
  const closed=[[1.5,3.06,4.05],[1.55,3.14,4.22],[1.6,3.1,4.17],[1.63,3.08,4.1]];
  const holding=[[.38,.62,.95],[.49,.84,1.14],[1.07,2.26,2.79],[1.19,2.54,3.21]];
  function poseHand(side,s,amount,kind,blend=1){
    if(blend<.0001)return;
    const base=side+'Hand',rootJoint=rig.get(base);
    const palm=wristInv.setFromRotationMatrix(rootJoint.matrixWorld);
    for(let i=0;i<5;i++){
      const id=base+digits[i];
      for(let j=0;j<3;j++){
        const bone=rig.get(id+(j+1));
        if(!palmBasis.has(bone)){
          // Preserve each digit's twist in the wrist frame.
          jointPose.setFromRotationMatrix(bone.matrixWorld).premultiply(temp.copy(palm).invert());
          palmBasis.set(bone,2*Math.atan2(jointPose.z,jointPose.w));
        }
        let bend,yaw;
        if(i===4){
          const wrap=kind==='hold'?.57:amount;
          bend=mix([.35,.28,.32][j],[.62,.69,.17][j],wrap);
          yaw=s*mix([.505,.296,.09][j],[.37,-.37,-1.41][j],wrap);
        }else{
          const pinch=kind==='hold';
          bend=pinch?holding[i][j]:mix(loose[i][j],closed[i][j],amount);
          yaw=s*(pinch?[.095,-.142,-.06,-.084][i]:[.058,.007,-.045,-.098][i])*(1-.86*amount);
        }
        fingerPose.setFromEuler(fingerAngles.set(bend,yaw,palmBasis.get(bone),'YXZ')).premultiply(palm);
        jointPose.setFromRotationMatrix(bone.parent.matrixWorld).invert().multiply(fingerPose);
        bone.quaternion.slerp(jointPose,blend);
        bone.updateMatrixWorld(false);
      }
    }
  }
  function grip(side,s,u){
    poseHand(side,s,u,'curve');
  }
  const palmFrame=new T.Matrix4(),ax=v(),ay=v(),az=v(),handQ=q();
  function aimWrist(side,along,palm,u=1){
    const b=rig.get(side+'Hand');
    az.copy(along).normalize().negate();
    ax.crossVectors(palm,az).normalize();ay.crossVectors(az,ax);
    handQ.setFromRotationMatrix(palmFrame.makeBasis(ax,ay,az));
    handQ.premultiply(jointPose.setFromRotationMatrix(b.parent.matrixWorld).invert());
    b.quaternion.slerp(handQ,u);b.updateMatrixWorld(true);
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
      // Wrist just behind the thigh, fingers crossing the high point.
      arm.x+=.056*s;arm.y+=.153;arm.z-=.142;
      rig.reach(side,false,arm,elbow.set(s*.457,.16,-.089),1,.42);
      aimWrist(side,along.set(-s*.177,-.245,.956),normal.set(-s*.43,-1,-.22));
      grip(side,s,.14);
    }
  }
  const restLook=v(),hipShift=v(),easeP=v();
  function standing(p,yaw,amount=1){
    const lean=.53+.29*Math.sin(clock*.819)+.16*Math.sin(clock*.437+.512);
    const shift=amount*(.066*lean-.011);
    const height=.902-amount*(.007+.008*lean-.0029*Math.cos(clock*1.84));
    body.set(p.x,table+scale*height,p.z);
    set(facing,0,yaw,0);
    body.add(hipShift.set(shift*scale,0,-.01*scale).applyQuaternion(facing));
    if(!amount)return;
    rig.tilt('Hips',.027*amount,-.082*amount,-.047*lean*amount);
    rig.tilt('Spine',.045*amount,.128*amount,.073*lean*amount);
    rig.tilt('Spine2',-.056*amount,-.028*amount,.021*amount);
    for(let i=0;i<2;i++){
      const s=sides(i),side=runners[i],f=.019*Math.cos(clock*1.51+i*1.31);
      rig.reach(side,true,target.set((i?.0:.025)+s*.142-shift,.109-height,i?.113:-.104),
        knee.set(s*.223,-.37,.6),amount,1);
      const foot=rig.get(side+'Foot');
      restLook.set(.30*s,-.43,1).normalize();
      easeP.copy(rig.point(side+'Foot',hand)).add(restLook);
      rig.alignBone(foot,rig.get(side+'ToeBase'),easeP,amount);
      rig.reach(side,false,hand.set(s*(.322+f),.024+f*.57,.067+f+i*.068),
        elbow.set(s*.426,.31,-.239),amount,.62);
      aimWrist(side,along.set(-.06*s,-1,.218+i*.19),normal.set(-s,.11,.17),amount);
      poseHand(side,s,.089+f,'curve',amount);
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
  const toe=v(),pin=v(),barrel=v(),sight=v(),smokeUp=v(),lipAnchor=v(),toHand=q();
  function fingers(){
    // A saddle between the middle phalanges, measured after flexion.
    const a=rig.point('RightHandIndex2',knuckle).lerp(rig.point('RightHandIndex3',pin),.69);
    const b=rig.point('RightHandMiddle2',between).lerp(rig.point('RightHandMiddle3',pin),.69);
    across.subVectors(a,b).normalize();
    between.lerp(a,.5);
    along.copy(between).sub(rig.point('RightHandMiddle1',pin)).normalize();
    normal.crossVectors(along,across).normalize();across.crossVectors(normal,along).normalize();
    return between;
  }
  function lightUp(t,u){
    const b=wrap(t,8.15),rise=envelope(b,.98,2.24,3.41,4.93);
    const drag=rise*(1-ease(handAway,0,1)),breath=envelope(b,3.64,4.18,4.94,6.35);
    const pinch=rig.get('RightHand');
    rig.tilt('Head',.088*drag+.018*u,-.072*drag,-.051*drag);
    mouth.set(-.006,.1117+.00255*drag+.0056*breath,.0006).applyMatrix4(rig.get('Head').matrixWorld);
    const sway=.031*Math.sin(t*1.43);
    rollAxis.set(-.792,.389+.075*Math.sin(t*1.68),.472).lerp(sight.set(-.375,-.217,.901),drag).normalize();
    // Move the wrist through a short arc, rather than dragging the object
    // independently from its grip. Its lit end always follows the fingers.
    contact.set(-.326+sway,.201+.021*Math.cos(t*1.53),.387).lerp(mouth,drag);
    contact.z+=.144*drag*(1-drag);
    contact.addScaledVector(rollAxis,.048);
    poseHand('Right',-1,0,'hold');
    const wrist=rig.point('RightHand',hand);
    fingers();
    basis.setFromRotationMatrix(frame.makeBasis(along,across,normal)).invert();
    along.set(.84,.40+.13*drag,.11);
    along.addScaledVector(rollAxis,-along.dot(rollAxis)).normalize();
    across.crossVectors(rollAxis,along).normalize();
    desired.setFromRotationMatrix(frame.makeBasis(along,across,rollAxis)).multiply(basis);
    right.setFromRotationMatrix(pinch.matrixWorld).premultiply(desired);
    target.subVectors(between,wrist).applyQuaternion(desired).negate().add(contact);
    rig.reach('Right',false,target,elbow.set(-.59,.125,.147),u,0);
    toHand.setFromRotationMatrix(pinch.parent.matrixWorld).invert().multiply(right);
    pinch.quaternion.slerp(toHand,u);
    pinch.updateMatrixWorld(true);
    point.copy(fingers()).addScaledVector(normal,-.048);
    rollAngle.setFromRotationMatrix(frame.makeBasis(along,across,normal)).premultiply(facing);
    world(point,point);world(mouth,mouth);
    gear.ember(point,mouth,rollAngle,drag,breath,t,u);
    face[4]=breath*.72+drag*.44;
  }
  // A small set of extremal vertices on the sole gives us the actual
  // contact height even when a shoe rolls from heel to toe.
  const soleSamples=[],surface=v(),deskUp=v();
  function sole(side){
    const mesh=character.meshes.get('trainers')||character.meshes.get('outsole_'+side[0]);
    if(!mesh)return;
    const pos=mesh.geometry.attributes.position,original=mesh.geometry.attributes.skinIndex;
    const foot=rig.skeleton.bones.indexOf(rig.get(side+'Foot'));
    const toe=rig.skeleton.bones.indexOf(rig.get(side+'ToeBase'));
    const ids=new Set();
    // Sample support directions only once per shoe in the reference pose.
    const best=new Float32Array(64).fill(-Infinity),keys=new Int32Array(64).fill(-1);
    const directions=Array.from({length:64},(_,j)=>{
      const h=2*(j+.5)/64-1,r=Math.sqrt(1-h*h);
      return new T.Vector3(r*Math.cos(j*2.4),h,r*Math.sin(j*2.4));
    });
    for(let i=0;i<pos.count;i++){
      if(original.getX(i)!==foot&&original.getX(i)!==toe)continue;
      surface.fromBufferAttribute(pos,i);
      for(let j=0;j<64;j++){
        const dot=surface.dot(directions[j]);
        if(dot>best[j]){best[j]=dot;keys[j]=i;}
      }
    }
    for(const id of keys)if(id>=0)ids.add(id);
    return {mesh,pos,ids};
  }
  const riseFix=q(),footGoal=v(),bendGoal=v();
  function plant(side,i,weight=1){
    if(weight<=0)return;
    const shell=soleSamples[i]||(soleSamples[i]=sole(side));
    if(!shell?.ids.size)return;
    deskUp.set(0,1,0).applyQuaternion(riseFix.copy(facing).invert());
    let depth=2;
    for(const id of shell.ids){
      shell.mesh.applyBoneTransform(id,surface.fromBufferAttribute(shell.pos,id));
      depth=Math.min(depth,surface.dot(deskUp));
    }
    const delta=(table-body.y)/scale-depth;
    if(Math.abs(delta)<.0004||Math.abs(delta)>.171)return;
    rig.point(side+'Foot',footGoal).addScaledVector(deskUp,delta);
    rig.point(side+'Leg',bendGoal);
    rig.reach(side,true,footGoal,bendGoal,weight,1);
  }
  const pushLocal=q();
  function presses(p,t){
    const easing=envelope(t,.03,1.83,8.71,10.48);
    const pump=ease(t,1.83,2.4)*(1-ease(t,7.99,8.71))*ring(t-1.83,4.15);
    const pitch=(1.292+.182*pump)*easing;
    const height=mix(.894,.422-.155*pump,easing);
    const yaw=-1.324;
    standing(p,mix(-.232,yaw,easing),1-easing);
    body.y=table+scale*height;
    const stride=.131*easing;
    body.x+=stride*.12;
    set(facing,pitch,mix(-.232,yaw,easing),0);
    const local=set(pushLocal,-pitch,0,0);
    rig.tilt('Head',-.42*easing,0,0);
    const base=rig.point('Spine2',point).applyQuaternion(set(flip,pitch,0,0));
    for(let i=0;i<2;i++){
      const s=sides(i),side=runners[i];
      const y=.229;
      const rear=-Math.sqrt(Math.max(.02,.806**2-(height-y)**2));
      rig.reach(side,true,target.set(.117*s,y-height,rear).applyQuaternion(local),
        knee.set(.128*s,-height,-.411).applyQuaternion(local),easing,1);
      rig.reach(side,false,hand.set(.268*s,.117-height,.579).applyQuaternion(local),
        elbow.set(.48*s,.35-height,base.z-.319).applyQuaternion(local),easing,.22);
      aimWrist(side,along.set(0,-1,0).applyQuaternion(local),normal.set(-s,0,0),easing);
      poseHand(side,s,1,'fist',ease(easing,.06,.77));
      rig.tilt(side+'Foot',-.295*easing,0,0);
      plant(side,i,ease(easing,.53,.99));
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
    // Hold a glance through pauses between words. Following the raw
    // mouth amplitude here makes the neck twitch once per syllable.
    attention=still?0:attention+((eye?1:0)-attention)*(1-Math.exp(-dt*(eye?7.8:2.8)));
    nod=still?0:nod+(talk-nod)*(1-Math.exp(-dt*5));
    speakingFor=talk>.018?.54:Math.max(0,speakingFor-dt);
    handAway=T.MathUtils.clamp(handAway+dt*(speakingFor?2.85:-1.2),0,1);
    const dart=wrap(local,8.46);
    const side=envelope(dart,.909,1.015,2.773,2.94);
    const near=envelope(dart,5.161,5.236,5.682,5.809);
    character.glance?.set((-.106*side+.049*near)*(1-attention)-.017*attention,
      -.053-.035*near-.017*nod+.028*attention);
    rig.sample('idle',wrap(local*24,83));rig.refresh();
    face.fill(0);
    if(!still){
      const beat=wrap(local,9.39);
      face[0]=Math.max(envelope(beat,.99,1.045,1.072,1.168),envelope(beat,4.379,4.432,4.47,4.566),
        envelope(beat,4.626,4.666,4.7,4.81),envelope(beat,8.133,8.194,8.217,8.33));
      face[1]=talk;face[2]=.51*attention+.14*ring(clock,1.083);
      face[3]=talk*.4+.13*Math.max(0,Math.sin(clock*1.68));
      upper(local,.052-.045*attention+nod*.046);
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
    if(key!=='seat'&&key!=='smoke'&&landed)rig.tilt('Head',-.048*attention,.103*attention,0);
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
  return {tick,dress:character.dress,get mark(){return focal;},get follow(){return follow;},get name(){return key;},get air(){return !landed;},gear,
    do(name){if(wheelsUp(name)||['seat','stand','fish','hop','push','smoke','dvd'].includes(name))next=name;},
    dispose(){gear.dispose();character.dispose();}};
}
