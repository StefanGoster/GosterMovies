import * as T from './vendor/three.module.js';
import {props} from './hero-props.js';
import {scale,table,ease,marks,riding,sequence} from './hero-marks.js';

const v=()=>new T.Vector3(),q=()=>new T.Quaternion(),pi=Math.PI;
const wrap=(x,p)=>x-p*Math.floor(x/p);
const mix=(a,b,u)=>a+(b-a)*u;
const envelope=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const ring=(t,w)=>.5-.5*Math.cos(t*w);
const angles=new T.Euler(0,0,0,'YXZ');
const runners=['Left','Right'];
export function perform(scene,character,track,lighting,room){
  const {rig,face,root}=character;
  const gear=props(scene,lighting,room),skate=riding(track);
  scene.add(root);root.scale.setScalar(scale);
  const prev=q(),facing=q(),flip=q(),temp=q(),spin=q(),seat=q(),zero=q();
  const body=v(),target=v(),knee=v(),elbow=v(),hand=v(),contact=v(),point=v();
  const mouth=v(),original=v(),coverA=v(),coverB=v(),offset=v(),focal=v();
  const prior=rig.skeleton.bones.map(()=>q());
  let stage=-1,clock=0,age=0,duration=0,hop=0,last='',plan,where,key='',next;
  let flipOn=false,landed=false;
  const foot=v(),held=v(),direction=v(),floor=scale*.913;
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
    if(name==='fish'&&!plan.fish||name==='skate'&&(!skate||!plan.board)||name==='push'&&!plan.mat)name='hop';
    const p=({skate:plan.board,fish:plan.fish,stand:plan.stand,push:plan.mat,hop:plan.hop,dvd:plan.stand})[name];
    where=p||plan.stand;
    flipOn=name==='hop'||name==='skate'||name==='seat'&&key==='push';
    const sameSeat=(name==='seat'||name==='smoke')&&(key==='seat'||key==='smoke');
    const first=key==='';
    hop=first||sameSeat?0:flipOn?1.33:1.08;
    duration=span+hop;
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
  function lightUp(t,u){
    const b=wrap(t,8.15),drag=envelope(b,1.23,2.1,3.38,4.5),breath=envelope(b,3.46,4.11,4.68,5.8);
    const head=rig.point('Head',point);
    mouth.copy(head).add(offset.set(-.01,.001,.113));
    target.set(-.256,.121,.294).lerp(hand.copy(mouth).add(offset.set(-.048,-.072,.05)),drag);
    rig.reach('Right',false,target,elbow.set(-.501,.20,.06),1,.28);
    grip('Right',-1,.268);
    rig.refresh();
    world(rig.point('RightHand',held),point);
    point.add(offset.set(.041,.046,.028).multiplyScalar(scale).applyQuaternion(facing));
    world(mouth,mouth);
    gear.ember(point,mouth,facing,drag,breath,t,u);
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
  function skating(p,t,u){
    // One continuous approach and landing. Map board travel to an open
    // lane but keep the horizontal twist, pop and body timing of the take.
    const sample=skate((t-1.11)*.6);
    const z=sample[2];
    const amount=envelope(t,.01,.83,4.14,5.32);
    const offsetX=p.run*(.076+.848*ease(z,0,6.068));
    const base=gear.board;
    base.visible=amount>0;
    base.scale.setScalar(amount*scale*u);
    base.position.set(p.x+offsetX,table+scale*(.075+Math.max(0,sample[1])),p.z-sample[0]*scale);
    set(spin,0,pi*.5,0);base.quaternion.fromArray(sample,3).normalize().premultiply(spin);
    standing({x:p.x+offsetX,z:p.z},-.14,1-amount);
    const center=contact.fromArray(sample,7);
    body.lerp(offset.copy(center).multiplyScalar(scale).applyQuaternion(spin).add(base.position),amount);
    set(facing,0,.096,0);
    const limb=(index,out)=>out.fromArray(sample,index).sub(center).applyQuaternion(spin);
    rig.tilt('Spine',.219*amount,.496*amount,.079*amount);
    rig.tilt('Head',.056,.379*amount,-.07);
    for(let i=0;i<2;i++){
      const side=runners[i];
      limb(16+i*6,foot);limb(13+i*6,knee);
      foot.y=Math.max(foot.y,.132-center.y);
      rig.reach(side,true,foot,knee,amount,1);
      rig.reach(side,false,limb(28+i*6,hand),limb(25+i*6,elbow),amount,.5);
    }
  }
  function leap(progress,s){
    if(progress>=1)return;
    const flight=ease(progress,.107,.87);
    const k=Math.max(0,Math.min(1,(progress-.107)/.763));
    const jump=4*k*(1-k);
    const fall=envelope(progress,.79,.889,.906,1.);
    const lift=envelope(progress,.0,.066,.099,.24);
    const skew=1-ease(progress,.106,.244);
    const dist=Math.hypot(body.x-original.x,body.z-original.z);
    const yaw=directionFor(original,body.x,body.z);
    body.lerpVectors(original,body,flight);
    body.y+=jump*(.077+Math.min(.156,dist*.35)+.031*s)-lift*.005-fall*.009;
    temp.slerpQuaternions(prev,facing,flight);
    facing.slerpQuaternions(temp,set(flip,0,yaw,0),envelope(progress,.081,.302,.627,.87)*.985);
    rig.sample(s?'flip':'jump',s?22+k*18:8+k*48,envelope(progress,.07,.271,.68,.855));
    if(skew>0)for(const [i,b] of rig.skeleton.bones.entries())b.quaternion.slerp(prior[i],skew);
    if(fall>0)rig.refresh();
    if(fall>0&&key!=='seat'&&key!=='smoke')for(let i=0;i<2;i++){
      const sign=sides(i);
      rig.reach(runners[i],true,target.set(.149*sign,-.784+.122*fall,-.068*sign),
        knee.set(sign*.229,-.269,.88),fall,1);
      rig.tilt('Spine',.036*fall,0,0);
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
    if((still||drag&&key!=='seat')&&key!=='seat'){key='';next=null;}
    if(!smoke&&next==='smoke')next='seat';
    if(!key||next||age>=duration||!smoke&&key==='smoke'||still&&key!=='seat'){
      if(next&&!still){start(next,next==='dvd'?24:next==='push'?11:next==='skate'?7:14);next=null;}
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
    if(key==='seat'||key==='smoke'){
      perch(glass,local);
      if(key==='smoke')lightUp(t,amount);
    }else if(key==='fish')catchBean(where,tea,t,amount);
    else if(key==='push')presses(where,t);
    else if(key==='dvd')showCover(where,t,amount);
    else if(key==='skate')skating(where,t,amount);
    else standing(where,key==='hop'?.53:-.232);
    if(hop&&age<hop&&!still)leap(age/hop,flipOn?1:0);
    landed=still||age>=hop;
    if(key!=='seat'&&key!=='smoke'&&landed&&eye)rig.tilt('Head',-.111,.103,0);
    rig.refresh();
    root.position.copy(body);root.quaternion.copy(facing);
    world(rig.point('Head',held),focal);
    sleep+=dt;
    const dirty=changed||!landed||sleep>1/24||talk>.01;
    if(dirty)sleep=0;
    return dirty;
  }
  return {tick,get mark(){return focal;},get name(){return key;},get air(){return !landed;},gear,
    do(name){if(['seat','stand','fish','hop','push','skate','smoke','dvd'].includes(name))next=name;},
    dispose(){gear.dispose();character.dispose();}};
}
