import assert from 'node:assert/strict';
import test from 'node:test';
import {Euler,Matrix4,PerspectiveCamera,Vector3} from 'three';
import {advanceCases,casePose,cameraPose,lane,slot,deck,rail} from '../dist/case-motion.js';

import {pane,skyline,windowParts} from '../dist/room-layout.js';

const rest=()=>({pull:0,open:0,turn:0,lift:0});
const camera=new PerspectiveCamera(36.87,1,.05,70);
function corners(xs,ys,zs){
  return xs.flatMap(x=>ys.flatMap(y=>zs.map(z=>new Vector3(x,y,z))));
}
const body=corners([-1.083,1.043],[-1.531,1.531],[-.181,.19]);
const door=corners([.026,2.044],[-1.525,1.525],[-.105,.056]);
const pivot=new Vector3(-1.006,0,.134);
const local=new Vector3(),poseMatrix=new Matrix4(),hinge=new Matrix4();
function visit(p,check){
  poseMatrix.makeRotationFromEuler(new Euler(p.rx,p.ry,p.rz,'YXZ'));
  hinge.makeRotationY(-3.048*p.open);
  for(const vec of [body,door]){
    for(const v of vec){
      local.copy(v);
      if(vec===door)local.applyMatrix4(hinge).add(pivot);
      local.multiplyScalar(p.scale).applyMatrix4(poseMatrix).add(p);
      check(local);
    }
  }
}

test('every lane clears its neighbours, rear slats, ledge and crown, including a mid-pull reversal',()=>{
  for(const count of [1,7,14])for(let i=0;i<count;i++){
    for(let t=0;t<=100;t++)for(const lift of [0,1]){
      const pull=t/100,c=casePose({...rest(),pull,lift},i,count,0,-.34,1,-1,1);
      visit(c,v=>{
        if(pull<=rail){
          assert.ok(Math.abs(v.x-lane(i,count))<slot/2-.005,'slot edge');
          assert.ok(v.z> -2.222&&v.y<2.24,'rear and crown');
          assert.ok(v.y>=deck-1e-6,'deck');
          if(v.z>.032)assert.ok(v.y> -1.4745,'raised lip');
        }else assert.ok(v.z>.52,'swept into neighbouring bay');
      });
    }
  }
});

test('rapid A, flip, back, next and repeated taps never open or rotate inside a bay',()=>{
  const cases=Array.from({length:14},rest);
  for(const still of [false,true]){
    let t=0;
    for(const [id,mode,steps] of [[0,'open',53],[13,'back',6],[0,'open',39],[0,'back',25],
      [0,'open',15],[0,'back',57],[1,'front',7],[3,'open',1],[12,'back',9],[12,'',3],[1,'open',103],[1,'',65]]){
      for(let i=0;i<steps;i++){
        advanceCases(cases,id,mode,id,-1,[.007,.016,.018,.064][t++%4],still);
        assert.ok(cases.filter(c=>c.pull>0).length<=1);
        for(const c of cases){
          assert.ok(!(c.open&&c.turn));
          if(c.open||c.turn)assert.equal(c.pull,1);
        }
      }
      if(steps===103)assert.equal(cases[1].open,1);
    }
    assert.ok(cases.every(c=>!c.pull&&!c.turn&&!c.open));
  }
});

test('the moving hinge stays in shot at portrait, tablet, TV and ultrawide sizes',()=>{
  const max={x:0,y:0};
  for(const a of [.365,.462,.5625,.75,.96,1,1.25,1.6,16/9,32/9]){
    camera.aspect=a;camera.updateProjectionMatrix();
    for(const i of [0,2,10,13])for(const axis of ['open','turn'])for(const x of [-1,1]){
      for(const held of [-1,0,1])for(let j=0;j<=40;j++){
        const pan=a<.96?-.96:.02,y=-x;
        const p=casePose({...rest(),pull:1,[axis]:j/40},i,14,0,pan,x,y,held);
        const eye=cameraPose({a,pan,x,y,light:1,opening:p.open,flip:p.flip,held,arrive:0,idle:0});
        camera.position.copy(eye);camera.lookAt(pan,eye.focus,0);camera.updateMatrixWorld();
        visit(p,v=>{
          assert.ok(v.z>.6&&v.z<eye.z-.2,'clears shelf and camera');
          v.project(camera);
          for(const k of ['x','y'])max[k]=Math.max(max[k],Math.abs(v[k]));
        });
      }
    }
  }
  assert.ok(max.x<.96&&max.y<.793,JSON.stringify(max));
});

test('sash ends at the sill and every corner ray has scenery behind it through a full camera sweep',()=>{
  const {x,y,w,h,z}=pane;
  const low=y-h/2,high=y+h/2;
  for(const p of windowParts()){
    if(['mullion','bead','jamb','rail','ladder'].includes(p.kind))
      assert.ok(p.cy-p.height/2>=low-1e-9&&p.cy+p.height/2<=high+.061,p.kind);
    if(['sill','apron','nose'].includes(p.kind))assert.ok(p.cx+p.width/2< -3.72);
  }
  for(const a of [.39,.5625,.96,1.333,16/9,32/9]){
    for(const dx of [-1,0,1])for(const dy of [-1,1])for(const pan of [-1.64,.02,.94]){
      for(const t of [0,.2,.5,.77,1])for(const arrive of [0,1]){
        const eye=cameraPose({a,pan,x:dx,y:dy,light:t,opening:0,flip:0,held:0,arrive,idle:dx*.13});
        const factor=(skyline.z-eye.z)/(z-eye.z);
        for(const edge of [-1,1]){
          const u=eye.x+(x+w*.5*edge-eye.x)*factor;
          const v=eye.y+(y+h*.5*edge-eye.y)*factor;
          assert.ok(Math.abs(u-skyline.x)<skyline.w/2,'side reveal');
          assert.ok(Math.abs(v-skyline.y)<skyline.h/2,'head or sill reveal');
        }
      }
    }
  }
});
