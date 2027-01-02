import * as T from './vendor/three.module.js';
import {casting} from './hero-rod.js';
import {props} from './hero-props.js';
import {scale,table,ease,marks,sequence} from './hero-marks.js';
import {onBoard,wheelsUp} from './hero-tricks.js';
import {promenade,stoop} from './hero-steps.js';
import {rider,rideTime} from './hero-ride.js';

const v=()=>new T.Vector3(),q=()=>new T.Quaternion(),pi=Math.PI;
const wrap=(x,p)=>x-p*Math.floor(x/p);
const mix=(a,b,u)=>a+(b-a)*u;
const envelope=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const ring=(t,w)=>.5-.5*Math.cos(t*w);
const angles=new T.Euler(0,0,0,'YXZ');
const runners=['Left','Right'];
export function perform(scene,character,track,lighting,room,board,tackle){
  const {rig,face,root}=character;
  const gear=props(scene,lighting,room,board,tackle);
  scene.add(root);root.scale.setScalar(scale);
  const prev=q(),facing=q(),flip=q(),temp=q(),seat=q(),zero=q();
  const body=v(),target=v(),knee=v(),elbow=v(),hand=v(),contact=v(),point=v();
  const mouth=v(),original=v(),coverA=v(),coverB=v(),offset=v(),focal=v(),follow=v();
  const prior=rig.skeleton.bones.map(()=>q());
  let attention=0,nod=0,speakingFor=0,handAway=0;
  let stage=-1,clock=0,age=0,duration=0,hop=0,last='',plan,where,key='',next;
  let desk,landed=false,arrangement='';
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
  const seated=name=>name==='seat'||name==='smoke';
  let travel,inAir=false;
  const takeOff=v();
  const turnSteps=angle=>Math.abs(angle)>2.12?4:Math.abs(angle)>1.29?3:2;
  function turnTime(a,b){
    const delta=angle(a,b,1)-a;
    return abs(delta)<.584?0:.318*turnSteps(delta);
  }
  function start(item,span){
    let name=item;
    if(name==='fish'&&!plan.fish||wheelsUp(name)&&(!skate||!plan.board)||name==='push'&&!plan.mat)name='stand';
    const p=wheelsUp(name)?skate.begin(plan.board,name==='display'):({fish:plan.fish,stand:plan.stand,push:plan.mat,dvd:plan.stand})[name];
    where=p||plan.stand;
    const depart=seated(key),sit=seated(name),jump=name==='hop';
    original.copy(root.position);prev.copy(root.quaternion);
    for(let i=0;i<prior.length;i++)prior[i].copy(rig.skeleton.bones[i].quaternion);
    travel=null;
    if(key&&!(depart&&sit)){
      const top=depart?original:takeOff.set(desk.camera.x+.037,table+.086,desk.camera.z+.0326);
      let from=depart?stoop(desk,jump?plan.hop:where,top):original;
      let to=sit?stoop(desk,original,top):where;
      if(jump&&from){
        // Make a requested jump here. Never leap the length of the desk.
        const target=promenade(from,plan.hop,desk);
        const dist=target?.length||0;
        where=dist>.019?target.at(Math.min(.069,dist)):from;
        to=from;
      }
      const route=from&&to&&promenade(from,to,desk);
      if(route){
        const lead=depart?1.426:onBoard(key)?.54:.45;
        const end=sit?1.525:jump?1.558:onBoard(name)?.54:.475;
        const heading=depart?directionFor(original,from.x,from.z):angles.setFromQuaternion(prev,'YXZ').y;
        const first=route.count?route.heading(0):heading;
        const final=route.count?route.heading(route.length):first;
        const aim=directionFor(where,desk.cup.x,desk.cup.z);
        const goal=name==='fish'?aim-.154*Math.sign(aim):name==='stand'?-.232:
          name==='dvd'||name==='display'?0:final;
        const before=depart||onBoard(key)?0:turnTime(heading,first);
        const after=turnTime(final,goal);
        travel={route,lead:lead+before,end:end+after,depart,sit,jump,from,to,heading,before,after,goal};
      }else{
        // A very tight user layout can isolate part of the table. Stay
        // put instead of crossing a solid object to reach that activity.
        name=depart?'seat':'stand';where={x:original.x,z:original.z};
      }
    }
    hop=travel?travel.lead+travel.route.duration+travel.end:0;
    duration=(onBoard(name)?rideTime+.29:span)+hop;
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
  const crankIn=v(),braced=v(),handDirection=v(),wristGoal=v(),gripAxis=q();
  function catchBean(p,tea,t,amount){
    const a=directionFor(p,tea.position.x,tea.position.z);
    const move=casting(t),{dip,wave,hook,bite,u}=move;
    const admire=envelope(u,4.41,4.96,5.54,6.29);
    const waking=1-amount;
    standing(p,a-.154*Math.sign(a));
    rig.tilt('Spine',.104+.137*dip-.144*hook+.056*waking,0,.031*bite);
    rig.tilt('Head',.365+.051*Math.sin(2.01*t)-.29*wave+.05*bite,-.124+admire*(a>0?-1.:1.),.039);
    world(held.set(-.041-.144*waking,.245+.163*wave+.075*hook-.064*dip-.157*waking,
      .387+.035*dip-.064*wave-.244*waking),hand);
    point.copy(tea.position);point.y+=.0601;
    point.x+=.006*Math.cos(t*2.17);point.z+=.006*Math.sin(t*2.17);
    const mark=gear.fishing(hand,point,move,t,amount);
    temp.copy(facing).invert();
    gripAxis.copy(temp).multiply(gear.angling.rod.quaternion);
    crankIn.copy(mark.winding).sub(body).multiplyScalar(1/scale).applyQuaternion(temp);
    braced.copy(mark.grip).sub(body).multiplyScalar(1/scale).applyQuaternion(temp);
    for(let i=0;i<2;i++){
      const s=sides(i),name=runners[i],wind=!i&&mark.reel;
      const center=i?braced:crankIn;
      handDirection.set(wind?-.23:-s*.265,wind?-.498:-.915,wind?.84:.333).normalize().applyQuaternion(gripAxis);
      normal.set(-s*.93,wind?.35:.27,wind?-.035:0).normalize().applyQuaternion(gripAxis);
      wristGoal.copy(center).addScaledVector(handDirection,-.093).addScaledVector(normal,-.036);
      const w=ease(amount,0,.45);
      rig.reach(name,false,wristGoal,elbow.set(.448*s,.132-.072*wind,-.021),w,.15);
      aimWrist(name,handDirection,normal,w);
      poseHand(name,s,wind?.73:.741,'curve',w);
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
  function plant(side,i,weight=1,lift=0){
    if(weight<=0)return;
    const shell=soleSamples[i]||(soleSamples[i]=sole(side));
    if(!shell?.ids.size)return;
    deskUp.set(0,1,0).applyQuaternion(riseFix.copy(facing).invert());
    let depth=2;
    for(const id of shell.ids){
      shell.mesh.applyBoneTransform(id,surface.fromBufferAttribute(shell.pos,id));
      depth=Math.min(depth,surface.dot(deskUp));
    }
    const delta=(table-body.y)/scale+lift-depth;
    if(Math.abs(delta)<.0004||Math.abs(delta)>.171)return;
    rig.point(side+'Foot',footGoal).addScaledVector(deskUp,delta);
    rig.point(side+'Leg',bendGoal);
    rig.reach(side,true,footGoal,bendGoal,weight,1);
  }
  const pushLocal=q();
  function presses(p,t,span){
    // Crouch, take weight on the knuckles, step one foot out at a time.
    // The same landmarks in reverse let him get up early on a new cue.
    const phase=Math.min(t,Math.max(0,span-t));
    const fold=ease(phase,.018,1.02),squat=ease(phase,0,.61);
    const crouched=envelope(phase,.015,.51,.62,1.22);
    const lock=ease(phase,1.08,2.04);
    const pump=ease(phase,2.04,2.55)*ring(t-2.04,4.09);
    const pitch=.78*squat+.512*ease(phase,.47,1.15)+.182*pump;
    const height=.88-.342*squat-.116*lock-.155*pump;
    const yaw=-1.324;
    const alongMat=-.14*crouched;
    set(facing,pitch,yaw,0);
    body.set(p.x+Math.sin(yaw)*alongMat*scale,table+scale*height,p.z+Math.cos(yaw)*alongMat*scale);
    const local=set(pushLocal,-pitch,0,0);
    rig.tilt('Head',-.37*fold-.11*crouched,0,0);
    rig.tilt('Spine',.18*crouched,0,0);
    for(let i=0;i<2;i++){
      const s=sides(i),side=runners[i];
      const step=ease(phase,1.015+.466*i,1.504+.476*i);
      const transfer=Math.sin(pi*step);
      const lift=.108*transfer,anklePitch=step*1.02+transfer*.239;
      const rear=-Math.sqrt(.801**2-(height-.229)**2);
      const z=mix(.038*s,rear,step);
      target.set(s*(.143+.046*transfer),.105+.124*step+lift-height,z-alongMat).applyQuaternion(local);
      // As the knee folds beneath the chest, swing it to the outside
      // of the elbow instead of driving it through the wood.
      knee.set(s*(.21+.315*fold*(1-step)),mix(-.29,-.381,step),mix(.652,-.315,step)).applyQuaternion(local);
      rig.reach(side,true,target,knee);
      const joint=rig.get(side+'Foot');
      set(ankleQ,anklePitch,yaw+s*.08,0).multiply(soleRotation[i]).premultiply(riseFix.copy(facing).invert());
      joint.quaternion.copy(temp.setFromRotationMatrix(joint.parent.matrixWorld).invert()).multiply(ankleQ);
      joint.updateMatrixWorld(true);
      plant(side,i,1,lift);
      const brace=ease(phase,.21,1.01);
      hand.set(s*(.268+.077*(1-brace)),.117+.804*(1-brace)-height,.117+.462*brace-alongMat).applyQuaternion(local);
      rig.reach(side,false,hand,elbow.set(.48*s,.358-height,.139).applyQuaternion(local),1,.22);
      aimWrist(side,along.set(0,-1,.18*(1-brace)).applyQuaternion(local),normal.set(-s,0,0));
      poseHand(side,s,.11+.89*ease(phase,.16,.73),'fist');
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
  // Keep alternate footprints in world space. Reverse the parent
  // transform before solving knees so the support shoe cannot skate
  // sideways as the hips sway, rise or turn.
  const destination=v(),endRotation=q(),saved=prior.map(()=>q());
  const soleRotation=runners.map(side=>{
    const i=rig.skeleton.bones.indexOf(rig.get(side+'Foot'));
    return q().setFromRotationMatrix(rig.skeleton.boneInverses[i].clone().invert());
  });
  const walkingPoint={},ankle=v(),legPole=v(),ankleQ=q();
  const angle=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
  function mixPose(weights,origin,orientation,w){
    if(!w)return;
    body.lerp(origin,w);facing.slerp(orientation,w);
    for(let i=0;i<weights.length;i++)rig.skeleton.bones[i].quaternion.slerp(weights[i],w);
    rig.refresh();
  }
  function placeAnkle(i,x,z,yaw,pitch,lift){
    const side=runners[i],s=sides(i);
    riseFix.copy(facing).invert();
    ankle.set(x,table+(.105+lift)*scale,z).sub(body).applyQuaternion(riseFix).multiplyScalar(1/scale);
    legPole.set(s*.186,-.31,.809);
    rig.reach(side,true,ankle,legPole);
    const joint=rig.get(side+'Foot');
    set(ankleQ,pitch,yaw+.072*s,0).multiply(soleRotation[i]).premultiply(riseFix);
    joint.quaternion.copy(temp.setFromRotationMatrix(joint.parent.matrixWorld).invert()).multiply(ankleQ);
    joint.updateMatrixWorld(true);
    plant(side,i,1,lift);
  }
  // Roll about the toe on departure and the heel at contact. A foot's
  // horizontal mark stays fixed throughout the flat part of the stance.
  function walkingFoot(i,route,k,f){
    const moving=i===(k&1),anchors=route.feet[i];
    const a=anchors[k+(moving?0:1)],b=anchors[k+(moving?2:1)];
    const first=k===0,last=k===route.count-1;
    const pass=moving?ease(f,.084,.93):0;
    const heading=angle(a.yaw,b.yaw,pass);
    const strength=route.reach;
    const trail=first?0:1,lead=last?0:1;
    const toe=moving?(trail*.23+(trail?.388:.20)*ease(f,0,.245))*(1-ease(f,.242,.611)):
      (last?0:.23*ease(f,.67,1));
    const heel=moving?lead*.172*ease(f,.53,.875):(first?0:.172*(1-ease(f,0,.227)));
    const pitch=(toe-heel)*strength;
    const pivot=pitch>=0?.179:-.071;
    const ahead=scale*(.099*Math.sin(pitch)+pivot*(1-Math.cos(pitch)));
    const rise=moving?Math.sin(Math.PI*ease(f,.102,.919)):0;
    // The heel is highest before the ankles pass. The toe then clears
    // the surface by a small amount, and the knee opens before landing.
    const lift=rise*(.013+.028*(1-f))*(.53+.47*strength);
    placeAnkle(i,mix(a.x,b.x,pass)+ahead*Math.sin(heading),
      mix(a.z,b.z,pass)+ahead*Math.cos(heading),heading,pitch,lift);
  }
  function walk(route,time){
    const {count,step,pace}=route;
    const phase=Math.max(0,Math.min(count,time/step)),stride=Math.min(count-1,Math.floor(phase));
    const f=phase-stride,swing=wrap(phase,2);
    const s=route.along(phase),heading=route.heading(s);
    const weight=ease(phase,0,.76)*(1-ease(phase,count-.77,count))*route.reach;
    const side=-Math.sin(phase*pi)*weight;
    const reach=Math.cos((phase-.059)*pi)*weight;
    const look=angle(heading,route.heading(s+.062),1)-heading;
    const ahead=Math.max(-.49,Math.min(.49,look))*weight;
    // Use the shoulders from the walk take at the same phase as the
    // planted feet. Fade out its root lean and avoid the loop seam.
    const frame=10.8*swing;
    rig.sample('walk',frame,.169*weight*(1-ease(frame,18.4,21.6)));
    if(frame>18.4)rig.sample('walk',0,.169*weight*ease(frame,18.4,21.6));
    rig.refresh();
    rig.tilt('Hips',.006*weight,-.119*reach,.029*side);
    rig.tilt('Spine',.061+weight*(-.027+.018*pace),.168*reach+.24*ahead,-.046*side);
    rig.tilt('Spine2',-.023*weight,.042*reach,.014*side);
    rig.tilt('Head',-.061+.012*weight,-.084*reach+.54*ahead,.01*side);
    const height=.877+weight*(-.044+.047*Math.sin(pi*(f-.063))**2);
    route.at(s,walkingPoint);
    body.set(walkingPoint.x,table+scale*height,walkingPoint.z);
    set(facing,0,heading,0);
    body.add(offset.set(.032*side*scale,0,0).applyQuaternion(facing));
    for(let i=0;i<2;i++){
      const sign=sides(i),name=runners[i];
      walkingFoot(i,route,stride,f);
      const drive=sign*reach;
      hand.set(sign*(.305+.011*side),.033+.042*weight+.064*drive**2+.045*drive,.09+.224*drive);
      elbow.set(sign*.387,.181,-.33+.111*drive);
      rig.reach(name,false,hand,elbow,1,.53);
      aimWrist(name,along.set(-sign*.093,-1,.163+.42*drive),normal.set(-sign,.037,.037));
      grip(name,sign,.167+.044*weight);
    }
  }
  // Lead with the head. Replant the foot on the inside of the turn,
  // transfer weight to it, then bring the trailing shoe around.
  function pivot(pos,a,b,time,span){
    const delta=angle(a,b,1)-a;
    const count=turnSteps(delta);
    const phase=Math.min(count,Math.max(0,time/span)*count),k=Math.min(count-1,Math.floor(phase));
    const f=phase-k,lead=delta>0?0:1,move=(lead+k)%2;
    const yaw=a+delta*ease(phase/count);
    const lean=(move?1:-1)*Math.sin(f*pi)**2;
    const look=Math.sin(phase/count*pi)*Math.sign(delta);
    body.set(pos.x,table+scale*(.873-.009*lean**2),pos.z);
    set(facing,0,yaw,0);body.add(offset.set(.026*lean*scale,0,0).applyQuaternion(facing));
    rig.tilt('Spine',.067,.147*look,-.022*lean);
    rig.tilt('Head',-.065,.24*look,.01*lean);
    for(let i=0;i<2;i++){
      const j=k+(move===i?2*ease(f,.05,.96)-1:0);
      const angle=a+delta*Math.max(0,Math.min(1,j/(count-1)));
      const s=sides(i),d=.092*s*scale;
      placeAnkle(i,pos.x+d*Math.cos(angle),pos.z-d*Math.sin(angle),angle,0,
        i===move?.039*Math.sin(Math.PI*f)**2:0);
      arms(i,0,-.11*s*look,0);
    }
  }
  const launchBase=v(),touchdown=v();
  function arms(i,sink,drive,tuck){
    const sign=sides(i),name=runners[i];
    hand.set(sign*(.327+.021*sink+.16*tuck),.057+.096*sink+.301*drive+.104*tuck,
      .123-.275*sink+.296*drive+.099*tuck*sign);
    elbow.set(sign*(.426+.135*tuck),.19+.08*drive,-.33+.35*drive);
    rig.reach(name,false,hand,elbow,1,.53);
    aimWrist(name,along.set(-sign*.082,-1+.43*drive,.29+.627*drive),normal.set(-sign,.084,.23));
    grip(name,sign,.13+.06*tuck);
  }
  function groundPose(pos,yaw,sink,drive=0,at=pos){
    body.set(at.x,table+scale*(.851-.242*sink),at.z);
    set(facing,0,yaw,0);
    body.add(offset.set(0,0,-.091*sink*scale).applyQuaternion(facing));
    rig.tilt('Spine',.1+.51*sink,0,0);
    rig.tilt('Spine2',.16*sink,0,0);
    rig.tilt('Head',-.104-.31*sink,0,0);
    for(let i=0;i<2;i++){
      point.set(.12*sides(i),0,0).multiplyScalar(scale).applyQuaternion(facing);
      placeAnkle(i,pos.x+point.x,pos.z+point.z,yaw,0,0);
      arms(i,sink,drive,0);
    }
  }
  function flight(air,power,direction,launch,land){
    // An asymmetric tuck unwinds early so the legs extend before contact.
    const tuck=envelope(air,0,.42,.55,1);
    rig.tilt('Spine',.1+(.24+.08*power)*tuck,0,-.036*tuck);
    rig.tilt('Spine2',.082*tuck,-.091*tuck,.04*tuck);
    rig.tilt('Head',-.104+.14*tuck,.109*tuck,0);
    for(let i=0;i<2;i++){
      const sign=sides(i),side=runners[i];
      target.set(.12*sign,-.746+(.315+power*.079+.064*sign)*tuck,(.115*sign-.022)*tuck);
      const fixed=air<.5?launch:land;
      if(fixed){
        const w=1-ease(air<.5?air:1-air,0,.231);
        if(w)target.add(offset.set(fixed.x-body.x,0,fixed.z-body.z).applyQuaternion(riseFix.copy(facing).invert()).multiplyScalar(w/scale));
      }
      rig.reach(side,true,target,knee.set(.186*sign,-.31,.809));
      const foot=rig.get(side+'Foot');
      set(ankleQ,.466*tuck,.072*sign,-.052*tuck*sign).multiply(soleRotation[i]);
      foot.quaternion.copy(temp.setFromRotationMatrix(foot.parent.matrixWorld).invert()).multiply(ankleQ);
      foot.updateMatrixWorld(true);
      arms(i,0,direction,tuck);
    }
  }
  // Ramp the velocity up before the feet leave the ground and ease it
  // out after landing. Inside that interval the horizontal speed is fixed.
  function glide(p,a,b,t,span,before,after){
    const u=t<0?.5*Math.max(0,t+before)**2/before:t>span?
      span+.5*(before+after)-.5*Math.max(0,span+after-t)**2/after:t+before*.5;
    const f=u/(span+.5*(before+after));
    return p.set(mix(a.x,b.x,f),0,mix(a.z,b.z,f));
  }
  function absorb(t,span){
    return t<.16?1-(1-t/.16)**2.25:1-ease(t,.16,span);
  }
  // Push against the top plate before dropping, and bring the heels over
  // the protruding focus barrel. Contact positions stay on the camera.
  function spring(t,f){
    const press=envelope(t,.012,.257,.352,.57),knees=envelope(t,.13,.416,.546,.815);
    if(!press&&!knees)return;
    const lift=riseFix.copy(facing).invert();
    for(let i=0;i<2;i++){
      const s=sides(i),name=runners[i];
      if(press>0){
        hand.set(.321*s,-.035,-.052).applyQuaternion(prev).add(offset.copy(original).sub(body).multiplyScalar(1/scale)).applyQuaternion(lift);
        rig.reach(name,false,hand,elbow.set(.47*s,.158,-.347),press,.43);
        aimWrist(name,along.set(.241*s,-.19,1),normal.set(-.21*s,-1,-.123),press);
      }
      if(knees>0){
        target.set(.173*s,-.306+.122*ease(f,0,.34),.506+.067*s).applyQuaternion(prev).applyQuaternion(lift);
        knee.set(.223*s,.156,.681).applyQuaternion(prev).applyQuaternion(lift);
        rig.reach(name,true,target,knee,knees,.87);
      }
    }
  }
  function solesDown(strength=1){
    plant('Left',0,strength);plant('Right',1,strength);
  }
  function travelPose(t){
    const {route,lead,end,depart,sit,jump,from,to,heading,before,after,goal}=travel;
    const start=t<lead,last=t-lead-route.duration;
    const onFoot=route.count>0;
    const entryYaw=onFoot?route.heading(0):heading;
    const exitYaw=onFoot?route.heading(route.length):entryYaw;
    destination.copy(body);endRotation.copy(facing);
    for(let i=0;i<saved.length;i++)saved[i].copy(rig.skeleton.bones[i].quaternion);
    rig.sample('idle',wrap(clock*24,83));rig.refresh();
    if(start&&depart){
      const lo=.405,span=.597,hi=lo+span;
      const f=Math.max(0,Math.min(1,(t-lo)/span));
      const launch=ease(t,.278,.641),compress=envelope(t,0,.16,.197,.413);
      const yaw=angle(directionFor(original,from.x,from.z),entryYaw,ease(t,.453,hi+.041));
      inAir=t>lo&&t<hi;
      const base=glide(touchdown,original,from,t-lo,span,.189,.14);
      if(t<hi){
        body.copy(base);
        body.y=mix(original.y,table+.851*scale,f)+.0397*4*f*(1-f);
        set(facing,0,yaw,0);flight(f,.14,0,null,from);
        const lift=ease(t,.287,.44);
        point.copy(body);
        mixPose(prior,original,prev,1-launch);
        body.lerp(point,lift);
        rig.tilt('Spine',.316*compress,0,0);
        const rise=Math.min(1,Math.max(0,(t-.278)/(lo-.278)));
        body.y+=.0148*rise**2*(1-ease(f,0,.62))-.0022*compress;
        spring(t,f);
        if(f>.888)solesDown(ease(f,.888,1));
      }else{
        groundPose(from,yaw,absorb(t-hi,lead-hi),0,base);
        if(onFoot){
          const w=ease(t,hi+.16,lead);
          if(w){
            destination.copy(body);endRotation.copy(facing);
            for(let i=0;i<saved.length;i++)saved[i].copy(rig.skeleton.bones[i].quaternion);
            rig.sample('idle',wrap(clock*24,83));rig.refresh();
            walk(route,0);mixPose(saved,destination,endRotation,1-w);
          }
        }
      }
    }else if(start&&before){
      const k=t-lead+before;
      pivot(from,heading,entryYaw,k,before);
      if(k<0)mixPose(prior,original,prev,1-ease(t,0,lead-before));
    }else if(last>=0&&after){
      pivot(to,exitYaw,goal,last,after);
      if(last>=after)mixPose(saved,destination,endRotation,ease(last,after,end));
    }else if(last>=0&&(sit||jump)){
      const lo=.525,span=sit?.632:.577,hi=lo+span;
      const f=Math.max(0,Math.min(1,(last-lo)/span));
      const aim=Math.hypot(destination.x-to.x,destination.z-to.z)<.002?exitYaw:directionFor(to,destination.x,destination.z);
      const yaw=angle(exitYaw,aim,ease(last,0,.366));
      const base=glide(launchBase,to,destination,last-lo,span,.142,.152);
      inAir=last>lo&&last<hi;
      if(last<lo){
        const sink=last<.293?ease(last,0,.293):1-((last-.293)/(lo-.293))**2.84;
        groundPose(to,yaw,sink,ease(last,.241,lo),base);
      }else if(last<hi){
        body.copy(base);
        const settle=sit?Math.max(0,(f-.785)/.215):0;
        const h=f+.215*settle*settle*(1-settle)*.78;
        body.y=mix(table+.851*scale,sit?destination.y:table+.851*scale,h)+4*h*(1-h)*(sit?.044:.042);
        set(facing,0,yaw,0);
        if(sit)facing.slerp(endRotation,ease(f,.23,.94));
        flight(f,sit?.54:1,1-ease(f,.1,.96),to,sit?null:destination);
        if(f<.112)solesDown(1-ease(f,0,.112));
        if(!sit&&f>.888)solesDown(ease(f,.888,1));
        if(sit){
          const w=ease(f,.435,1);
          for(let i=0;i<saved.length;i++)rig.skeleton.bones[i].quaternion.slerp(saved[i],w);
        }
      }else if(sit){
        mixPose(saved,destination,endRotation,1);
        body.x=base.x;body.z=base.z;
        const impact=absorb(last-hi,end-hi);
        rig.tilt('Spine',.177*impact,0,0);
        body.y-=.0035*impact;
      }else{
        groundPose(destination,yaw,absorb(last-hi,end-hi),0,base);
        mixPose(saved,destination,endRotation,ease(last,hi+.162,end));
      }
    }else{
      if(onFoot)walk(route,t-lead);
      else groundPose(to,exitYaw,0);
      if(start)mixPose(prior,original,prev,1-ease(t,0,lead));
      if(last>=0)mixPose(saved,destination,endRotation,ease(last,0,end));
      if(last>=0&&!onBoard(key))solesDown();
    }
  }
  let sleep=0;
  function tick(dt,d,glass,tea,{talk=0,still=false,smoke=true,drag,eye=false}={}){
    if(drag&&!seated(key)&&key)return false;
    desk=d;
    clock+=dt;
    const solid=d.camera.x+'|'+d.camera.z+'|'+d.cup.x+'|'+d.cup.z;
    const signature=solid+'|'+d.ticket.x+'|'+d.ticket.z;
    const changed=signature!==last;
    if(changed&&!drag){
      plan=marks(d);last=signature;
      if(solid!==arrangement&&key&&!seated(key)&&!next)next='seat';
      arrangement=solid;
    }
    if(!plan)plan=marks(d);
    age+=dt;
    if(next&&key&&!drag&&!still&&age<duration){
      if(key==='fish'||key==='smoke'||key==='dvd')duration=Math.min(duration,Math.max(age+.58,hop+.6));
      if(onBoard(key))duration=Math.min(duration,hop+rideTime+.015);
      else if(key==='display')duration=Math.min(duration,Math.max(hop+2.79,age+1.41));
    }
    if(next&&key==='push'&&landed&&age<hop+8.72){
      // Recover through the matched half of the entry, including the
      // weight shift before lifting either fist. Never cut a lowered rep.
      duration=Math.min(duration,Math.max(hop+1.21,age+.44+Math.min(2.28,age-hop)));
    }
    const ready=next&&(!key||still||age>=duration||
      !wheelsUp(key)&&!['push','fish','smoke','dvd'].includes(key)&&landed&&age>=hop+.076);
    if(still&&key!=='seat'){key='';next=null;}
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
    else if(key==='push')presses(where,t,duration-hop);
    else if(key==='dvd')showCover(where,t,amount);
    else if(onBoard(key))skate.ride(key,plan.board,t);
    else if(key==='display')skate.show(where,t,duration-hop);
    else standing(where,key==='hop'?.53:-.232);
    inAir=false;
    if(travel&&age<hop&&!still)travelPose(age);
    landed=still||age>=hop;
    if(landed&&!seated(key)&&!onBoard(key)&&key!=='push')solesDown();
    if(key!=='seat'&&key!=='smoke'&&landed)rig.tilt('Head',-.048*attention,.103*attention,0);
    rig.refresh();
    root.position.copy(body);root.quaternion.copy(facing);
    world(rig.point('Head',held),focal);
    // Track the hips during inversion so the lens clears both shoes.
    // The click target and the caption still follow the actual head.
    follow.copy(focal);
    if(inAir)follow.y=Math.max(follow.y,body.y+.044);
    sleep+=dt;
    const dirty=changed||!landed||sleep>1/24||talk>.01;
    if(dirty)sleep=0;
    return dirty;
  }
  function supports(out){
    for(let i=0;i<2;i++){
      const id=runners[i],shoe=world(rig.point(id+'ToeBase',point),out[i]);
      shoe.lerp(world(rig.point(id+'Foot',point),offset),.39);
      shoe.y-=.0056;
      if(key==='push'){
        const knuckles=world(rig.point(id+'HandMiddle1',point),out[i+2]);
        knuckles.y-=.001;
      }else out[i+2].set(0,2,0);
    }
  }
  return {tick,supports,get arrived(){return landed;},dress:character.dress,get mark(){return focal;},get follow(){return follow;},get name(){return key;},get air(){return inAir;},gear,
    do(name){if(wheelsUp(name)||['seat','stand','fish','hop','push','smoke','dvd'].includes(name))next=name;},
    dispose(){gear.dispose();character.dispose();}};
}
